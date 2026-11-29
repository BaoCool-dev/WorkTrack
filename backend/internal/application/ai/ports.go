// Package ai: use case Trợ lý AI (CF-12) — phân rã yêu cầu và gợi ý nhân sự.
// Kết quả LUÔN là bản xem trước (CLAUDE.md §5.9): package này không ghi công việc hay người nhận
// vào CSDL. Thứ duy nhất được ghi là ai_usage_log (mỗi lần gọi AI một dòng, kèm thời gian phản hồi).
// Manager bấm Chấp nhận ở giao diện → đi qua API tạo / giao việc sẵn có, với đầy đủ kiểm quyền.
package ai

import (
	"context"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// Assistant là cổng ra mô hình AI (Gemini hoặc bản giả lập). Adapter trả:
//   - domain.ErrAIBadOutput khi đầu ra không đọc được theo schema;
//   - domain.ErrAIUnavailable khi dịch vụ lỗi / hết hạn mức;
//   - lỗi của ctx (DeadlineExceeded) khi quá thời gian — use case đổi sang ErrAITimeout.
type Assistant interface {
	// Model là tên mô hình, ghi vào ai_usage_log.model.
	Model() string
	Decompose(ctx context.Context, in DecomposeInput) ([]domain.AIDraftTask, error)
	SuggestAssignees(ctx context.Context, in SuggestInput) ([]domain.AIRawSuggestion, error)
}

// DecomposeInput là dữ liệu đưa vào prompt phân rã — đã che email / số điện thoại.
type DecomposeInput struct {
	ProjectName string
	Requirement string
}

// SuggestInput là dữ liệu đưa vào prompt gợi ý nhân sự. Ứng viên CHỈ có mã ẩn danh (U1, U2…):
// không họ tên, không email — server tự ánh xạ ngược sau khi AI trả lời.
type SuggestInput struct {
	TaskTitle       string
	TaskDescription string
	StoryPoint      *int
	Labels          []string
	Candidates      []PromptCandidate
}

// PromptCandidate là một ứng viên trong prompt.
type PromptCandidate struct {
	Ref         string
	Skills      []CandidateSkill
	ActiveTasks int // số công việc gốc đang làm ở mọi dự án
	WeekMinutes int // số phút đã ghi tuần này
}

// CandidateSkill là kỹ năng + cấp độ của một ứng viên.
type CandidateSkill struct {
	Name  string
	Level domain.SkillLevel
}

// Candidate là thành viên dự án có thể nhận việc (Manager/Member còn hoạt động).
type Candidate struct {
	UserID      uuid.UUID
	FullName    string
	Skills      []CandidateSkill
	ActiveTasks int
	WeekMinutes int
}

// UsageLog là một dòng ai_usage_log. Không lưu prompt hay kết quả (giả định mục C).
type UsageLog struct {
	UserID     uuid.UUID
	ProjectID  uuid.UUID
	Kind       domain.AIKind
	Model      string
	DurationMs int
	Success    bool
	ErrorCode  string // rỗng khi Success
}

// Store là port dữ liệu của Trợ lý AI.
type Store interface {
	LogUsage(ctx context.Context, l UsageLog) error
	// Candidates: thành viên dự án nhận được việc, kèm kỹ năng, số việc gốc đang làm và phút đã ghi trong [from, to].
	Candidates(ctx context.Context, projectID uuid.UUID, from, to time.Time) ([]Candidate, error)
}

// Projects kiểm quyền xem dự án (ErrProjectNotFound nếu không xem được).
type Projects interface {
	Get(ctx context.Context, actor authz.Principal, id uuid.UUID) (domain.Project, error)
}

// Tasks kiểm quyền xem công việc (ErrTaskNotFound nếu không xem được) — chính task.Service.Get.
type Tasks interface {
	Get(ctx context.Context, actor authz.Principal, id uuid.UUID) (domain.Task, error)
}

// Suggestion là một gợi ý nhân sự trả cho giao diện (bản xem trước).
type Suggestion struct {
	UserID      uuid.UUID
	FullName    string
	Reason      string
	ActiveTasks int
	WeekMinutes int
}
