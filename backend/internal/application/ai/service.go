package ai

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strconv"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// Mã lỗi ghi vào ai_usage_log.error_code.
const (
	codeTimeout     = "timeout"
	codeUnavailable = "unavailable"
	codeBadOutput   = "bad_output"
	codeCanceled    = "canceled"
)

// maxAttempts: thử lại đúng 1 lần khi AI trả đầu ra sai định dạng (mô hình ngôn ngữ đôi khi
// lệch schema). Hết giờ hay dịch vụ lỗi thì không thử lại ở đây; riêng 503 đã được adapter Gemini
// gọi lại một lần bên trong mỗi lần gọi, vẫn trong timeout tổng của run.
const maxAttempts = 2

// Service là use case Trợ lý AI. Chỉ tạo BẢN XEM TRƯỚC — không ghi công việc hay phân công;
// thứ duy nhất được ghi là ai_usage_log (CLAUDE.md §5.9).
type Service struct {
	assistant Assistant
	store     Store
	projects  Projects
	tasks     Tasks
	config    ConfigReader
	now       func() time.Time
}

// NewService tạo Service. Bật/tắt, mô hình và timeout lấy từ config ở mỗi yêu cầu.
func NewService(assistant Assistant, store Store, projects Projects, tasks Tasks, config ConfigReader, now func() time.Time) *Service {
	return &Service{assistant: assistant, store: store, projects: projects, tasks: tasks, config: config, now: now}
}

// activeConfig đọc cấu hình hiệu lực; AI đang tắt → ErrAIDisabled.
// Gọi SAU khi kiểm quyền dự án: người không có quyền vẫn nhận 403/404, không biết AI đang bật hay tắt.
func (s *Service) activeConfig(ctx context.Context) (Config, error) {
	cfg, err := s.config.AIConfig(ctx)
	if err != nil {
		return Config{}, fmt.Errorf("ai config: %w", err)
	}
	if !cfg.Enabled {
		return Config{}, domain.ErrAIDisabled
	}
	return cfg, nil
}

// Decompose phân rã một yêu cầu thành danh sách công việc cha có Story Point (bản xem trước).
// Chỉ Manager phụ trách dự án: không xem được dự án → 404, xem được nhưng không phụ trách → 403.
func (s *Service) Decompose(ctx context.Context, actor authz.Principal, projectID uuid.UUID, requirement string) ([]domain.AIDraftTask, error) {
	p, err := s.projects.Get(ctx, actor, projectID)
	if err != nil {
		return nil, err
	}
	if err := authz.RequireProjectManager(actor, p.ManagerID); err != nil {
		return nil, err
	}
	cfg, err := s.activeConfig(ctx)
	if err != nil {
		return nil, err
	}
	req, err := domain.NormalizeAIRequirement(requirement)
	if err != nil {
		return nil, err
	}
	// Che email/số điện thoại trước khi rời hệ thống.
	in := DecomposeInput{Model: cfg.Model, ProjectName: domain.RedactSensitive(p.Name), Requirement: domain.RedactSensitive(req)}

	var drafts []domain.AIDraftTask
	err = s.run(ctx, cfg, actor.UserID, projectID, domain.AIKindDecompose, func(ctx context.Context) error {
		out, err := s.assistant.Decompose(ctx, in)
		if err != nil {
			return err
		}
		drafts, err = domain.ValidateAIDraftTasks(out)
		return err
	})
	if err != nil {
		return nil, err
	}
	return drafts, nil
}

