package ai_test

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/ai"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

var now = time.Date(2026, 11, 26, 3, 0, 0, 0, time.UTC)

var (
	pid       = uuid.New()
	managerID = uuid.New()
	memberID  = uuid.New()
	ceoID     = uuid.New()
	adminID   = uuid.New()
	rootTask  = uuid.New()
	subTask   = uuid.New()
	userA     = uuid.New()
	userB     = uuid.New()
)

type fakeProjects struct{}

// Get: Manager phụ trách, thành viên và CEO xem được; Admin/người ngoài → ErrProjectNotFound.
func (fakeProjects) Get(_ context.Context, actor authz.Principal, id uuid.UUID) (domain.Project, error) {
	if id != pid {
		return domain.Project{}, domain.ErrProjectNotFound
	}
	switch {
	case actor.Role == domain.RoleCEO, actor.UserID == managerID, actor.UserID == memberID:
		return domain.Project{ID: pid, Name: "Alpha", ManagerID: managerID}, nil
	}
	return domain.Project{}, domain.ErrProjectNotFound
}

type fakeTasks struct{}

func (fakeTasks) Get(ctx context.Context, actor authz.Principal, id uuid.UUID) (domain.Task, error) {
	if _, err := (fakeProjects{}).Get(ctx, actor, pid); err != nil {
		return domain.Task{}, domain.ErrTaskNotFound
	}
	sp := 5
	switch id {
	case rootTask:
		return domain.Task{ID: id, ProjectID: pid, Title: "API đăng nhập", Description: "liên hệ a@b.com",
			StoryPoint: &sp, Labels: []domain.TaskLabel{{Name: "backend"}}}, nil
	case subTask:
		return domain.Task{ID: id, ProjectID: pid, ParentID: &rootTask, Title: "Viết test"}, nil
	}
	return domain.Task{}, domain.ErrTaskNotFound
}

type fakeStore struct {
	logs       []ai.UsageLog
	candidates []ai.Candidate
	from, to   time.Time
	logErr     error
}

func (f *fakeStore) LogUsage(_ context.Context, l ai.UsageLog) error {
	f.logs = append(f.logs, l)
	return f.logErr
}

func (f *fakeStore) Candidates(_ context.Context, _ uuid.UUID, from, to time.Time) ([]ai.Candidate, error) {
	f.from, f.to = from, to
	return f.candidates, nil
}

// fakeAssistant trả lần lượt từng phản hồi trong danh sách (để test thử lại).
type fakeAssistant struct {
	drafts      [][]domain.AIDraftTask
	suggestions [][]domain.AIRawSuggestion
	errs        []error
	calls       int
	lastDec     ai.DecomposeInput
	lastSug     ai.SuggestInput
	block       bool // chờ ctx hết hạn
}

func (f *fakeAssistant) Model(configured string) string {
	if configured == "" {
		return "fake-model"
	}
	return configured
}

// fakeConfig là cấu hình AI hiệu lực; test đổi cfg giữa hai lần gọi để mô phỏng Admin bấm lưu.
type fakeConfig struct {
	cfg ai.Config
	err error
}

func (f *fakeConfig) AIConfig(context.Context) (ai.Config, error) { return f.cfg, f.err }

func (f *fakeAssistant) next(ctx context.Context) (int, error) {
	i := f.calls
	f.calls++
	if f.block {
		<-ctx.Done()
		return i, ctx.Err()
	}
	if i < len(f.errs) && f.errs[i] != nil {
		return i, f.errs[i]
	}
	return i, nil
}

func (f *fakeAssistant) Decompose(ctx context.Context, in ai.DecomposeInput) ([]domain.AIDraftTask, error) {
	f.lastDec = in
	i, err := f.next(ctx)
	if err != nil {
		return nil, err
	}
	return f.drafts[min(i, len(f.drafts)-1)], nil
}

func (f *fakeAssistant) SuggestAssignees(ctx context.Context, in ai.SuggestInput) ([]domain.AIRawSuggestion, error) {
	f.lastSug = in
	i, err := f.next(ctx)
	if err != nil {
		return nil, err
	}
	return f.suggestions[min(i, len(f.suggestions)-1)], nil
}

func pr(id uuid.UUID, r domain.Role) authz.Principal { return authz.Principal{UserID: id, Role: r} }

func newSvc(a *fakeAssistant, st *fakeStore, timeout time.Duration) *ai.Service {
	return newSvcWithConfig(a, st, &fakeConfig{cfg: ai.Config{Enabled: true, Timeout: timeout}})
}

