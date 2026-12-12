package httpapi

import (
	"context"
	"net/http"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/activity"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// ActivityService: xem nhật ký thao tác theo dự án (YCPCN-15). Chỉ đọc — không có route ghi.
type ActivityService interface {
	ListProject(ctx context.Context, actor authz.Principal, projectID uuid.UUID, p domain.PageRequest) (domain.Page[activity.Record], error)
}

type activityHandler struct{ svc ActivityService }

type activityResponse struct {
	ID         uuid.UUID `json:"id"`
	ActorID    uuid.UUID `json:"actorId"`
	ActorName  string    `json:"actorName"`
	Action     string    `json:"action"`
	EntityType string    `json:"entityType"`
	EntityID   uuid.UUID `json:"entityId"`
	Detail     string    `json:"detail"`
	CreatedAt  time.Time `json:"createdAt"`
}

// listProject: GET /projects/{projectID}/activity?page=&pageSize= — Manager phụ trách, CEO.
func (h *activityHandler) listProject(w http.ResponseWriter, r *http.Request) {
	actor, _ := principalFrom(r.Context())
	pid, err := pathUUID(r, "projectID", errProjectIDInvalid)
	if err != nil {
		writeError(w, r, err)
		return
	}
	page, err := queryInt(r, "page", 1)
	if err != nil {
		writeError(w, r, err)
		return
	}
	size, err := queryInt(r, "pageSize", domain.DefaultPageSize)
	if err != nil {
		writeError(w, r, err)
		return
	}
	res, err := h.svc.ListProject(r.Context(), actor, pid, domain.NewPageRequest(page, size))
	if err != nil {
		writeError(w, r, err)
		return
	}
	items := make([]activityResponse, 0, len(res.Items))
	for _, x := range res.Items {
		items = append(items, activityResponse{
			ID: x.ID, ActorID: x.ActorID, ActorName: x.ActorName, Action: string(x.Action),
			EntityType: string(x.EntityType), EntityID: x.EntityID, Detail: x.Detail, CreatedAt: x.CreatedAt,
		})
	}
	writeJSON(w, http.StatusOK, pageResponse[activityResponse]{
		Items: items, Page: res.Page, PageSize: res.PageSize, Total: res.Total,
	})
}
