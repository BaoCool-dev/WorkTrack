package httpapi

import (
	"context"
	"net/http"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/report"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// ReportService là use case báo cáo hiệu suất (CF-10, CF-11; cài đặt: report.Service).
// Chỉ có hàm đọc: Dashboard CEO là màn chỉ xem (CLAUDE.md §5.2), không có endpoint ghi nào ở đây.
type ReportService interface {
	ProjectReport(ctx context.Context, actor authz.Principal, projectID uuid.UUID) (domain.ProjectReport, error)
	CompanyReport(ctx context.Context, actor authz.Principal) (domain.CompanyReport, error)
	MyWeek(ctx context.Context, actor authz.Principal) (report.Week, error)
}

type reportHandler struct{ svc ReportService }

// ---- DTO ----

type countsResponse struct {
	Todo       int `json:"todo"`
	InProgress int `json:"inProgress"`
	Done       int `json:"done"`
	Total      int `json:"total"`
}

type storyPointsResponse struct {
	Done  int `json:"done"`
	Total int `json:"total"`
}

type complianceResponse struct {
	OnTime  int      `json:"onTime"`
	Late    int      `json:"late"`
	NoDue   int      `json:"noDue"`
	Percent *float64 `json:"percent"` // null khi chưa có việc Done có hạn
}

type hoursResponse struct {
	EstimatedMinutes int    `json:"estimatedMinutes"`
	ActualMinutes    int    `json:"actualMinutes"`
	DeviationMinutes int    `json:"deviationMinutes"`
	Level            string `json:"level"`
}

type reworkResponse struct {
	Rejected int      `json:"rejected"`
	Reviewed int      `json:"reviewed"`
	Percent  *float64 `json:"percent"`
}

type summaryResponse struct {
	Counts      countsResponse      `json:"counts"`
	StoryPoints storyPointsResponse `json:"storyPoints"`
	Compliance  complianceResponse  `json:"compliance"`
	Hours       hoursResponse       `json:"hours"`
	Rework      reworkResponse      `json:"rework"`
	Overdue     int                 `json:"overdue"`
}

func toSummaryResponse(s domain.ReportSummary) summaryResponse {
	return summaryResponse{
		Counts:      countsResponse{Todo: s.Counts.Todo, InProgress: s.Counts.InProgress, Done: s.Counts.Done, Total: s.Counts.Total},
		StoryPoints: storyPointsResponse{Done: s.StoryPoints.Done, Total: s.StoryPoints.Total},
		Compliance:  complianceResponse{OnTime: s.Compliance.OnTime, Late: s.Compliance.Late, NoDue: s.Compliance.NoDue, Percent: s.Compliance.Percent},
		Hours: hoursResponse{
			EstimatedMinutes: s.Hours.EstimatedMinutes, ActualMinutes: s.Hours.ActualMinutes,
			DeviationMinutes: s.Hours.DeviationMinutes, Level: string(s.Hours.Level),
		},
		Rework:  reworkResponse{Rejected: s.Rework.Rejected, Reviewed: s.Rework.Reviewed, Percent: s.Rework.Percent},
		Overdue: s.Overdue,
	}
}

type assigneeReportResponse struct {
	UserID  *string         `json:"userId"` // null = nhóm "Chưa giao"
	Name    string          `json:"name"`
	Summary summaryResponse `json:"summary"`
}

type taskReportResponse struct {
	ID               string  `json:"id"`
	Title            string  `json:"title"`
	AssigneeID       *string `json:"assigneeId"`
	AssigneeName     string  `json:"assigneeName"`
	StatusGroup      string  `json:"statusGroup"`
	StoryPoint       *int    `json:"storyPoint"`
	EstimatedMinutes *int    `json:"estimatedMinutes"`
	ActualMinutes    int     `json:"actualMinutes"`
	DeviationMinutes int     `json:"deviationMinutes"`
	Level            string  `json:"level"`
	DueDate          *string `json:"dueDate"`
	Deadline         string  `json:"deadline"`
	Overdue          bool    `json:"overdue"`
	Rejected         bool    `json:"rejected"`
}

type projectReportResponse struct {
	Summary   summaryResponse          `json:"summary"`
	Assignees []assigneeReportResponse `json:"assignees"`
	Tasks     []taskReportResponse     `json:"tasks"`
}

type companyProjectResponse struct {
	ID          string          `json:"id"`
	Name        string          `json:"name"`
	Status      string          `json:"status"`
	ManagerName string          `json:"managerName"`
	EndDate     *string         `json:"endDate"`
	Summary     summaryResponse `json:"summary"`
}

type companyReportResponse struct {
	Summary      summaryResponse          `json:"summary"`
	StatusCounts map[string]int           `json:"statusCounts"`
	Projects     []companyProjectResponse `json:"projects"`
}

type weekResponse struct {
	From          string `json:"from"`
	To            string `json:"to"`
	LoggedMinutes int    `json:"loggedMinutes"`
	TargetMinutes int    `json:"targetMinutes"`
}

func toProjectReportResponse(rp domain.ProjectReport) projectReportResponse {
	out := projectReportResponse{
		Summary:   toSummaryResponse(rp.Summary),
		Assignees: make([]assigneeReportResponse, 0, len(rp.Assignees)),
		Tasks:     make([]taskReportResponse, 0, len(rp.Tasks)),
	}
	for _, a := range rp.Assignees {
		out.Assignees = append(out.Assignees, assigneeReportResponse{UserID: uuidString(a.UserID), Name: a.Name, Summary: toSummaryResponse(a.Summary)})
	}
	for _, t := range rp.Tasks {
		out.Tasks = append(out.Tasks, taskReportResponse{
			ID: t.ID.String(), Title: t.Title, AssigneeID: uuidString(t.AssigneeID), AssigneeName: t.AssigneeName,
			StatusGroup: string(t.StatusGroup), StoryPoint: t.StoryPoint, EstimatedMinutes: t.EstimatedMinutes,
			ActualMinutes: t.ActualMinutes, DeviationMinutes: t.DeviationMinutes, Level: string(t.Level),
			DueDate: formatDate(t.DueDate), Deadline: string(t.Deadline), Overdue: t.Overdue, Rejected: t.Rejected,
		})
	}
	return out
}

func toCompanyReportResponse(cr domain.CompanyReport) companyReportResponse {
	out := companyReportResponse{
		Summary:      toSummaryResponse(cr.Summary),
		StatusCounts: make(map[string]int, len(cr.StatusCounts)),
		Projects:     make([]companyProjectResponse, 0, len(cr.Projects)),
	}
	for st, n := range cr.StatusCounts {
		out.StatusCounts[string(st)] = n
	}
	for _, p := range cr.Projects {
		out.Projects = append(out.Projects, companyProjectResponse{
			ID: p.Project.ID.String(), Name: p.Project.Name, Status: string(p.Project.Status),
			ManagerName: p.Project.ManagerName, EndDate: formatDate(p.Project.EndDate), Summary: toSummaryResponse(p.Summary),
		})
	}
	return out
}

// ---- handler ----

// project: Dashboard dự án — Manager phụ trách hoặc CEO (quyền kiểm trong report.Service).
func (h *reportHandler) project(w http.ResponseWriter, r *http.Request) {
	actor, _ := principalFrom(r.Context())
	pid, err := pathUUID(r, "projectID", errProjectIDInvalid)
	if err != nil {
		writeError(w, r, err)
		return
	}
	rp, err := h.svc.ProjectReport(r.Context(), actor, pid)
	if err != nil {
		writeError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, toProjectReportResponse(rp))
}

// company: Dashboard toàn công ty — chỉ CEO, chỉ đọc.
func (h *reportHandler) company(w http.ResponseWriter, r *http.Request) {
	actor, _ := principalFrom(r.Context())
	cr, err := h.svc.CompanyReport(r.Context(), actor)
	if err != nil {
		writeError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, toCompanyReportResponse(cr))
}

// myWeek: giờ đã ghi tuần này của chính người gọi (thanh bên).
func (h *reportHandler) myWeek(w http.ResponseWriter, r *http.Request) {
	actor, _ := principalFrom(r.Context())
	wk, err := h.svc.MyWeek(r.Context(), actor)
	if err != nil {
		writeError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, weekResponse{
		From: wk.From.Format(dateLayout), To: wk.To.Format(dateLayout),
		LoggedMinutes: wk.LoggedMinutes, TargetMinutes: wk.TargetMinutes,
	})
}