func newSvcWithConfig(a *fakeAssistant, st *fakeStore, cfg *fakeConfig) *ai.Service {
	return ai.NewService(a, st, fakeProjects{}, fakeTasks{}, cfg, func() time.Time { return now })
}

var goodDrafts = []domain.AIDraftTask{
	{Title: "Thiết kế CSDL", Description: "Bảng người dùng", StoryPoint: 3},
	{Title: "API đăng nhập", StoryPoint: 5},
}

const requirement = "Xây dựng chức năng đăng nhập, liên hệ khách hàng qua kh@acme.vn hoặc 0912 345 678."

func TestDecomposeAuthz(t *testing.T) {
	cases := []struct {
		name  string
		actor authz.Principal
		want  error
	}{
		{"manager phụ trách", pr(managerID, domain.RoleManager), nil},
		{"member trong dự án → 403", pr(memberID, domain.RoleMember), domain.ErrForbidden},
		{"CEO chỉ xem → 403", pr(ceoID, domain.RoleCEO), domain.ErrForbidden},
		{"admin không thấy dự án → 404", pr(adminID, domain.RoleAdmin), domain.ErrProjectNotFound},
		{"manager khác → 404", pr(uuid.New(), domain.RoleManager), domain.ErrProjectNotFound},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			a := &fakeAssistant{drafts: [][]domain.AIDraftTask{goodDrafts}}
			st := &fakeStore{}
			_, err := newSvc(a, st, time.Second).Decompose(context.Background(), tc.actor, pid, requirement)
			if !errors.Is(err, tc.want) {
				t.Fatalf("err = %v, want %v", err, tc.want)
			}
			if tc.want != nil && (a.calls != 0 || len(st.logs) != 0) {
				t.Fatalf("không được gọi AI khi không có quyền: calls=%d logs=%d", a.calls, len(st.logs))
			}
		})
	}
}

func TestDecomposeSuccessRedactsAndLogs(t *testing.T) {
	a := &fakeAssistant{drafts: [][]domain.AIDraftTask{goodDrafts}}
	st := &fakeStore{}
	got, err := newSvc(a, st, time.Second).Decompose(context.Background(), pr(managerID, domain.RoleManager), pid, requirement)
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 2 || got[1].StoryPoint != 5 {
		t.Fatalf("got %+v", got)
	}
	if strings.Contains(a.lastDec.Requirement, "kh@acme.vn") || strings.Contains(a.lastDec.Requirement, "345 678") {
		t.Fatalf("prompt còn dữ liệu nhạy cảm: %q", a.lastDec.Requirement)
	}
	if a.lastDec.ProjectName != "Alpha" {
		t.Fatalf("project name = %q", a.lastDec.ProjectName)
	}
	if len(st.logs) != 1 {
		t.Fatalf("logs = %d, want 1", len(st.logs))
	}
	l := st.logs[0]
	if !l.Success || l.Kind != domain.AIKindDecompose || l.Model != "fake-model" || l.UserID != managerID ||
		l.ProjectID != pid || l.DurationMs < 0 || l.ErrorCode != "" {
		t.Fatalf("log = %+v", l)
	}
}

func TestDecomposeInvalidRequirementNoCall(t *testing.T) {
	a := &fakeAssistant{drafts: [][]domain.AIDraftTask{goodDrafts}}
	st := &fakeStore{}
	_, err := newSvc(a, st, time.Second).Decompose(context.Background(), pr(managerID, domain.RoleManager), pid, "  ngắn ")
	if !errors.Is(err, domain.ErrInvalidAIRequirement) {
		t.Fatalf("err = %v", err)
	}
	if a.calls != 0 || len(st.logs) != 0 {
		t.Fatal("không được gọi AI khi yêu cầu không hợp lệ")
	}
}

