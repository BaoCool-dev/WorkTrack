//go:build integration

package postgres

import (
	"os"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/subtask"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/task"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/timelog"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/infrastructure/realtime"
)

// Người nhận việc con luôn theo việc cha. Nếu không, người cũ kẹt lại trong dự án:
// fk_task_assignee_member tính cả việc con, mà không có chức năng nào đổi người nhận việc con.

func (e *kanbanEnv) addMember(t *testing.T, email string) authz.Principal {
	t.Helper()
	p := authz.Principal{UserID: newIntegrationUser(t, NewUserRepo(e.db), email, domain.RoleMember), Role: domain.RoleMember}
	if err := e.projects.AddMember(t.Context(), e.mgr, e.p.ID, p.UserID); err != nil {
		t.Fatal(err)
	}
	return p
}

func (e *kanbanEnv) wantAssignee(t *testing.T, id uuid.UUID, want *uuid.UUID) {
	t.Helper()
	got, err := e.repo.Get(t.Context(), id)
	if err != nil {
		t.Fatal(err)
	}
	if (got.AssigneeID == nil) != (want == nil) || (want != nil && *got.AssigneeID != *want) {
		t.Fatalf("người nhận %q = %v, want %v", got.Title, got.AssigneeID, want)
	}
}

func TestIntegration_ReassignParent_MovesSubtasks_CF07(t *testing.T) {
	e := newKanbanEnv(t)
	ctx := t.Context()
	subs := subtask.NewService(NewSubtaskRepo(e.db), NewSubtaskTx(e.db), e.projects)
	logs := timelog.NewService(NewTimeLogRepo(e.db), NewTimeLogTx(e.db), e.projects, realtime.NewHub(), time.Now)
	next := e.addMember(t, "moi@worktrack.local")

	parent := e.newTask(t, "Việc cha")
	other := e.newTask(t, "Việc cha khác")
	newChild := func(parentID uuid.UUID, title string) uuid.UUID {
		t.Helper()
		c, err := subs.Create(ctx, e.mem, parentID, subtask.Input{Title: title})
		if err != nil {
			t.Fatal(err)
		}
		return c.ID
	}
	plain, logged, done := newChild(parent.ID, "Con chưa có giờ"), newChild(parent.ID, "Con đã có giờ"), newChild(parent.ID, "Con đã xong")
	untouched := newChild(other.ID, "Con của việc khác")
	if _, err := logs.Create(ctx, e.mem, logged, timelog.Input{Minutes: 60, Note: "Làm"}); err != nil {
		t.Fatal(err)
	}
	if _, err := subs.Move(ctx, e.mem, done, e.cols["Hoàn thành"]); err != nil {
		t.Fatal(err)
	}
	before, err := e.repo.Get(ctx, done)
	if err != nil {
		t.Fatal(err)
	}

	if _, err := e.tasks.Update(ctx, e.mgr, parent.ID, task.Input{Title: "Việc cha", AssigneeID: &next.UserID}); err != nil {
		t.Fatal(err)
	}

	for _, id := range []uuid.UUID{plain, logged, done} {
		e.wantAssignee(t, id, &next.UserID)
	}
	e.wantAssignee(t, untouched, &e.mem.UserID)

	// updated_at là mốc Done dự phòng của luật 24 giờ (timelog.checkWindows) → không được đổi.
	after, err := e.repo.Get(ctx, done)
	if err != nil {
		t.Fatal(err)
	}
	if !after.UpdatedAt.Equal(before.UpdatedAt) {
		t.Fatalf("updated_at của việc con bị đổi: %v -> %v", before.UpdatedAt, after.UpdatedAt)
	}
	// Giờ đã ghi vẫn thuộc người đã làm.
	var owner uuid.UUID
	if err := e.db.QueryRow(ctx, `SELECT user_id FROM time_log WHERE task_id = $1`, logged).Scan(&owner); err != nil {
		t.Fatal(err)
	}
	if owner != e.mem.UserID {
		t.Fatalf("giờ đã ghi bị chuyển sang người khác: %v", owner)
	}
	// Một dòng nhật ký trên việc cha, không phải trên từng việc con.
	var parentLogs, childLogs int
	if err := e.db.QueryRow(ctx, `SELECT count(*) FROM activity_log WHERE action = 'assign' AND entity_id = $1 AND detail = $2`,
		parent.ID, "đã chuyển 3 việc con sang "+next.UserID.String()).Scan(&parentLogs); err != nil {
		t.Fatal(err)
	}
	if err := e.db.QueryRow(ctx, `SELECT count(*) FROM activity_log WHERE action = 'assign' AND entity_id = ANY($1)`,
		[]uuid.UUID{plain, logged, done}).Scan(&childLogs); err != nil {
		t.Fatal(err)
	}
	if parentLogs != 1 || childLogs != 0 {
		t.Fatalf("nhật ký: cha %d dòng (want 1), con %d dòng (want 0)", parentLogs, childLogs)
	}

	// Mục đích chính: giao lại hết việc cha thì gỡ được người cũ khỏi dự án.
	if _, err := e.tasks.Update(ctx, e.mgr, other.ID, task.Input{Title: "Việc cha khác", AssigneeID: &next.UserID}); err != nil {
		t.Fatal(err)
	}
	if err := e.projects.RemoveMember(ctx, e.mgr, e.p.ID, e.mem.UserID); err != nil {
		t.Fatalf("đã giao lại mọi việc cha nhưng không gỡ được người cũ: %v", err)
	}
}

