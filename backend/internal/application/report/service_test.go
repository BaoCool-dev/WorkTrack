package report_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/report"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// Thứ Năm 26/11/2026, 10:00 giờ Việt Nam → tuần 23/11 – 29/11.
var now = time.Date(2026, 11, 26, 3, 0, 0, 0, time.UTC)

var (
	pid       = uuid.New()
	managerID = uuid.New()
	memberID  = uuid.New()
	otherMgr  = uuid.New()
	ceoID     = uuid.New()
	adminID   = uuid.New()
)

type fakeProjects struct{}

// Get mô phỏng canView của project: CEO xem mọi dự án; Manager phụ trách và thành viên xem được;
// Admin và người ngoài → ErrProjectNotFound.
func (fakeProjects) Get(_ context.Context, actor authz.Principal, id uuid.UUID) (domain.Project, error) {
	if id != pid {
		return domain.Project{}, domain.ErrProjectNotFound
	}
	switch {
	case actor.Role == domain.RoleCEO, actor.UserID == managerID, actor.UserID == memberID:
		return domain.Project{ID: pid, ManagerID: managerID}, nil
	}
	return domain.Project{}, domain.ErrProjectNotFound
}

type fakeStore struct {
	from, to time.Time
	userID   uuid.UUID
	fail     bool
	tasks    []domain.ReportTask // nil → một việc todo quá hạn mặc định
	shares   []domain.LogShare
}

func (f *fakeStore) ProjectLogShares(_ context.Context, _ uuid.UUID) ([]domain.LogShare, error) {
	return f.shares, nil
}

func (f *fakeStore) ProjectTasks(_ context.Context, _ uuid.UUID) ([]domain.ReportTask, error) {
	if f.fail {
		return nil, errors.New("db down")
	}
	if f.tasks != nil {
		return f.tasks, nil
	}
	due := time.Date(2026, 11, 20, 0, 0, 0, 0, time.UTC)
	return []domain.ReportTask{
		{ID: uuid.New(), ProjectID: pid, StatusGroup: domain.GroupTodo, DueDate: &due},
	}, nil
}

func (f *fakeStore) CompanyTasks(_ context.Context) ([]domain.ReportTask, error) {
	return []domain.ReportTask{{ID: uuid.New(), ProjectID: pid, StatusGroup: domain.GroupTodo}}, nil
}

func (f *fakeStore) Projects(_ context.Context) ([]domain.ReportProject, error) {
	return []domain.ReportProject{{ID: pid, Name: "Alpha", Status: domain.ProjectInProgress}}, nil
}

func (f *fakeStore) UserMinutes(_ context.Context, userID uuid.UUID, from, to time.Time) (int, error) {
	f.userID, f.from, f.to = userID, from, to
	return 150, nil
}

func pr(id uuid.UUID, r domain.Role) authz.Principal { return authz.Principal{UserID: id, Role: r} }

func newSvc(st *fakeStore) *report.Service {
	return report.NewService(st, fakeProjects{}, fakeSprints{}, func() time.Time { return now })
}

func TestProjectReportAuthz(t *testing.T) {
	cases := []struct {
		name  string
		actor authz.Principal
		want  error
	}{
		{"manager phụ trách", pr(managerID, domain.RoleManager), nil},
		{"CEO", pr(ceoID, domain.RoleCEO), nil},
		{"member của dự án → 403", pr(memberID, domain.RoleMember), domain.ErrForbidden},
		{"manager khác → 404", pr(otherMgr, domain.RoleManager), domain.ErrProjectNotFound},
		{"admin → 404", pr(adminID, domain.RoleAdmin), domain.ErrProjectNotFound},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			got, err := newSvc(&fakeStore{}).ProjectReport(context.Background(), c.actor, pid, report.Period{})
			if !errors.Is(err, c.want) {
				t.Fatalf("err = %v, want %v", err, c.want)
			}
			if c.want == nil && (got.Summary.Overdue != 1 || len(got.Tasks) != 1) {
				t.Fatalf("report = %+v, want 1 việc quá hạn", got.Summary)
			}
		})
	}
}