func TestDecomposeRetriesOnceOnBadOutput(t *testing.T) {
	bad := []domain.AIDraftTask{{Title: "", StoryPoint: 4}} // tiêu đề rỗng, SP không Fibonacci
	cases := []struct {
		name      string
		a         *fakeAssistant
		want      error
		wantCalls int
		wantLogs  []string // mã lỗi từng dòng log; "" = thành công
	}{
		{"đầu ra sai lần 1, đúng lần 2", &fakeAssistant{drafts: [][]domain.AIDraftTask{bad, goodDrafts}}, nil, 2, []string{"bad_output", ""}},
		{"adapter báo bad output lần 1", &fakeAssistant{drafts: [][]domain.AIDraftTask{goodDrafts}, errs: []error{domain.ErrAIBadOutput}}, nil, 2, []string{"bad_output", ""}},
		{"sai cả hai lần", &fakeAssistant{drafts: [][]domain.AIDraftTask{bad}}, domain.ErrAIBadOutput, 2, []string{"bad_output", "bad_output"}},
		{"dịch vụ lỗi không thử lại", &fakeAssistant{errs: []error{domain.ErrAIUnavailable}}, domain.ErrAIUnavailable, 1, []string{"unavailable"}},
		{"lỗi lạ coi như unavailable", &fakeAssistant{errs: []error{errors.New("boom")}}, domain.ErrAIUnavailable, 1, []string{"unavailable"}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			st := &fakeStore{}
			_, err := newSvc(tc.a, st, time.Second).Decompose(context.Background(), pr(managerID, domain.RoleManager), pid, requirement)
			if !errors.Is(err, tc.want) {
				t.Fatalf("err = %v, want %v", err, tc.want)
			}
			if tc.a.calls != tc.wantCalls {
				t.Fatalf("calls = %d, want %d", tc.a.calls, tc.wantCalls)
			}
			if len(st.logs) != len(tc.wantLogs) {
				t.Fatalf("logs = %d, want %d", len(st.logs), len(tc.wantLogs))
			}
			for i, code := range tc.wantLogs {
				if st.logs[i].ErrorCode != code || st.logs[i].Success != (code == "") {
					t.Fatalf("log[%d] = %+v, want code %q", i, st.logs[i], code)
				}
			}
		})
	}
}

func TestDecomposeTimeout(t *testing.T) {
	a := &fakeAssistant{block: true}
	st := &fakeStore{}
	_, err := newSvc(a, st, 20*time.Millisecond).Decompose(context.Background(), pr(managerID, domain.RoleManager), pid, requirement)
	if !errors.Is(err, domain.ErrAITimeout) {
		t.Fatalf("err = %v, want ErrAITimeout", err)
	}
	if a.calls != 1 {
		t.Fatalf("hết giờ không thử lại: calls = %d", a.calls)
	}
	if len(st.logs) != 1 || st.logs[0].ErrorCode != "timeout" || st.logs[0].DurationMs < 20 {
		t.Fatalf("logs = %+v", st.logs)
	}
}

func TestDecomposeLogFailureIsError(t *testing.T) {
	a := &fakeAssistant{drafts: [][]domain.AIDraftTask{goodDrafts}}
	st := &fakeStore{logErr: errors.New("db down")}
	_, err := newSvc(a, st, time.Second).Decompose(context.Background(), pr(managerID, domain.RoleManager), pid, requirement)
	if err == nil {
		t.Fatal("ghi ai_usage_log lỗi phải báo lỗi (mỗi lần gọi AI bắt buộc có nhật ký)")
	}
}

func candidates() []ai.Candidate {
	return []ai.Candidate{
		{UserID: userA, FullName: "Nguyễn An", ActiveTasks: 1, WeekMinutes: 600,
			Skills: []ai.CandidateSkill{{Name: "Go", Level: domain.SkillSenior}}},
		{UserID: userB, FullName: "Trần Bình", ActiveTasks: 3, WeekMinutes: 1200},
	}
}

func TestSuggestAuthz(t *testing.T) {
	cases := []struct {
		name  string
		actor authz.Principal
		task  uuid.UUID
		want  error
	}{
		{"manager phụ trách", pr(managerID, domain.RoleManager), rootTask, nil},
		{"member → 403", pr(memberID, domain.RoleMember), rootTask, domain.ErrForbidden},
		{"CEO → 403", pr(ceoID, domain.RoleCEO), rootTask, domain.ErrForbidden},
		{"admin → 404", pr(adminID, domain.RoleAdmin), rootTask, domain.ErrTaskNotFound},
		{"việc không tồn tại → 404", pr(managerID, domain.RoleManager), uuid.New(), domain.ErrTaskNotFound},
		{"việc con → không gợi ý", pr(managerID, domain.RoleManager), subTask, domain.ErrAISuggestRootOnly},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			a := &fakeAssistant{suggestions: [][]domain.AIRawSuggestion{{{Ref: "U1", Reason: "Giỏi Go"}}}}
			st := &fakeStore{candidates: candidates()}
			_, err := newSvc(a, st, time.Second).SuggestAssignees(context.Background(), tc.actor, tc.task)
			if !errors.Is(err, tc.want) {
				t.Fatalf("err = %v, want %v", err, tc.want)
			}
			if tc.want != nil && a.calls != 0 {
				t.Fatal("không được gọi AI")
			}
		})
	}
}

