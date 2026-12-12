//go:build integration

package postgres

import (
	"errors"
	"testing"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/project"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/subtask"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/timelog"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// Lỗi A8 (docs/decisions.md 2026-12-12): fk_time_log_task là RESTRICT, xóa việc
// đã có giờ log bị chặn với lỗi domain rõ ràng, giờ đã log vẫn còn nguyên.
func TestSubtaskDelete_TimeLogRestrict_A8(t *testing.T) {
	f := newTLFixture(t)
	ctx := t.Context()
	projects := project.NewService(NewProjectRepo(f.pool), NewProjectTx(f.pool))
	subtasks := subtask.NewService(NewSubtaskRepo(f.pool), NewSubtaskTx(f.pool), projects)

	logged, err := subtasks.Create(ctx, f.mem, f.parentID, subtask.Input{Title: "Việc con có giờ"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := f.logs.Create(ctx, f.mem, logged.ID, timelog.Input{Minutes: 90, Note: "Đã làm"}); err != nil {
		t.Fatal(err)
	}

	t.Run("xóa việc con có giờ log bị chặn, giờ vẫn còn", func(t *testing.T) {
		if err := subtasks.Delete(ctx, f.mem, logged.ID); !errors.Is(err, domain.ErrTaskHasTimeLogs) {
			t.Fatalf("want ErrTaskHasTimeLogs, got %v", err)
		}
		var minutes int
		if err := f.pool.QueryRow(ctx,
			`SELECT COALESCE(SUM(minutes), 0) FROM time_log WHERE task_id = $1`, logged.ID).Scan(&minutes); err != nil {
			t.Fatal(err)
		}
		if minutes != 90 {
			t.Fatalf("giờ đã log phải còn 90 phút, còn %d", minutes)
		}
	})

	t.Run("lưới an toàn: repo gọi thẳng cũng trả lỗi domain, không lỗi FK thô", func(t *testing.T) {
		if err := NewSubtaskRepo(f.pool).Delete(ctx, logged.ID); !errors.Is(err, domain.ErrTaskHasTimeLogs) {
			t.Fatalf("want ErrTaskHasTimeLogs, got %v", err)
		}
	})

	t.Run("CSDL: DELETE thẳng bị FK RESTRICT chặn", func(t *testing.T) {
		_, err := f.pool.Exec(ctx, `DELETE FROM task WHERE id = $1`, logged.ID)
		wantFKViolation(t, err, "fk_time_log_task")
	})

	t.Run("xóa việc con không có giờ log vẫn được", func(t *testing.T) {
		empty, err := subtasks.Create(ctx, f.mem, f.parentID, subtask.Input{Title: "Việc con chưa log"})
		if err != nil {
			t.Fatal(err)
		}
		if err := subtasks.Delete(ctx, f.mem, empty.ID); err != nil {
			t.Fatalf("xóa việc con chưa log: %v", err)
		}
	})
}