// SuggestAssignees gợi ý tối đa 3 người cho một công việc gốc, kèm lý do (bản xem trước).
// Tên người KHÔNG vào prompt: mỗi ứng viên mang mã ẩn danh U1..Un, kết quả được ánh xạ ngược.
func (s *Service) SuggestAssignees(ctx context.Context, actor authz.Principal, taskID uuid.UUID) ([]Suggestion, error) {
	t, err := s.tasks.Get(ctx, actor, taskID)
	if err != nil {
		return nil, err
	}
	p, err := s.projects.Get(ctx, actor, t.ProjectID)
	if err != nil {
		return nil, err
	}
	if err := authz.RequireProjectManager(actor, p.ManagerID); err != nil {
		return nil, err
	}
	cfg, err := s.activeConfig(ctx)
	if err != nil {
		return nil, err
	}
	// Việc con do Member tự tạo và tự làm — chỉ gợi ý cho công việc gốc.
	if t.ParentID != nil {
		return nil, domain.ErrAISuggestRootOnly
	}
	from, to := domain.WeekRange(s.now())
	cands, err := s.store.Candidates(ctx, p.ID, from, to)
	if err != nil {
		return nil, fmt.Errorf("ai candidates: %w", err)
	}
	if len(cands) == 0 {
		return nil, domain.ErrAINoCandidates
	}

	// GV10: xếp hạng bằng luật trước — chỉ AIPromptCandidateMax người đứng đầu vào prompt.
	ranked := rankCandidates(t, cands)
	in, refs := buildSuggestInput(t, ranked[:min(len(ranked), domain.AIPromptCandidateMax)])
	in.Model = cfg.Model
	names := refNames(refs, cands)
	var picked []domain.AISuggestion
	err = s.run(ctx, cfg, actor.UserID, p.ID, domain.AIKindSuggestAssignees, func(ctx context.Context) error {
		raw, err := s.assistant.SuggestAssignees(ctx, in)
		if err != nil {
			return err
		}
		// Đổi mã thành tên TRƯỚC khi cắt độ dài: cắt trước có thể biến "U10" thành "U1".
		named := make([]domain.AIRawSuggestion, len(raw))
		for i, r := range raw {
			named[i] = domain.AIRawSuggestion{Ref: r.Ref, Reason: domain.NameAIRefs(r.Reason, names)}
		}
		picked, err = domain.ResolveAISuggestions(named, refs)
		return err
	})
	switch {
	case err == nil:
	case aiFailed(err):
		// Gemini lỗi/hết giờ: vẫn trả Top 3 theo bảng xếp hạng, lý do nói rõ không phải AI chọn.
		// Lần gọi lỗi đã được ghi ai_usage_log trong run.
		picked = fallbackSuggestions(ranked)
	default:
		return nil, err
	}

	byID := make(map[uuid.UUID]Candidate, len(cands))
	for _, c := range cands {
		byID[c.UserID] = c
	}
	out := make([]Suggestion, 0, len(picked))
	for _, sg := range picked {
		c := byID[sg.UserID]
		out = append(out, Suggestion{UserID: c.UserID, FullName: c.FullName, Reason: sg.Reason,
			ActiveTasks: c.ActiveTasks, WeekMinutes: c.WeekMinutes})
	}
	return out, nil
}

// rankCandidates xếp ứng viên theo luật domain.RankCandidates (GV10), trả lại đúng kiểu Candidate.
func rankCandidates(t domain.Task, cands []Candidate) []Candidate {
	in := make([]domain.RankCandidate, len(cands))
	byID := make(map[uuid.UUID]Candidate, len(cands))
	for i, c := range cands {
		skills := make([]string, len(c.Skills))
		for j, sk := range c.Skills {
			skills[j] = sk.Name
		}
		in[i] = domain.RankCandidate{UserID: c.UserID, Skills: skills, ActiveTasks: c.ActiveTasks,
			TodoTasks: c.TodoTasks, OpenStoryPoints: c.OpenStoryPoints, WeekMinutes: c.WeekMinutes}
		byID[c.UserID] = c
	}
	labels := make([]string, len(t.Labels))
	for i, l := range t.Labels {
		labels[i] = l.Name
	}
	ranked := domain.RankCandidates(in, t.Title, labels)
	out := make([]Candidate, len(ranked))
	for i, r := range ranked {
		out[i] = byID[r.UserID]
	}
	return out
}

// aiFailed: lỗi phía Trợ lý AI (hết giờ, không gọi được, đầu ra sai sau lần thử lại) — trường hợp
// được thay bằng xếp hạng tự động. Lỗi khác (hủy yêu cầu, không ghi được nhật ký) vẫn trả về.
func aiFailed(err error) bool {
	return errors.Is(err, domain.ErrAITimeout) || errors.Is(err, domain.ErrAIUnavailable) ||
		errors.Is(err, domain.ErrAIBadOutput)
}

// fallbackSuggestions lấy Top AISuggestionCount của bảng xếp hạng làm gợi ý dự phòng.
func fallbackSuggestions(ranked []Candidate) []domain.AISuggestion {
	n := min(len(ranked), domain.AISuggestionCount)
	out := make([]domain.AISuggestion, n)
	for i := range n {
		out[i] = domain.AISuggestion{UserID: ranked[i].UserID, Reason: domain.AIFallbackReason}
	}
	return out
}