func TestProjectReportStoreError(t *testing.T) {
	_, err := newSvc(&fakeStore{fail: true}).ProjectReport(context.Background(), pr(managerID, domain.RoleManager), pid, report.Period{})
	if err == nil {
		t.Fatal("muốn lỗi khi store lỗi")
	}
}

// GV5 + GV7: có from/to thì chỉ còn việc Done trong khoảng; SP được ghi nhận chia theo phút ghi.
func TestProjectReportPeriodAndCredit(t *testing.T) {
	sp := 4
	in := time.Date(2026, 11, 20, 9, 0, 0, 0, time.UTC)
	out := time.Date(2026, 10, 1, 9, 0, 0, 0, time.UTC)
	t1, t2 := uuid.New(), uuid.New()
	st := &fakeStore{
		tasks: []domain.ReportTask{
			{ID: t1, ProjectID: pid, StatusGroup: domain.GroupDone, StoryPoint: &sp, AssigneeID: &memberID, AssigneeName: "M", DoneAt: &in},
			{ID: t2, ProjectID: pid, StatusGroup: domain.GroupDone, StoryPoint: &sp, AssigneeID: &memberID, AssigneeName: "M", DoneAt: &out},
			{ID: uuid.New(), ProjectID: pid, StatusGroup: domain.GroupInProgress},
		},
		shares: []domain.LogShare{
			{TaskID: t1, UserID: memberID, UserName: "M", Minutes: 90},
			{TaskID: t1, UserID: managerID, UserName: "Q", Minutes: 30},
		},
	}
	from := time.Date(2026, 11, 1, 0, 0, 0, 0, time.UTC)
	to := time.Date(2026, 11, 30, 0, 0, 0, 0, time.UTC)
	got, err := newSvc(st).ProjectReport(context.Background(), pr(managerID, domain.RoleManager), pid, report.Period{From: &from, To: &to})
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Tasks) != 1 || got.Tasks[0].ID != t1 {
		t.Fatalf("tasks = %+v, muốn chỉ việc Done trong tháng 11", got.Tasks)
	}
	credit := map[string]float64{}
	for _, a := range got.Assignees {
		credit[a.Name] = a.CreditedStoryPoints
	}
	if credit["M"] != 3.0 || credit["Q"] != 1.0 {
		t.Errorf("credit = %v, muốn M 3.0 · Q 1.0 (4 SP × 90/120 và 30/120)", credit)
	}
}

func TestCompanyReportOnlyCEO(t *testing.T) {
	for _, r := range []domain.Role{domain.RoleAdmin, domain.RoleManager, domain.RoleMember} {
		if _, err := newSvc(&fakeStore{}).CompanyReport(context.Background(), pr(uuid.New(), r), report.Period{}); !errors.Is(err, domain.ErrForbidden) {
			t.Fatalf("%s: err = %v, want ErrForbidden", r, err)
		}
	}
	got, err := newSvc(&fakeStore{}).CompanyReport(context.Background(), pr(ceoID, domain.RoleCEO), report.Period{})
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Projects) != 1 || got.StatusCounts[domain.ProjectInProgress] != 1 || got.Summary.Counts.Todo != 1 {
		t.Fatalf("company = %+v", got)
	}
}

func TestMyWeek(t *testing.T) {
	st := &fakeStore{}
	w, err := newSvc(st).MyWeek(context.Background(), pr(memberID, domain.RoleMember))
	if err != nil {
		t.Fatal(err)
	}
	wantFrom := time.Date(2026, 11, 23, 0, 0, 0, 0, time.UTC)
	if !w.From.Equal(wantFrom) || !w.To.Equal(wantFrom.AddDate(0, 0, 6)) {
		t.Fatalf("tuần = %v – %v", w.From, w.To)
	}
	if st.userID != memberID || !st.from.Equal(wantFrom) {
		t.Fatalf("store gọi với %v %v", st.userID, st.from)
	}
	if w.LoggedMinutes != 150 || w.TargetMinutes != 2400 {
		t.Fatalf("week = %+v", w)
	}
}

// ---- CF-13: lọc báo cáo theo chu kỳ ----

var (
	sprintClosedID = uuid.New()
	sprintActiveID = uuid.New()
)

// fakeSprints: chu kỳ đã đóng 01/11–15/11, chu kỳ đang chạy 16/11–30/11 (now = 26/11).
type fakeSprints struct{}

