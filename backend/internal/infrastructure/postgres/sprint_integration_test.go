//go:build integration

package postgres

import (
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/project"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/report"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/sprint"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/subtask"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/task"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

func newSprintService(e *kanbanEnv, now func() time.Time) *sprint.Service {
	return sprint.NewService(NewSprintRepo(e.db), NewSprintTx(e.db), e.projects, now)
}

func sprintInput(name string, start, end time.Time) sprint.CreateInput {
	return sprint.CreateInput{Name: name, StartDate: start, EndDate: end}
}

// R07 trên Postgres thật: chỉ mục ux_sprint_one_active chặn chu kỳ active thứ hai,
// kể cả khi bỏ qua bước kiểm ở service (mô phỏng hai lần bấm cùng lúc).
func TestSprint_OneActivePerProject_Integration_CF13(t *testing.T) {
	e := newKanbanEnv(t)
	ctx := t.Context()
	svc := newSprintService(e, time.Now)
	d := func(m time.Month, day int) time.Time { return time.Date(2026, m, day, 0, 0, 0, 0, time.UTC) }

	s1, err := svc.Create(ctx, e.mgr, e.p.ID, sprintInput("Chu kỳ 1", d(12, 1), d(12, 14)))
	if err != nil {
		t.Fatal(err)
	}
	s2, err := svc.Create(ctx, e.mgr, e.p.ID, sprintInput("Chu kỳ 2", d(12, 15), d(12, 28)))
	if err != nil {
		t.Fatal(err)
	}
	if s1.Status != domain.SprintPlanned || !s1.StartDate.Equal(d(12, 1)) || s1.CreatedAt.IsZero() {
		t.Fatalf("chu kỳ vừa tạo: %+v", s1)
	}
	if _, err := svc.Activate(ctx, e.mgr, e.p.ID, s1.ID); err != nil {
		t.Fatal(err)
	}
	// 1) Service chặn.
	if _, err := svc.Activate(ctx, e.mgr, e.p.ID, s2.ID); !errors.Is(err, domain.ErrSprintAlreadyActive) {
		t.Fatalf("kích hoạt chu kỳ thứ hai = %v, want ErrSprintAlreadyActive", err)
	}
	// 2) Bỏ qua service, ghi thẳng qua repo: chỉ mục duy nhất từng phần chặn, repo đổi sang lỗi nghiệp vụ.
	now := time.Now()
	raced := s2
	raced.Status, raced.ActivatedAt = domain.SprintActive, &now
	if _, err := NewSprintRepo(e.db).SaveStatus(ctx, raced); !errors.Is(err, domain.ErrSprintAlreadyActive) {
		t.Fatalf("repo SaveStatus khi đã có active = %v, want ErrSprintAlreadyActive", err)
	}
	// 3) SQL thô cũng bị chặn (23505).
	if _, err := e.db.Exec(ctx, `UPDATE sprint SET status = 'active' WHERE id = $1`, s2.ID); !isUniqueViolation(err) {
		t.Fatalf("SQL thô = %v, want unique violation", err)
	}
	// CHECK ngày và trạng thái ở CSDL.
	if _, err := e.db.Exec(ctx, `INSERT INTO sprint (project_id, name, start_date, end_date) VALUES ($1, 'x', '2026-12-10', '2026-12-09')`, e.p.ID); checkViolation(err) != "ck_sprint_dates" {
		t.Fatalf("end < start = %v, want ck_sprint_dates", err)
	}
	if _, err := e.db.Exec(ctx, `INSERT INTO sprint (project_id, name, start_date, end_date, status) VALUES ($1, 'x', '2026-12-10', '2026-12-10', 'done')`, e.p.ID); checkViolation(err) != "ck_sprint_status" {
		t.Fatalf("status lạ = %v, want ck_sprint_status", err)
	}

	// Dự án khác vẫn có chu kỳ active riêng.
	other, err := e.projects.Create(ctx, e.mgr, project.Input{Name: "Dự án khác"})
	if err != nil {
		t.Fatal(err)
	}
	o1, err := svc.Create(ctx, e.mgr, other.ID, sprintInput("Chu kỳ A", d(12, 1), d(12, 14)))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := svc.Activate(ctx, e.mgr, other.ID, o1.ID); err != nil {
		t.Fatalf("dự án khác kích hoạt = %v", err)
	}
	// sprintID của dự án khác coi như không có.
	if _, err := svc.Close(ctx, e.mgr, e.p.ID, o1.ID); !errors.Is(err, domain.ErrSprintNotFound) {
		t.Fatalf("đóng chu kỳ của dự án khác = %v, want ErrSprintNotFound", err)
	}

	// Kết thúc chu kỳ 1 → kích hoạt được chu kỳ 2.
	closed, err := svc.Close(ctx, e.mgr, e.p.ID, s1.ID)
	if err != nil || closed.Status != domain.SprintClosed || closed.ClosedAt == nil || closed.ActivatedAt == nil {
		t.Fatalf("Close = %+v %v", closed, err)
	}
	if _, err := svc.Activate(ctx, e.mgr, e.p.ID, s2.ID); err != nil {
		t.Fatalf("kích hoạt sau khi kết thúc chu kỳ cũ = %v", err)
	}

	// Member xem được, không tạo được; danh sách mới nhất trước.
	xs, err := svc.List(ctx, e.mem, e.p.ID)
	if err != nil || len(xs) != 2 || xs[0].ID != s2.ID {
		t.Fatalf("List = %+v %v", xs, err)
	}
	if _, err := svc.Create(ctx, e.mem, e.p.ID, sprintInput("x", d(12, 1), d(12, 2))); !errors.Is(err, domain.ErrForbidden) {
		t.Fatalf("Member tạo = %v, want ErrForbidden", err)
	}

	// Nhật ký dự án ghi đủ: 2 tạo + kích hoạt + kết thúc + kích hoạt = 5 dòng (CHECK entity_type nhận 'sprint').
	var n int
	if err := e.db.QueryRow(ctx, `SELECT count(*) FROM activity_log WHERE entity_type = 'sprint' AND project_id = $1`, e.p.ID).Scan(&n); err != nil || n != 5 {
		t.Fatalf("activity_log sprint = %d %v, want 5", n, err)
	}

	// Xóa dự án → chu kỳ xóa theo (ON DELETE CASCADE).
	if _, err := e.db.Exec(ctx, `DELETE FROM project WHERE id = $1`, other.ID); err != nil {
		t.Fatal(err)
	}
	if err := e.db.QueryRow(ctx, `SELECT count(*) FROM sprint WHERE project_id = $1`, other.ID).Scan(&n); err != nil || n != 0 {
		t.Fatalf("chu kỳ còn lại sau khi xóa dự án = %d %v", n, err)
	}
}

// CF-10 lọc theo chu kỳ trên bộ dữ liệu nhỏ, tính tay:
//
//	Chu kỳ 01/11–15/11 (đã đóng). Mốc Done (giờ VN, lấy từ task_move_history):
//	  A 5 SP Done 31/10 23:30  → ngoài (trước start)
//	  B 3 SP Done 01/11 00:30  → trong (biên đầu; UTC còn là 31/10)
//	  C 8 SP Done 15/11 23:30  → trong (biên cuối)
//	  D 2 SP Done 16/11 00:30  → ngoài (sau end)
//	  E 1 SP chưa Done         → ngoài
//	  Việc con của B Done 10/11 → không tính (chỉ việc gốc)
//	Kỳ vọng: Done = 2 (B, C), SP Done = 11. Không sprint_id: Total = 5, Done = 4, SP Done = 18.
func TestProjectReport_SprintFilter_Integration_CF13(t *testing.T) {
	e := newKanbanEnv(t)
	ctx := t.Context()
	sprints := newSprintService(e, time.Now)
	subtasks := subtask.NewService(NewSubtaskRepo(e.db), NewSubtaskTx(e.db), e.projects)
	svc := report.NewService(NewReportRepo(e.db), e.projects, sprints, time.Now)

	vn := time.FixedZone("ICT", 7*3600)
	mk := func(title string, sp int) domain.Task {
		uid := e.mem.UserID
		tk, err := e.tasks.Create(ctx, e.mgr, e.p.ID, task.Input{Title: title, StoryPoint: &sp, AssigneeID: &uid})
		if err != nil {
			t.Fatal(err)
		}
		return tk
	}
	doneAt := func(id uuid.UUID, at time.Time) {
		t.Helper()
		_, err := e.db.Exec(ctx, `
			WITH d AS (SELECT id FROM board_column WHERE project_id = $1 AND status_group = 'done' ORDER BY position LIMIT 1)
			UPDATE task SET column_id = (SELECT id FROM d) WHERE id = $2`, e.p.ID, id)
		if err != nil {
			t.Fatal(err)
		}
		_, err = e.db.Exec(ctx, `
			INSERT INTO task_move_history (task_id, from_column_id, to_column_id, moved_by, moved_at)
			SELECT $1, $3, t.column_id, $2, $4 FROM task t WHERE t.id = $1`, id, e.mgr.UserID, e.cols["Cần làm"], at)
		if err != nil {
			t.Fatal(err)
		}
	}
	a, b, c, dd := mk("A", 5), mk("B", 3), mk("C", 8), mk("D", 2)
	mk("E", 1)
	// Tạo việc con trước khi cha vào Done (cha đã Done thì không thêm con được).
	child, err := subtasks.Create(ctx, e.mem, b.ID, subtask.Input{Title: "Con của B"})
	if err != nil {
		t.Fatal(err)
	}
	doneAt(a.ID, time.Date(2026, 10, 31, 23, 30, 0, 0, vn))
	doneAt(b.ID, time.Date(2026, 11, 1, 0, 30, 0, 0, vn))
	doneAt(c.ID, time.Date(2026, 11, 15, 23, 30, 0, 0, vn))
	doneAt(dd.ID, time.Date(2026, 11, 16, 0, 30, 0, 0, vn))
	doneAt(child.ID, time.Date(2026, 11, 10, 9, 0, 0, 0, vn))

	day := func(m time.Month, d int) time.Time { return time.Date(2026, m, d, 0, 0, 0, 0, time.UTC) }
	sp, err := sprints.Create(ctx, e.mgr, e.p.ID, sprintInput("Tháng 11 nửa đầu", day(11, 1), day(11, 15)))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := e.db.Exec(ctx, `UPDATE sprint SET status = 'closed' WHERE id = $1`, sp.ID); err != nil {
		t.Fatal(err)
	}

	all, err := svc.ProjectReport(ctx, e.mgr, e.p.ID, report.Period{})
	if err != nil {
		t.Fatal(err)
	}
	if all.Summary.Counts.Total != 5 || all.Summary.Counts.Done != 4 || all.Summary.StoryPoints.Done != 18 {
		t.Fatalf("toàn dự án = %+v / %+v, want Total 5, Done 4, SP 18", all.Summary.Counts, all.Summary.StoryPoints)
	}
	rp, err := svc.ProjectReport(ctx, e.mgr, e.p.ID, report.Period{SprintID: &sp.ID})
	if err != nil {
		t.Fatal(err)
	}
	if rp.Summary.Counts.Done != 2 || rp.Summary.Counts.Total != 2 || rp.Summary.StoryPoints.Done != 11 {
		t.Fatalf("theo chu kỳ = %+v / %+v, want Done 2, SP 11", rp.Summary.Counts, rp.Summary.StoryPoints)
	}
	got := map[uuid.UUID]bool{}
	for _, x := range rp.Tasks {
		got[x.ID] = true
	}
	if !got[b.ID] || !got[c.ID] || len(got) != 2 {
		t.Fatalf("việc trong chu kỳ = %v, want đúng B và C", got)
	}

	// Chu kỳ của dự án khác → 404; CEO xem được; Member 403.
	if _, err := svc.ProjectReport(ctx, e.mgr, e.p.ID, report.Period{SprintID: ptrTo(uuid.New())}); !errors.Is(err, domain.ErrSprintNotFound) {
		t.Fatalf("sprint lạ = %v, want ErrSprintNotFound", err)
	}
	ceo := authz.Principal{UserID: newIntegrationUser(t, NewUserRepo(e.db), "ceo-cf13@worktrack.local", domain.RoleCEO), Role: domain.RoleCEO}
	if _, err := svc.ProjectReport(ctx, ceo, e.p.ID, report.Period{SprintID: &sp.ID}); err != nil {
		t.Fatalf("CEO xem theo chu kỳ = %v", err)
	}
	if _, err := svc.ProjectReport(ctx, e.mem, e.p.ID, report.Period{SprintID: &sp.ID}); !errors.Is(err, domain.ErrForbidden) {
		t.Fatalf("Member xem theo chu kỳ = %v, want ErrForbidden", err)
	}
}

func ptrTo[T any](v T) *T { return &v }

// Chu kỳ đóng sớm (review CF-13): S1 01/12–14/12 bị kết thúc ngày 05/12, S2 06/12–19/12 được kích hoạt.
// Báo cáo S1 chỉ tới ngày đóng thật, nên việc Done 08/12 chỉ thuộc S2, không bị đếm hai lần.
//
//	X 5 SP Done 04/12 → S1
//	Y 3 SP Done 08/12 → S2 (trước đây bị đếm ở cả S1 lẫn S2)
//	Kỳ vọng: S1 Done 1 / SP 5; S2 Done 1 / SP 3 (hôm nay = 10/12).
func TestProjectReport_SprintClosedEarly_Integration_CF13(t *testing.T) {
	e := newKanbanEnv(t)
	ctx := t.Context()
	vn := time.FixedZone("ICT", 7*3600)
	clock := time.Date(2026, 12, 1, 9, 0, 0, 0, vn)
	now := func() time.Time { return clock }
	sprints := newSprintService(e, now)
	svc := report.NewService(NewReportRepo(e.db), e.projects, sprints, now)
	day := func(d int) time.Time { return time.Date(2026, 12, d, 0, 0, 0, 0, time.UTC) }

	s1, err := sprints.Create(ctx, e.mgr, e.p.ID, sprintInput("S1", day(1), day(14)))
	if err != nil {
		t.Fatal(err)
	}
	s2, err := sprints.Create(ctx, e.mgr, e.p.ID, sprintInput("S2", day(6), day(19)))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := sprints.Activate(ctx, e.mgr, e.p.ID, s1.ID); err != nil {
		t.Fatal(err)
	}
	clock = time.Date(2026, 12, 5, 17, 0, 0, 0, vn) // đóng sớm 05/12
	if _, err := sprints.Close(ctx, e.mgr, e.p.ID, s1.ID); err != nil {
		t.Fatal(err)
	}
	clock = time.Date(2026, 12, 6, 8, 0, 0, 0, vn)
	if _, err := sprints.Activate(ctx, e.mgr, e.p.ID, s2.ID); err != nil {
		t.Fatal(err)
	}

	uid := e.mem.UserID
	mk := func(title string, sp int, done time.Time) uuid.UUID {
		t.Helper()
		tk, err := e.tasks.Create(ctx, e.mgr, e.p.ID, task.Input{Title: title, StoryPoint: &sp, AssigneeID: &uid})
		if err != nil {
			t.Fatal(err)
		}
		_, err = e.db.Exec(ctx, `
			WITH d AS (SELECT id FROM board_column WHERE project_id = $1 AND status_group = 'done' ORDER BY position LIMIT 1)
			UPDATE task SET column_id = (SELECT id FROM d) WHERE id = $2`, e.p.ID, tk.ID)
		if err != nil {
			t.Fatal(err)
		}
		_, err = e.db.Exec(ctx, `
			INSERT INTO task_move_history (task_id, from_column_id, to_column_id, moved_by, moved_at)
			SELECT $1, $3, t.column_id, $2, $4 FROM task t WHERE t.id = $1`, tk.ID, e.mgr.UserID, e.cols["Cần làm"], done)
		if err != nil {
			t.Fatal(err)
		}
		return tk.ID
	}
	x := mk("X", 5, time.Date(2026, 12, 4, 10, 0, 0, 0, vn))
	y := mk("Y", 3, time.Date(2026, 12, 8, 10, 0, 0, 0, vn))

	clock = time.Date(2026, 12, 10, 12, 0, 0, 0, vn) // hôm nay khi xem báo cáo
	check := func(name string, id uuid.UUID, want uuid.UUID, sp int) {
		t.Helper()
		rp, err := svc.ProjectReport(ctx, e.mgr, e.p.ID, report.Period{SprintID: &id})
		if err != nil {
			t.Fatal(err)
		}
		if rp.Summary.Counts.Done != 1 || rp.Summary.StoryPoints.Done != sp || len(rp.Tasks) != 1 || rp.Tasks[0].ID != want {
			t.Fatalf("%s: done=%d sp=%d tasks=%v, want chỉ %s (SP %d)", name, rp.Summary.Counts.Done, rp.Summary.StoryPoints.Done, rp.Tasks, want, sp)
		}
	}
	check("S1 (đóng sớm 05/12)", s1.ID, x, 5)
	check("S2 (đang chạy, tới 10/12)", s2.ID, y, 3)
}
