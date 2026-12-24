//go:build integration

package postgres

import (
	"errors"
	"testing"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/kanban"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/infrastructure/realtime"
)

// Đưa việc vào "Chờ nghiệm thu" rồi Từ chối, Duyệt — kiểm bảng task_review, task_move_history và thông báo thật.
func TestReviewRepo_RejectThenApprove_CF09(t *testing.T) {
	e := newKanbanEnv(t)
	ctx := t.Context()
	svc := kanban.NewReviewService(NewReviewRepo(e.db), NewReviewTx(e.db), e.projects, realtime.NewHub())
	tk := e.newTask(t, "Nghiệm thu")
	e.logTime(t, tk.ID, 30) // KPI-02
	if _, err := e.move(t, e.mgr, tk.ID, "Đang làm", 0); err != nil {
		t.Fatal(err)
	}
	cur, err := e.move(t, e.mgr, tk.ID, "Chờ nghiệm thu", 0)
	if err != nil {
		t.Fatal(err)
	}

	got, err := svc.Reject(ctx, e.mgr, tk.ID, kanban.ReviewInput{Version: cur.Version, Reason: "  Thiếu test  "})
	if err != nil {
		t.Fatal(err)
	}
	if got.ColumnID != e.cols["Đang làm"] {
		t.Fatalf("Từ chối → cột %v, want In Progress", got.ColumnID)
	}
	if n := countNotes(t, e, tk.ID, domain.NotificationReviewRejected); n != 1 {
		t.Fatalf("thông báo từ chối = %d, want 1", n)
	}

	// Không ở cột Chờ nghiệm thu → không được Duyệt.
	if _, err := svc.Approve(ctx, e.mgr, tk.ID, kanban.ReviewInput{Version: got.Version}); !errors.Is(err, domain.ErrTaskNotInReview) {
		t.Fatalf("Approve ngoài cột review = %v, want ErrTaskNotInReview", err)
	}

	cur, err = e.move(t, e.mgr, tk.ID, "Chờ nghiệm thu", 0)
	if err != nil {
		t.Fatal(err)
	}
	done, err := svc.Approve(ctx, e.mgr, tk.ID, kanban.ReviewInput{Version: cur.Version})
	if err != nil {
		t.Fatal(err)
	}
	if done.ColumnID != e.cols["Hoàn thành"] {
		t.Fatalf("Duyệt → cột %v, want Done", done.ColumnID)
	}

	if n := countNotes(t, e, tk.ID, domain.NotificationReviewApproved); n != 1 {
		t.Fatalf("thông báo được duyệt = %d, want 1", n)
	}

	hist, err := svc.Reviews(ctx, e.mem, tk.ID)
	if err != nil {
		t.Fatal(err)
	}
	if len(hist) != 2 || hist[0].Decision != domain.ReviewApproved || hist[0].Reason != nil ||
		hist[1].Decision != domain.ReviewRejected || hist[1].Reason == nil || *hist[1].Reason != "Thiếu test" {
		t.Fatalf("lịch sử = %+v", hist)
	}
	if hist[0].ReviewerName == "" {
		t.Fatal("thiếu tên người nghiệm thu")
	}
	var moves int
	if err := e.db.QueryRow(ctx, `SELECT count(*) FROM task_move_history WHERE task_id = $1`, tk.ID).Scan(&moves); err != nil || moves != 5 {
		t.Fatalf("task_move_history = %d %v, want 5 (2 đi tới + Từ chối + quay lại + Duyệt)", moves, err)
	}

	// Cột "Chờ nghiệm thu" đã trống nhưng còn lịch sử nghiệm thu: FK RESTRICT chặn xóa để giữ số liệu tỷ lệ làm lại.
	err = NewProjectRepo(e.db).DeleteColumn(ctx, e.p.ID, e.cols["Chờ nghiệm thu"])
	if !errors.Is(err, domain.ErrColumnHasReviews) {
		t.Fatalf("xóa cột có lịch sử nghiệm thu = %v, want ErrColumnHasReviews", err)
	}
}

// countNotes đếm thông báo một loại mà người nhận việc (e.mem) có về một công việc.
func countNotes(t *testing.T, e *kanbanEnv, taskID uuid.UUID, ty domain.NotificationType) int {
	t.Helper()
	var n int
	if err := e.db.QueryRow(t.Context(),
		`SELECT count(*) FROM notification WHERE task_id = $1 AND type = $2 AND user_id = $3`,
		taskID, string(ty), e.mem.UserID).Scan(&n); err != nil {
		t.Fatal(err)
	}
	return n
}

// T2: migration nới loại thông báo chạy lên, xuống, lên lại được khi đã có dữ liệu loại mới.
func TestMigration_NotificationReviewApproved_UpDownUp_CF09(t *testing.T) {
	const file = "20261224080500_notification_review_approved.sql"
	e := newKanbanEnv(t) // đã chạy Up của mọi migration
	ctx := t.Context()
	tk := e.newTask(t, "Đã duyệt")
	insert := func(ty string) error {
		_, err := e.db.Exec(ctx, `INSERT INTO notification (user_id, type, task_id, actor_id)
			VALUES ($1, $2, $3, $4)`, e.mem.UserID, ty, tk.ID, e.mgr.UserID)
		return err
	}
	run := func(name, sql string) {
		t.Helper()
		tx, err := e.db.Begin(ctx) // goose chạy mỗi migration trong một transaction
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = tx.Rollback(ctx) }()
		if _, err := tx.Exec(ctx, sql); err != nil {
			t.Fatalf("%s: %v", name, err)
		}
		if err := tx.Commit(ctx); err != nil {
			t.Fatal(err)
		}
	}
	for _, ty := range []string{"review_approved", "review_rejected", "task_commented"} {
		if err := insert(ty); err != nil {
			t.Fatalf("Up phải nhận %s: %v", ty, err)
		}
	}
	if err := insert("khac"); err == nil {
		t.Fatal("loại lạ vẫn phải bị chặn")
	}

	run("Down", readMigrationDown(t, file))
	if n := countNotes(t, e, tk.ID, domain.NotificationReviewApproved); n != 0 {
		t.Fatalf("sau Down còn %d thông báo loại mới", n)
	}
	for _, ty := range []domain.NotificationType{domain.NotificationReviewRejected, domain.NotificationTaskCommented} {
		if n := countNotes(t, e, tk.ID, ty); n != 1 {
			t.Fatalf("Down làm mất thông báo %s: còn %d", ty, n)
		}
	}
	if err := insert("review_approved"); err == nil {
		t.Fatal("sau Down loại mới phải bị chặn")
	}

	run("Up lại", readMigrationUp(t, file))
	if err := insert("review_approved"); err != nil {
		t.Fatalf("Up lại phải nhận loại mới: %v", err)
	}
}