func TestIntegration_UnassignThenClaim_MovesSubtasks_CF07(t *testing.T) {
	e := newKanbanEnv(t)
	ctx := t.Context()
	subs := subtask.NewService(NewSubtaskRepo(e.db), NewSubtaskTx(e.db), e.projects)
	next := e.addMember(t, "moi@worktrack.local")
	parent := e.newTask(t, "Việc cha")
	child, err := subs.Create(ctx, e.mem, parent.ID, subtask.Input{Title: "Việc con"})
	if err != nil {
		t.Fatal(err)
	}

	if _, err := e.tasks.Update(ctx, e.mgr, parent.ID, task.Input{Title: "Việc cha"}); err != nil {
		t.Fatal(err)
	}
	e.wantAssignee(t, child.ID, nil)
	var cleared int
	if err := e.db.QueryRow(ctx, `SELECT count(*) FROM activity_log WHERE entity_id = $1 AND detail = 'đã bỏ người nhận của 1 việc con'`,
		parent.ID).Scan(&cleared); err != nil || cleared != 1 {
		t.Fatalf("nhật ký bỏ người nhận việc con: %d dòng, %v", cleared, err)
	}

	if _, err := e.tasks.Claim(ctx, next, parent.ID); err != nil {
		t.Fatal(err)
	}
	e.wantAssignee(t, child.ID, &next.UserID)
}

// Migration sửa việc con lệch người nhận; chạy lại nhiều lần vẫn cho cùng kết quả.
func TestIntegration_SyncSubtaskAssigneeMigration(t *testing.T) {
	e := newKanbanEnv(t)
	ctx := t.Context()
	subs := subtask.NewService(NewSubtaskRepo(e.db), NewSubtaskTx(e.db), e.projects)
	next := e.addMember(t, "moi@worktrack.local")

	newPair := func(title string) (parentID, childID uuid.UUID) {
		t.Helper()
		p := e.newTask(t, title)
		c, err := subs.Create(ctx, e.mem, p.ID, subtask.Input{Title: title + " / con"})
		if err != nil {
			t.Fatal(err)
		}
		return p.ID, c.ID
	}
	setRaw := func(id uuid.UUID, uid *uuid.UUID) {
		t.Helper()
		if _, err := e.db.Exec(ctx, `UPDATE task SET assignee_id = $2 WHERE id = $1`, id, uid); err != nil {
			t.Fatal(err)
		}
	}
	driftParent, drift := newPair("Cha đã giao lại")
	setRaw(driftParent, &next.UserID)
	noneParent, none := newPair("Cha không có người nhận")
	setRaw(noneParent, nil)
	_, emptyChild := newPair("Con chưa có người nhận")
	setRaw(emptyChild, nil)
	_, same := newPair("Đang khớp")

	b, err := os.ReadFile("../../../db/migrations/20261219170000_sync_subtask_assignee.sql")
	if err != nil {
		t.Fatal(err)
	}
	up, _, _ := strings.Cut(string(b), "-- +goose Down")

	snapshot := func() string {
		t.Helper()
		var s string
		if err := e.db.QueryRow(ctx, `SELECT string_agg(task::text, E'\n' ORDER BY id) FROM task`).Scan(&s); err != nil {
			t.Fatal(err)
		}
		return s
	}
	var first string
	for run := 1; run <= 2; run++ {
		if _, err := e.db.Exec(ctx, up); err != nil {
			t.Fatalf("lần %d: %v", run, err)
		}
		e.wantAssignee(t, drift, &next.UserID)
		e.wantAssignee(t, none, nil)
		e.wantAssignee(t, emptyChild, &e.mem.UserID)
		e.wantAssignee(t, same, &e.mem.UserID)
		e.wantAssignee(t, driftParent, &next.UserID) // việc cha không bị đụng
		e.wantAssignee(t, noneParent, nil)
		if run == 1 {
			first = snapshot()
		} else if snapshot() != first {
			t.Fatal("chạy lại migration làm đổi dữ liệu")
		}
	}
}