func (fakeSprints) Get(_ context.Context, projectID, id uuid.UUID) (domain.Sprint, error) {
	d := func(day int) time.Time { return time.Date(2026, 11, day, 0, 0, 0, 0, time.UTC) }
	if projectID != pid {
		return domain.Sprint{}, domain.ErrSprintNotFound
	}
	switch id {
	case sprintClosedID:
		return domain.Sprint{ID: id, ProjectID: pid, StartDate: d(1), EndDate: d(15), Status: domain.SprintClosed}, nil
	case sprintActiveID:
		return domain.Sprint{ID: id, ProjectID: pid, StartDate: d(16), EndDate: d(30), Status: domain.SprintActive}, nil
	}
	return domain.Sprint{}, domain.ErrSprintNotFound
}

func TestProjectReport_SprintPeriod_CF13(t *testing.T) {
	sp := func(n int) *int { return &n }
	at := func(day, hourVN int) *time.Time {
		x := time.Date(2026, 11, day, hourVN-7, 0, 0, 0, time.UTC)
		return &x
	}
	// Bộ dữ liệu tính tay: 4 việc gốc Done + 1 việc đang làm.
	//   A 5 SP Done 10/11 · B 3 SP Done 15/11 23:00 VN (biên cuối chu kỳ đóng)
	//   C 8 SP Done 16/11 08:00 VN (biên đầu chu kỳ chạy) · D 2 SP Done 27/11 (sau "hôm nay" 26/11)
	//   E 1 SP in_progress.
	tasks := []domain.ReportTask{
		{ID: uuid.New(), ProjectID: pid, StatusGroup: domain.GroupDone, StoryPoint: sp(5), DoneAt: at(10, 9)},
		{ID: uuid.New(), ProjectID: pid, StatusGroup: domain.GroupDone, StoryPoint: sp(3), DoneAt: at(15, 23)},
		{ID: uuid.New(), ProjectID: pid, StatusGroup: domain.GroupDone, StoryPoint: sp(8), DoneAt: at(16, 8)},
		{ID: uuid.New(), ProjectID: pid, StatusGroup: domain.GroupDone, StoryPoint: sp(2), DoneAt: at(27, 9)},
		{ID: uuid.New(), ProjectID: pid, StatusGroup: domain.GroupInProgress, StoryPoint: sp(1)},
	}
	mgr := pr(managerID, domain.RoleManager)
	cases := []struct {
		name     string
		period   report.Period
		done, sp int
		err      error
	}{
		{"không sprint_id: hành vi cũ, mọi việc gốc", report.Period{}, 4, 18, nil},
		{"chu kỳ đã đóng: A + B (biên 15/11 giờ VN)", report.Period{SprintID: &sprintClosedID}, 2, 8, nil},
		{"chu kỳ đang chạy: chỉ đến hôm nay → C", report.Period{SprintID: &sprintActiveID}, 1, 8, nil},
		{"chu kỳ không thuộc dự án → 404", report.Period{SprintID: ptrUUID(uuid.New())}, 0, 0, domain.ErrSprintNotFound},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			rp, err := newSvc(&fakeStore{tasks: tasks}).ProjectReport(context.Background(), mgr, pid, c.period)
			if !errors.Is(err, c.err) {
				t.Fatalf("err = %v, want %v", err, c.err)
			}
			if err != nil {
				return
			}
			if rp.Summary.Counts.Done != c.done || rp.Summary.StoryPoints.Done != c.sp {
				t.Fatalf("done=%d sp=%d, want done=%d sp=%d", rp.Summary.Counts.Done, rp.Summary.StoryPoints.Done, c.done, c.sp)
			}
		})
	}
	t.Run("Member hỏi theo chu kỳ vẫn 403, không đọc chu kỳ", func(t *testing.T) {
		_, err := newSvc(&fakeStore{tasks: tasks}).ProjectReport(context.Background(),
			pr(memberID, domain.RoleMember), pid, report.Period{SprintID: &sprintClosedID})
		if !errors.Is(err, domain.ErrForbidden) {
			t.Fatalf("err = %v", err)
		}
	})
}

func ptrUUID(id uuid.UUID) *uuid.UUID { return &id }
