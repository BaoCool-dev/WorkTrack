//go:build integration

package postgres

import (
	"errors"
	"testing"
	"time"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/kanban"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/report"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/subtask"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/timelog"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/infrastructure/realtime"
)

// CF-10, CF-11 trên Postgres thật: chỉ công việc gốc, giờ con cộng lên cha, done_at sau Duyệt,
// giờ tuần của người dùng, và luật quyền của report.Service.
func TestReport_RepoAndService_CF10_CF11(t *testing.T) {
	e := newKanbanEnv(t)
	ctx := t.Context()
	repo := NewReportRepo(e.db)
	logs := timelog.NewService(NewTimeLogRepo(e.db), NewTimeLogTx(e.db), e.projects, realtime.NewHub(), time.Now)
	subtasks := subtask.NewService(NewSubtaskRepo(e.db), NewSubtaskTx(e.db), e.projects)
	reviews := kanban.NewReviewService(NewReviewRepo(e.db), NewReviewTx(e.db), e.projects, realtime.NewHub())

	parent := e.newTask(t, "Việc cha")
	open := e.newTask(t, "Việc mở")
	child, err := subtasks.Create(ctx, e.mem, parent.ID, subtask.Input{Title: "Việc con"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := logs.Create(ctx, e.mem, parent.ID, timelog.Input{Minutes: 90, Note: "Cha"}); err != nil {
		t.Fatal(err)
	}
	if _, err := logs.Create(ctx, e.mem, child.ID, timelog.Input{Minutes: 30, Note: "Con"}); err != nil {
		t.Fatal(err)
	}
	if _, err := e.move(t, e.mem, parent.ID, "In Progress", 0); err != nil {
		t.Fatal(err)
	}
	cur, err := e.move(t, e.mem, parent.ID, "Chờ nghiệm thu", 0)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := reviews.Approve(ctx, e.mgr, parent.ID, kanban.ReviewInput{Version: cur.Version}); err != nil {
		t.Fatal(err)
	}

	// ProjectTasks: 2 công việc gốc (việc con không xuất hiện), giờ cha = 90 + 30.
	got, err := repo.ProjectTasks(ctx, e.p.ID)
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 2 {
		t.Fatalf("ProjectTasks = %d dòng, want 2 (chỉ công việc gốc): %+v", len(got), got)
	}
	byID := map[string]domain.ReportTask{}
	for _, r := range got {
		byID[r.ID.String()] = r
	}
	p := byID[parent.ID.String()]
	if p.ActualMinutes != 120 || p.StatusGroup != domain.GroupDone || p.DoneAt == nil || !p.Reviewed || p.Rejected {
		t.Fatalf("việc cha: %+v", p)
	}
	if p.AssigneeID == nil || *p.AssigneeID != e.mem.UserID || p.AssigneeName == "" {
		t.Fatalf("người nhận việc cha: %+v", p)
	}
	if o := byID[open.ID.String()]; o.StatusGroup != domain.GroupTodo || o.DoneAt != nil || o.ActualMinutes != 0 {
		t.Fatalf("việc mở: %+v", o)
	}

	all, err := repo.CompanyTasks(ctx)
	if err != nil || len(all) != 2 {
		t.Fatalf("CompanyTasks = %d %v, want 2", len(all), err)
	}
	projects, err := repo.Projects(ctx)
	if err != nil || len(projects) != 1 || projects[0].ID != e.p.ID || projects[0].ManagerName == "" {
		t.Fatalf("Projects = %+v %v", projects, err)
	}

	// UserMinutes: giờ ghi hôm nay rơi vào tuần hiện tại; tuần trước = 0.
	from, to := domain.WeekRange(time.Now())
	if n, err := repo.UserMinutes(ctx, e.mem.UserID, from, to); err != nil || n != 120 {
		t.Fatalf("UserMinutes tuần này = %d %v, want 120", n, err)
	}
	if n, err := repo.UserMinutes(ctx, e.mem.UserID, from.AddDate(0, 0, -7), to.AddDate(0, 0, -7)); err != nil || n != 0 {
		t.Fatalf("UserMinutes tuần trước = %d %v, want 0", n, err)
	}

	// Service: Manager phụ trách xem được; Member trong dự án bị 403; Admin không xem được dự án → 404.
	svc := report.NewService(repo, e.projects, time.Now)
	rp, err := svc.ProjectReport(ctx, e.mgr, e.p.ID)
	if err != nil {
		t.Fatal(err)
	}
	if rp.Summary.Counts.Total != 2 || rp.Summary.Counts.Done != 1 || rp.Summary.Hours.ActualMinutes != 120 {
		t.Fatalf("tổng dự án: %+v", rp.Summary)
	}
	if _, err := svc.ProjectReport(ctx, e.mem, e.p.ID); !errors.Is(err, domain.ErrForbidden) {
		t.Fatalf("Member xem báo cáo = %v, want ErrForbidden", err)
	}
	admin := authz.Principal{UserID: newIntegrationUser(t, NewUserRepo(e.db), "adm@worktrack.local", domain.RoleAdmin), Role: domain.RoleAdmin}
	if _, err := svc.ProjectReport(ctx, admin, e.p.ID); !errors.Is(err, domain.ErrProjectNotFound) {
		t.Fatalf("Admin xem báo cáo = %v, want ErrProjectNotFound", err)
	}
	if _, err := svc.CompanyReport(ctx, e.mgr); !errors.Is(err, domain.ErrForbidden) {
		t.Fatalf("Manager xem Dashboard công ty = %v, want ErrForbidden", err)
	}
	wk, err := svc.MyWeek(ctx, e.mem)
	if err != nil || wk.LoggedMinutes != 120 || wk.TargetMinutes != domain.WeeklyTargetMinutes {
		t.Fatalf("MyWeek = %+v %v", wk, err)
	}
}
