package httpapi

import (
	"context"
	"net/http"

	"github.com/go-playground/validator/v10"
	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/ai"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// AIService là use case Trợ lý AI (CF-12; cài đặt: ai.Service).
// Cả hai endpoint chỉ TRẢ VỀ bản xem trước — không ghi công việc hay người nhận vào CSDL
// (CLAUDE.md §5.9). Manager bấm "Chấp nhận" ở giao diện → gọi API tạo / sửa công việc sẵn có.
// Quyền (Manager phụ trách), timeout và ai_usage_log đều nằm trong service.
type AIService interface {
	Decompose(ctx context.Context, actor authz.Principal, projectID uuid.UUID, requirement string) ([]domain.AIDraftTask, error)
	SuggestAssignees(ctx context.Context, actor authz.Principal, taskID uuid.UUID) ([]ai.Suggestion, error)
}

type aiHandler struct {
	svc      AIService
	validate *validator.Validate
}

// decomposeRequest: độ dài thật (10–5000 sau khi cắt khoảng trắng) do domain kiểm → 422.
// max=20000 ở đây chỉ chặn body quá lớn trước khi tới service.
type decomposeRequest struct {
	Requirement string `json:"requirement" validate:"required,max=20000"`
}

type aiDraftTaskResponse struct {
	Title       string `json:"title"`
	Description string `json:"description"`
	StoryPoint  int    `json:"storyPoint"`
	// StoryPointReason: vì sao AI chọn số điểm đó; rỗng khi AI không nêu.
	StoryPointReason string `json:"storyPointReason"`
}

type aiSuggestionResponse struct {
	UserID      string `json:"userId"`
	FullName    string `json:"fullName"`
	Reason      string `json:"reason"`
	ActiveTasks int    `json:"activeTasks"`
	WeekMinutes int    `json:"weekMinutes"`
}

// decompose: POST /projects/{projectID}/ai/decompose → danh sách công việc cha nháp.
func (h *aiHandler) decompose(w http.ResponseWriter, r *http.Request) {
	actor, _ := principalFrom(r.Context())
	pid, err := pathUUID(r, "projectID", errProjectIDInvalid)
	if err != nil {
		writeError(w, r, err)
		return
	}
	var req decomposeRequest
	if err := decodeAndValidate(w, r, h.validate, &req); err != nil {
		writeError(w, r, err)
		return
	}
	drafts, err := h.svc.Decompose(r.Context(), actor, pid, req.Requirement)
	if err != nil {
		writeError(w, r, err)
		return
	}
	items := make([]aiDraftTaskResponse, 0, len(drafts))
	for _, d := range drafts {
		items = append(items, aiDraftTaskResponse{Title: d.Title, Description: d.Description, StoryPoint: d.StoryPoint,
			StoryPointReason: d.StoryPointReason})
	}
	writeJSON(w, http.StatusOK, itemsResponse[aiDraftTaskResponse]{Items: items})
}

// suggestAssignees: POST /tasks/{taskID}/ai/suggest-assignees → tối đa 3 người kèm lý do.
// Dùng POST (không phải GET) vì mỗi lần gọi tốn hạn mức AI và ghi ai_usage_log.
func (h *aiHandler) suggestAssignees(w http.ResponseWriter, r *http.Request) {
	actor, _ := principalFrom(r.Context())
	tid, err := pathUUID(r, "taskID", errTaskIDInvalid)
	if err != nil {
		writeError(w, r, err)
		return
	}
	sugs, err := h.svc.SuggestAssignees(r.Context(), actor, tid)
	if err != nil {
		writeError(w, r, err)
		return
	}
	items := make([]aiSuggestionResponse, 0, len(sugs))
	for _, s := range sugs {
		items = append(items, aiSuggestionResponse{
			UserID: s.UserID.String(), FullName: s.FullName, Reason: s.Reason,
			ActiveTasks: s.ActiveTasks, WeekMinutes: s.WeekMinutes,
		})
	}
	writeJSON(w, http.StatusOK, itemsResponse[aiSuggestionResponse]{Items: items})
}
