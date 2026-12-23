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
	ProjectReport(ctx context.Context, actor authz.Principal, projectID uuid.UUID, period report.Period) (domain.ProjectReport, error)
	CompanyReport(ctx context.Context, actor authz.Principal, period report.Period) (domain.CompanyReport, error)
	MyWeek(ctx context.Context, actor authz.Principal) (report.Week, error)
}

type reportHandler struct{ svc ReportService }

var (
	errPeriodInvalid     = errBadRequest("PERIOD_INVALID", "Ngày bắt đầu (from) phải trước hoặc bằng ngày kết thúc (to)")
	errSprintPeriodClash = errBadRequest("SPRINT_PERIOD_CONFLICT", "Chỉ chọn một cách lọc: theo chu kỳ hoặc theo khoảng ngày, không dùng cả hai")
)

// parsePeriod đọc ?from=YYYY-MM-DD&to=YYYY-MM-DD (GV5). Thiếu cả hai → không lọc (hành vi cũ);
// được phép chỉ gửi một đầu.
func parsePeriod(r *http.Request) (report.Period, error) {
	q := r.URL.Query()
	fromS, toS := q.Get("from"), q.Get("to")
	from, err := parseDate(&fromS)
	if err != nil {
		return report.Period{}, err
	}
	to, err := parseDate(&toS)
	if err != nil {
		return report.Period{}, err
	}
	if from != nil && to != nil && from.After(*to) {
		return report.Period{}, errPeriodInvalid
	}
	return report.Period{From: from, To: to}, nil
}

// parseProjectPeriod: như parsePeriod, thêm ?sprint_id= (CF-13) chỉ cho báo cáo dự án.
// sprint_id cùng from/to → 400: hai cách lọc chồng nhau dễ làm người xem hiểu sai con số.
func parseProjectPeriod(r *http.Request) (report.Period, error) {
	p, err := parsePeriod(r)
	if err != nil {
		return report.Period{}, err
	}
	raw := r.URL.Query().Get("sprint_id")
	if raw == "" {
		return p, nil
	}
	id, err := uuid.Parse(raw)
	if err != nil {
		return report.Period{}, errSprintIDInvalid
	}
	if p.From != nil || p.To != nil {
		return report.Period{}, errSprintPeriodClash
	}
	p.SprintID = &id
	return p, nil
}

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
	// GV8: tỷ lệ đúng hạn theo hạn gốc (trước mọi lần gia hạn) và tổng số lần gia hạn.
	OriginalCompliance complianceResponse `json:"originalCompliance"`
	Extensions         int                `json:"extensions"`
	Hours              hoursResponse      `json:"hours"`
	Rework             reworkResponse     `json:"rework"`
	Overdue            int                `json:"overdue"`
}

func toComplianceResponse(c domain.Compliance) complianceResponse {
	return complianceResponse{OnTime: c.OnTime, Late: c.Late, NoDue: c.NoDue, Percent: c.Percent}
}

func toSummaryResponse(s domain.ReportSummary) summaryResponse {
	return summaryResponse{
		Counts:             countsResponse{Todo: s.Counts.Todo, InProgress: s.Counts.InProgress, Done: s.Counts.Done, Total: s.Counts.Total},
		StoryPoints:        storyPointsResponse{Done: s.StoryPoints.Done, Total: s.StoryPoints.Total},
		Compliance:         toComplianceResponse(s.Compliance),
		OriginalCompliance: toComplianceResponse(s.OriginalCompliance),
		Extensions:         s.Extensions,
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
	// GV7: SP của việc gốc đã Done chia theo tỷ lệ phút người này ghi (1 chữ số thập phân).
	CreditedStoryPoints float64 `json:"creditedStoryPoints"`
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
		out.Assignees = append(out.Assignees, assigneeReportResponse{
			UserID: uuidString(a.UserID), Name: a.Name, Summary: toSummaryResponse(a.Summary),
			CreditedStoryPoints: a.CreditedStoryPoints,
		})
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
	period, err := parseProjectPeriod(r)
	if err != nil {
		writeError(w, r, err)
		return
	}
	rp, err := h.svc.ProjectReport(r.Context(), actor, pid, period)
	if err != nil {
		writeError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, toProjectReportResponse(rp))
}

// company: Dashboard toàn công ty — chỉ CEO, chỉ đọc.
func (h *reportHandler) company(w http.ResponseWriter, r *http.Request) {
	actor, _ := principalFrom(r.Context())
	period, err := parsePeriod(r)
	if err != nil {
		writeError(w, r, err)
		return
	}
	cr, err := h.svc.CompanyReport(r.Context(), actor, period)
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
