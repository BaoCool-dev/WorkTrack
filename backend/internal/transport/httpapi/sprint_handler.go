package httpapi

import (
	"context"
	"net/http"
	"time"

	"github.com/go-playground/validator/v10"
	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/sprint"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// SprintService là use case chu kỳ làm việc (CF-13, cài đặt: sprint.Service).
type SprintService interface {
	List(ctx context.Context, actor authz.Principal, projectID uuid.UUID) ([]domain.Sprint, error)
	Create(ctx context.Context, actor authz.Principal, projectID uuid.UUID, in sprint.CreateInput) (domain.Sprint, error)
	Activate(ctx context.Context, actor authz.Principal, projectID, id uuid.UUID) (domain.Sprint, error)
	Close(ctx context.Context, actor authz.Principal, projectID, id uuid.UUID) (domain.Sprint, error)
}

type sprintHandler struct {
	svc      SprintService
	validate *validator.Validate
}

var errSprintIDInvalid = errBadRequest("SPRINT_ID_INVALID", "Mã chu kỳ không hợp lệ")

type sprintRequest struct {
	Name      string  `json:"name" validate:"max=1000"`
	Goal      *string `json:"goal" validate:"omitempty,max=5000"`
	StartDate string  `json:"startDate" validate:"required"`
	EndDate   string  `json:"endDate" validate:"required"`
}

type sprintResponse struct {
	ID          string              `json:"id"`
	ProjectID   string              `json:"projectId"`
	Name        string              `json:"name"`
	Goal        *string             `json:"goal"`
	StartDate   string              `json:"startDate"`
	EndDate     string              `json:"endDate"`
	Status      domain.SprintStatus `json:"status"`
	CreatedAt   time.Time           `json:"createdAt"`
	UpdatedAt   time.Time           `json:"updatedAt"`
	ActivatedAt *time.Time          `json:"activatedAt"`
	ClosedAt    *time.Time          `json:"closedAt"`
}

func toSprintResponse(s domain.Sprint) sprintResponse {
	return sprintResponse{
		ID: s.ID.String(), ProjectID: s.ProjectID.String(), Name: s.Name, Goal: s.Goal,
		StartDate: s.StartDate.Format(dateLayout), EndDate: s.EndDate.Format(dateLayout), Status: s.Status,
		CreatedAt: s.CreatedAt, UpdatedAt: s.UpdatedAt, ActivatedAt: s.ActivatedAt, ClosedAt: s.ClosedAt,
	}
}

func (h *sprintHandler) list(w http.ResponseWriter, r *http.Request) {
	actor, _ := principalFrom(r.Context())
	pid, err := pathUUID(r, "projectID", errProjectIDInvalid)
	if err != nil {
		writeError(w, r, err)
		return
	}
	xs, err := h.svc.List(r.Context(), actor, pid)
	if err != nil {
		writeError(w, r, err)
		return
	}
	items := make([]sprintResponse, 0, len(xs))
	for _, s := range xs {
		items = append(items, toSprintResponse(s))
	}
	writeJSON(w, http.StatusOK, itemsResponse[sprintResponse]{Items: items})
}

func (h *sprintHandler) create(w http.ResponseWriter, r *http.Request) {
	actor, _ := principalFrom(r.Context())
	pid, err := pathUUID(r, "projectID", errProjectIDInvalid)
	if err != nil {
		writeError(w, r, err)
		return
	}
	var req sprintRequest
	if err := decodeAndValidate(w, r, h.validate, &req); err != nil {
		writeError(w, r, err)
		return
	}
	start, err := parseDate(&req.StartDate)
	if err != nil {
		writeError(w, r, err)
		return
	}
	end, err := parseDate(&req.EndDate)
	if err != nil {
		writeError(w, r, err)
		return
	}
	s, err := h.svc.Create(r.Context(), actor, pid, sprint.CreateInput{
		Name: req.Name, Goal: req.Goal, StartDate: *start, EndDate: *end,
	})
	if err != nil {
		writeError(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, toSprintResponse(s))
}

func (h *sprintHandler) activate(w http.ResponseWriter, r *http.Request) {
	h.transition(w, r, h.svc.Activate)
}

func (h *sprintHandler) close(w http.ResponseWriter, r *http.Request) {
	h.transition(w, r, h.svc.Close)
}

func (h *sprintHandler) transition(w http.ResponseWriter, r *http.Request,
	do func(context.Context, authz.Principal, uuid.UUID, uuid.UUID) (domain.Sprint, error)) {
	actor, _ := principalFrom(r.Context())
	pid, err := pathUUID(r, "projectID", errProjectIDInvalid)
	if err != nil {
		writeError(w, r, err)
		return
	}
	id, err := pathUUID(r, "sprintID", errSprintIDInvalid)
	if err != nil {
		writeError(w, r, err)
		return
	}
	s, err := do(r.Context(), actor, pid, id)
	if err != nil {
		writeError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, toSprintResponse(s))
}
