package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/report"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// fakeReports ghi lại lời gọi; quyền thật được kiểm ở report.Service (test riêng ở application/report).
type fakeReports struct {
	err    error
	calls  int
	method string
	gotPID uuid.UUID
	actor  authz.Principal
	period report.Period
}

func pct(v float64) *float64 { return &v }

func sampleSummary() domain.ReportSummary {
	return domain.ReportSummary{
		Counts:             domain.GroupCounts{Todo: 1, InProgress: 2, Done: 3, Total: 6},
		StoryPoints:        domain.StoryPoints{Done: 8, Total: 13},
		Compliance:         domain.Compliance{OnTime: 2, Late: 1, NoDue: 0, Percent: pct(66.7)},
		OriginalCompliance: domain.Compliance{OnTime: 1, Late: 2, NoDue: 0, Percent: pct(33.3)},
		Extensions:         2,
		Hours:              domain.HoursSummary{EstimatedMinutes: 600, ActualMinutes: 660, DeviationMinutes: 60, Level: domain.HoursWarn},
		Rework:             domain.Rework{Rejected: 1, Reviewed: 3, Percent: pct(33.3)},
		Overdue:            1,
	}
}

func (f *fakeReports) ProjectReport(_ context.Context, a authz.Principal, pid uuid.UUID, p report.Period) (domain.ProjectReport, error) {
	f.calls++
	f.method, f.gotPID, f.actor, f.period = "project", pid, a, p
	uid := uuid.New()
	due := time.Date(2026, 11, 20, 0, 0, 0, 0, time.UTC)
	sp := 5
	return domain.ProjectReport{
		Summary:   sampleSummary(),
		Assignees: []domain.AssigneeReport{{UserID: &uid, Name: "Nguyễn An", Summary: sampleSummary(), CreditedStoryPoints: 3.3}, {Name: "Chưa giao", Summary: sampleSummary()}},
		Tasks: []domain.TaskReport{{
			ReportTask: domain.ReportTask{ID: uuid.New(), ProjectID: pid, Title: "Đăng nhập", AssigneeID: &uid, AssigneeName: "Nguyễn An",
				StatusGroup: domain.GroupDone, StoryPoint: &sp, ActualMinutes: 300, DueDate: &due, Rejected: true},
			Deadline: domain.DeadlineLate, DeviationMinutes: 0, Level: domain.HoursOK,
		}},
	}, f.err
}

func (f *fakeReports) CompanyReport(_ context.Context, a authz.Principal, p report.Period) (domain.CompanyReport, error) {
	f.calls++
	f.method, f.actor, f.period = "company", a, p
	return domain.CompanyReport{
		Summary:      sampleSummary(),
		StatusCounts: map[domain.ProjectStatus]int{domain.ProjectInProgress: 2},
		Projects:     []domain.ProjectSummary{{Project: domain.ReportProject{ID: uuid.New(), Name: "Dự án A", Status: domain.ProjectInProgress, ManagerName: "Trần B"}, Summary: sampleSummary()}},
	}, f.err
}

func (f *fakeReports) MyWeek(_ context.Context, a authz.Principal) (report.Week, error) {
	f.calls++
	f.method, f.actor = "week", a
	return report.Week{
		From: time.Date(2026, 11, 23, 0, 0, 0, 0, time.UTC), To: time.Date(2026, 11, 29, 0, 0, 0, 0, time.UTC),
		LoggedMinutes: 900, TargetMinutes: domain.WeeklyTargetMinutes,
	}, f.err
}

func newReportAPI(t *testing.T, f *fakeReports) testAPI {
	t.Helper()
	return newTestAPI(t, func(d *Deps) { d.Reports = f })
}

func TestReportAPI_Project_OK_CF10(t *testing.T) {
	f := &fakeReports{}
	pid := uuid.New()
	rec := newReportAPI(t, f).do(t, http.MethodGet, "/api/v1/projects/"+pid.String()+"/reports", "", withToken("valid-manager"))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, body %s", rec.Code, rec.Body)
	}
	if f.method != "project" || f.gotPID != pid {
		t.Fatalf("gọi sai: %s %s", f.method, f.gotPID)
	}
	var body projectReportResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.Summary.Compliance.Percent == nil || *body.Summary.Compliance.Percent != 66.7 {
		t.Errorf("compliance = %+v", body.Summary.Compliance)
	}
	if body.Summary.Hours.Level != "warn" || len(body.Assignees) != 2 || body.Assignees[1].UserID != nil {
		t.Errorf("body = %+v", body)
	}
	if len(body.Tasks) != 1 || body.Tasks[0].Deadline != "late" || !body.Tasks[0].Rejected || body.Tasks[0].DueDate == nil || *body.Tasks[0].DueDate != "2026-11-20" {
		t.Errorf("tasks = %+v", body.Tasks)
	}
	// GV7, GV8: trường mới có trong JSON, trường cũ giữ nguyên.
	oc := body.Summary.OriginalCompliance
	if oc.Percent == nil || *oc.Percent != 33.3 || body.Summary.Extensions != 2 || body.Assignees[0].CreditedStoryPoints != 3.3 {
		t.Errorf("trường mới sai: originalCompliance %+v, extensions %d, credited %v", oc, body.Summary.Extensions, body.Assignees[0].CreditedStoryPoints)
	}
	if f.period.From != nil || f.period.To != nil {
		t.Errorf("không gửi from/to thì không lọc, nhận %+v", f.period)
	}
}

