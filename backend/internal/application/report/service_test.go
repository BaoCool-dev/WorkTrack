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
}

func (f *fakeStore) ProjectTasks(_ context.Context, _ uuid.UUID) ([]domain.ReportTask, error) {
	if f.fail {
		return nil, errors.New("db down")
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
	return report.NewService(st, fakeProjects{}, func() time.Time { return now })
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
			got, err := newSvc(&fakeStore{}).ProjectReport(context.Background(), c.actor, pid)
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
	_, err := newSvc(&fakeStore{fail: true}).ProjectReport(context.Background(), pr(managerID, domain.RoleManager), pid)
	if err == nil {
		t.Fatal("muốn lỗi khi store lỗi")
	}
}

func TestCompanyReportOnlyCEO(t *testing.T) {
	for _, r := range []domain.Role{domain.RoleAdmin, domain.RoleManager, domain.RoleMember} {
		if _, err := newSvc(&fakeStore{}).CompanyReport(context.Background(), pr(uuid.New(), r)); !errors.Is(err, domain.ErrForbidden) {
			t.Fatalf("%s: err = %v, want ErrForbidden", r, err)
		}
	}
	got, err := newSvc(&fakeStore{}).CompanyReport(context.Background(), pr(ceoID, domain.RoleCEO))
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