// buildSuggestInput dựng prompt input ẩn danh và bảng mã → người thật.
func buildSuggestInput(t domain.Task, cands []Candidate) (SuggestInput, map[string]uuid.UUID) {
	refs := make(map[string]uuid.UUID, len(cands))
	pcs := make([]PromptCandidate, 0, len(cands))
	for i, c := range cands {
		ref := "U" + strconv.Itoa(i+1)
		refs[ref] = c.UserID
		pcs = append(pcs, PromptCandidate{Ref: ref, Skills: c.Skills, ActiveTasks: c.ActiveTasks,
			TodoTasks: c.TodoTasks, OpenStoryPoints: c.OpenStoryPoints, WeekMinutes: c.WeekMinutes})
	}
	labels := make([]string, 0, len(t.Labels))
	for _, l := range t.Labels {
		labels = append(labels, l.Name)
	}
	return SuggestInput{
		TaskTitle:       domain.RedactSensitive(t.Title),
		TaskDescription: domain.RedactSensitive(t.Description),
		StoryPoint:      t.StoryPoint,
		Labels:          labels,
		Candidates:      pcs,
	}, refs
}

// refNames lập bảng mã → họ tên để viết lại lý do. Chỉ dùng trong server, không đưa vào prompt.
func refNames(refs map[string]uuid.UUID, cands []Candidate) map[string]string {
	byID := make(map[uuid.UUID]string, len(cands))
	for _, c := range cands {
		byID[c.UserID] = c.FullName
	}
	names := make(map[string]string, len(refs))
	for ref, id := range refs {
		names[ref] = byID[id]
	}
	return names
}

// run gọi AI với timeout tổng, thử lại 1 lần khi đầu ra sai, và ghi ai_usage_log cho MỖI lần gọi.
// Ghi nhật ký thất bại thì cả yêu cầu thất bại — luật "mọi lần gọi đều có nhật ký" không được lặng lẽ vỡ.
func (s *Service) run(ctx context.Context, cfg Config, userID, projectID uuid.UUID, kind domain.AIKind, call func(context.Context) error) error {
	ctx, cancel := context.WithTimeout(ctx, cfg.Timeout)
	defer cancel()

	var err error
	for range maxAttempts {
		start := time.Now()
		err = classify(ctx, call(ctx))
		entry := UsageLog{
			UserID: userID, ProjectID: projectID, Kind: kind, Model: s.assistant.Model(cfg.Model),
			DurationMs: int(time.Since(start).Milliseconds()), Success: err == nil, ErrorCode: errorCode(err),
		}
		// WithoutCancel: vẫn ghi được nhật ký khi ctx của yêu cầu đã hết giờ.
		if lerr := s.store.LogUsage(context.WithoutCancel(ctx), entry); lerr != nil {
			return fmt.Errorf("ai usage log: %w", lerr)
		}
		if err != nil {
			// Ghi lý do lỗi của Gemini để vận hành tra cứu; không log nội dung prompt.
			slog.WarnContext(ctx, "ai call failed", "kind", kind, "code", entry.ErrorCode, "err", err)
		}
		if !errors.Is(err, domain.ErrAIBadOutput) {
			return err
		}
	}
	return err
}

// classify chuẩn hóa lỗi adapter về các lỗi domain mà httpapi biết ánh xạ.
func classify(ctx context.Context, err error) error {
	switch {
	case err == nil:
		return nil
	case errors.Is(err, domain.ErrAITimeout), errors.Is(err, context.DeadlineExceeded),
		errors.Is(ctx.Err(), context.DeadlineExceeded):
		return fmt.Errorf("%w: %w", domain.ErrAITimeout, err)
	case errors.Is(err, context.Canceled):
		return err
	case errors.Is(err, domain.ErrAIBadOutput), errors.Is(err, domain.ErrAIUnavailable):
		return err
	}
	return fmt.Errorf("%w: %w", domain.ErrAIUnavailable, err)
}

func errorCode(err error) string {
	switch {
	case err == nil:
		return ""
	case errors.Is(err, domain.ErrAITimeout):
		return codeTimeout
	case errors.Is(err, domain.ErrAIBadOutput):
		return codeBadOutput
	case errors.Is(err, context.Canceled):
		return codeCanceled
	}
	return codeUnavailable
}