// GV5: from/to truyền xuống service đúng ngày; một đầu cũng được.
func TestReportAPI_Period_GV5(t *testing.T) {
	pid := uuid.NewString()
	cases := []struct {
		name, path, token, from, to string
	}{
		{"dự án hai đầu", "/api/v1/projects/" + pid + "/reports?from=2026-11-01&to=2026-11-30", "valid-manager", "2026-11-01", "2026-11-30"},
		{"công ty chỉ from", "/api/v1/reports/company?from=2026-11-01", "valid-ceo", "2026-11-01", ""},
		{"cùng một ngày", "/api/v1/reports/company?from=2026-11-05&to=2026-11-05", "valid-ceo", "2026-11-05", "2026-11-05"},
	}
	str := func(t *time.Time) string {
		if t == nil {
			return ""
		}
		return t.Format("2006-01-02")
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			f := &fakeReports{}
			rec := newReportAPI(t, f).do(t, http.MethodGet, c.path, "", withToken(c.token))
			if rec.Code != http.StatusOK {
				t.Fatalf("status = %d, body %s", rec.Code, rec.Body)
			}
			if str(f.period.From) != c.from || str(f.period.To) != c.to {
				t.Errorf("period = %s..%s, muốn %s..%s", str(f.period.From), str(f.period.To), c.from, c.to)
			}
		})
	}
}

func TestReportAPI_Errors_CF10_CF11(t *testing.T) {
	pid := uuid.NewString()
	cases := []struct {
		name, path, token string
		err               error
		want              int
		code              string
	}{
		{"chưa đăng nhập dự án", "/api/v1/projects/" + pid + "/reports", "", nil, 401, ""},
		{"chưa đăng nhập công ty", "/api/v1/reports/company", "", nil, 401, ""},
		{"chưa đăng nhập tuần", "/api/v1/me/week-hours", "", nil, 401, ""},
		{"member xem dự án", "/api/v1/projects/" + pid + "/reports", "valid-member", domain.ErrForbidden, 403, "FORBIDDEN"},
		{"admin xem dự án", "/api/v1/projects/" + pid + "/reports", "valid-admin", domain.ErrProjectNotFound, 404, "PROJECT_NOT_FOUND"},
		{"manager xem công ty", "/api/v1/reports/company", "valid-manager", domain.ErrForbidden, 403, "FORBIDDEN"},
		{"projectID sai", "/api/v1/projects/abc/reports", "valid-manager", nil, 400, ""},
		{"from sai định dạng", "/api/v1/projects/" + pid + "/reports?from=01/11/2026", "valid-manager", nil, 400, "DATE_INVALID"},
		{"to không tồn tại", "/api/v1/reports/company?to=2026-02-30", "valid-ceo", nil, 400, "DATE_INVALID"},
		{"from sau to", "/api/v1/reports/company?from=2026-12-01&to=2026-11-01", "valid-ceo", nil, 400, "PERIOD_INVALID"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			f := &fakeReports{err: c.err}
			var opts []reqOpt
			if c.token != "" {
				opts = append(opts, withToken(c.token))
			}
			rec := newReportAPI(t, f).do(t, http.MethodGet, c.path, "", opts...)
			if rec.Code != c.want {
				t.Fatalf("status = %d, muốn %d; body %s", rec.Code, c.want, rec.Body)
			}
			if c.code != "" && errCode(t, rec) != c.code {
				t.Errorf("code = %s, muốn %s", errCode(t, rec), c.code)
			}
			if (c.want == 401 || c.want == 400) && f.calls != 0 {
				t.Errorf("không được gọi service khi %d", c.want)
			}
		})
	}
}

func TestReportAPI_CompanyAndWeek_OK_CF11(t *testing.T) {
	f := &fakeReports{}
	a := newReportAPI(t, f)
	rec := a.do(t, http.MethodGet, "/api/v1/reports/company", "", withToken("valid-ceo"))
	if rec.Code != http.StatusOK {
		t.Fatalf("company status = %d, body %s", rec.Code, rec.Body)
	}
	var cr companyReportResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &cr); err != nil {
		t.Fatal(err)
	}
	if cr.StatusCounts["in_progress"] != 2 || len(cr.Projects) != 1 || cr.Projects[0].Status != "in_progress" || cr.Projects[0].EndDate != nil {
		t.Errorf("company = %+v", cr)
	}

	rec = a.do(t, http.MethodGet, "/api/v1/me/week-hours", "", withToken("valid-member"))
	if rec.Code != http.StatusOK {
		t.Fatalf("week status = %d", rec.Code)
	}
	var wk weekResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &wk); err != nil {
		t.Fatal(err)
	}
	if wk.From != "2026-11-23" || wk.To != "2026-11-29" || wk.LoggedMinutes != 900 || wk.TargetMinutes != 2400 {
		t.Errorf("week = %+v", wk)
	}
}

// Dashboard CEO chỉ xem (CLAUDE.md §5.2): mọi phương thức ghi lên đường dẫn báo cáo đều bị từ chối.
func TestReportAPI_NoWriteEndpoints_CF11(t *testing.T) {
	pid := uuid.NewString()
	for _, path := range []string{"/api/v1/reports/company", "/api/v1/projects/" + pid + "/reports", "/api/v1/me/week-hours"} {
		for _, m := range []string{http.MethodPost, http.MethodPut, http.MethodPatch, http.MethodDelete} {
			f := &fakeReports{}
			rec := newReportAPI(t, f).do(t, m, path, `{}`, withToken("valid-ceo"))
			if rec.Code != http.StatusMethodNotAllowed && rec.Code != http.StatusNotFound {
				t.Errorf("%s %s = %d, muốn 405/404", m, path, rec.Code)
			}
			if f.calls != 0 {
				t.Errorf("%s %s gọi service", m, path)
			}
		}
	}
}