func TestSuggestAnonymizesAndMapsBack(t *testing.T) {
	a := &fakeAssistant{suggestions: [][]domain.AIRawSuggestion{{
		{Ref: "U2", Reason: "Còn trống lịch"},
		{Ref: "U9", Reason: "bịa"},
		{Ref: "U1", Reason: "Giỏi Go"},
	}}}
	st := &fakeStore{candidates: candidates()}
	got, err := newSvc(a, st, time.Second).SuggestAssignees(context.Background(), pr(managerID, domain.RoleManager), rootTask)
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 2 || got[0].UserID != userB || got[0].FullName != "Trần Bình" || got[1].UserID != userA ||
		got[1].ActiveTasks != 1 || got[1].WeekMinutes != 600 {
		t.Fatalf("got %+v", got)
	}
	in := a.lastSug
	if len(in.Candidates) != 2 || in.Candidates[0].Ref != "U1" || in.Candidates[1].Ref != "U2" {
		t.Fatalf("refs = %+v", in.Candidates)
	}
	if strings.Contains(in.TaskDescription, "a@b.com") {
		t.Fatalf("mô tả còn email: %q", in.TaskDescription)
	}
	if len(in.Labels) != 1 || in.Labels[0] != "backend" || in.StoryPoint == nil || *in.StoryPoint != 5 {
		t.Fatalf("input = %+v", in)
	}
	from, to := domain.WeekRange(now)
	if !st.from.Equal(from) || !st.to.Equal(to) {
		t.Fatalf("khoảng tuần = %v..%v", st.from, st.to)
	}
	if len(st.logs) != 1 || st.logs[0].Kind != domain.AIKindSuggestAssignees || !st.logs[0].Success {
		t.Fatalf("logs = %+v", st.logs)
	}
}

// GV10: Gemini lỗi/hết giờ → vẫn trả Top 3 theo xếp hạng luật, lý do ghi rõ là xếp hạng tự động.
// Ứng viên mẫu: A tải 3×1 + 600/240 = 5; B tải 3×3 + 1200/240 = 14; không ai khớp kỹ năng → A trước B.
func TestSuggestFallbackWhenAIFails_GV10(t *testing.T) {
	cases := []struct {
		name     string
		a        *fakeAssistant
		wantCode string
		wantLogs int
	}{
		{"hết giờ", &fakeAssistant{block: true}, "timeout", 1},
		{"không gọi được", &fakeAssistant{errs: []error{domain.ErrAIUnavailable}}, "", 1},
		{"đầu ra sai cả 2 lần", &fakeAssistant{suggestions: [][]domain.AIRawSuggestion{
			{{Ref: "U7", Reason: "bịa"}}, {{Ref: "U8", Reason: "bịa"}},
		}}, "bad_output", 2},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			st := &fakeStore{candidates: candidates()}
			got, err := newSvc(tc.a, st, 20*time.Millisecond).SuggestAssignees(context.Background(), pr(managerID, domain.RoleManager), rootTask)
			if err != nil {
				t.Fatalf("err = %v, want dự phòng", err)
			}
			if len(got) != 2 || got[0].UserID != userA || got[1].UserID != userB || got[0].FullName != "Nguyễn An" {
				t.Fatalf("got = %+v", got)
			}
			for _, g := range got {
				if g.Reason != "Xếp hạng tự động do Trợ lý AI không phản hồi" {
					t.Fatalf("reason = %q", g.Reason)
				}
			}
			// Lần gọi lỗi vẫn phải có ai_usage_log (CLAUDE.md §5.9).
			if len(st.logs) != tc.wantLogs || st.logs[len(st.logs)-1].Success {
				t.Fatalf("logs = %+v", st.logs)
			}
			if tc.wantCode != "" && st.logs[0].ErrorCode != tc.wantCode {
				t.Fatalf("error code = %q, want %q", st.logs[0].ErrorCode, tc.wantCode)
			}
		})
	}
}

// GV10: tối đa 15 người vào prompt, chọn theo xếp hạng luật (người khớp kỹ năng lên đầu).
func TestSuggestSendsTop15ToPrompt_GV10(t *testing.T) {
	cands := make([]ai.Candidate, 20)
	for i := range cands {
		cands[i] = ai.Candidate{UserID: uuid.New(), FullName: "NV", ActiveTasks: i}
	}
	// Người cuối danh sách khớp nhãn "backend" và đang rảnh → hạng 1.
	expert := uuid.New()
	cands[19] = ai.Candidate{UserID: expert, FullName: "Chuyên gia", Skills: []ai.CandidateSkill{{Name: "Backend"}}}
	a := &fakeAssistant{suggestions: [][]domain.AIRawSuggestion{{{Ref: "U1", Reason: "Khớp backend"}}}}
	st := &fakeStore{candidates: cands}
	got, err := newSvc(a, st, time.Second).SuggestAssignees(context.Background(), pr(managerID, domain.RoleManager), rootTask)
	if err != nil {
		t.Fatal(err)
	}
	in := a.lastSug.Candidates
	if len(in) != domain.AIPromptCandidateMax {
		t.Fatalf("prompt có %d ứng viên, want %d", len(in), domain.AIPromptCandidateMax)
	}
	// Sau chuyên gia: ActiveTasks 0..13 (14 người tải thấp nhất); người tải 14..18 bị loại.
	if len(in[0].Skills) != 1 || in[1].ActiveTasks != 0 || in[14].ActiveTasks != 13 {
		t.Fatalf("thứ tự prompt sai: đầu %+v, cuối %+v", in[0], in[14])
	}
	if len(got) != 1 || got[0].UserID != expert || got[0].Reason != "Khớp backend" {
		t.Fatalf("got = %+v", got)
	}
}

func TestSuggestNoCandidates(t *testing.T) {
	a := &fakeAssistant{}
	st := &fakeStore{}
	_, err := newSvc(a, st, time.Second).SuggestAssignees(context.Background(), pr(managerID, domain.RoleManager), rootTask)
	if !errors.Is(err, domain.ErrAINoCandidates) {
		t.Fatalf("err = %v", err)
	}
	if a.calls != 0 || len(st.logs) != 0 {
		t.Fatal("không có ứng viên thì không gọi AI")
	}
}

func TestSuggestRetriesWhenAllRefsInvalid(t *testing.T) {
	a := &fakeAssistant{suggestions: [][]domain.AIRawSuggestion{
		{{Ref: "U7", Reason: "bịa"}},
		{{Ref: "U1", Reason: "Giỏi Go"}},
	}}
	st := &fakeStore{candidates: candidates()}
	got, err := newSvc(a, st, time.Second).SuggestAssignees(context.Background(), pr(managerID, domain.RoleManager), rootTask)
	if err != nil {
		t.Fatal(err)
	}
	if a.calls != 2 || len(got) != 1 || got[0].UserID != userA {
		t.Fatalf("calls=%d got=%+v", a.calls, got)
	}
	if len(st.logs) != 2 || st.logs[0].ErrorCode != "bad_output" {
		t.Fatalf("logs = %+v", st.logs)
	}
}

// Lý do AI viết theo mã ẩn danh; người dùng phải thấy tên, còn Gemini thì không bao giờ nhận tên.
func TestSuggestReasonShowsNames_CF12(t *testing.T) {
	// Mã đứng đúng chỗ cắt 500 ký tự: đổi tên trước rồi mới cắt, không để "U10" bị cắt thành "U1".
	long := strings.Repeat("ý", domain.AIReasonMaxRunes-2) + "U10"
	cands := make([]ai.Candidate, 12)
	for i := range cands {
		cands[i] = ai.Candidate{UserID: uuid.New(), FullName: "Người " + string(rune('A'+i)), ActiveTasks: i}
	}
	a := &fakeAssistant{suggestions: [][]domain.AIRawSuggestion{{
		{Ref: "U1", Reason: "U1 ít việc hơn U2, U10 và U77"},
		{Ref: "U2", Reason: long},
	}}}
	got, err := newSvc(a, &fakeStore{candidates: cands}, time.Second).
		SuggestAssignees(context.Background(), pr(managerID, domain.RoleManager), rootTask)
	if err != nil {
		t.Fatal(err)
	}
	if want := "Người A ít việc hơn Người B, Người J và ứng viên khác"; got[0].Reason != want {
		t.Errorf("reason = %q, want %q", got[0].Reason, want)
	}
	if !strings.HasSuffix(got[1].Reason, "ýNg") {
		t.Errorf("lý do dài kết thúc bằng %q, muốn phần đầu của tên", got[1].Reason[len(got[1].Reason)-6:])
	}
	if sent := fmt.Sprintf("%+v", a.lastSug); strings.Contains(sent, "Người ") {
		t.Errorf("tên thật lọt vào dữ liệu gửi AI: %s", sent)
	}
}
