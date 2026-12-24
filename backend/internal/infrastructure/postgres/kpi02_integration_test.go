//go:build integration

package postgres

import (
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/kanban"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/subtask"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/timelog"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/infrastructure/realtime"
)

// KPI-02 trên PostgreSQL thật: việc gốc không bao giờ ở nhóm hoàn thành với 0 giờ.

func newTimeLogSvc(e *kanbanEnv) *timelog.Service {
	return timelog.NewService(NewTimeLogRepo(e.db), NewTimeLogTx(e.db), e.projects, realtime.NewHub(), time.Now)
}

func newSubtaskSvc(e *kanbanEnv) *subtask.Service {
	return subtask.NewService(NewSubtaskRepo(e.db), NewSubtaskTx(e.db), e.projects)
}

// logTime ghi giờ bằng Service thật, người ghi là Member được giao việc.
func (e *kanbanEnv) logTime(t *testing.T, taskID uuid.UUID, minutes int) domain.TimeLog {
	t.Helper()
	l, err := newTimeLogSvc(e).Create(t.Context(), e.mem, taskID, timelog.Input{Minutes: minutes, Note: "Làm việc"})
	if err != nil {
		t.Fatal(err)
	}
	return l
}

func (e *kanbanEnv) newSubtask(t *testing.T, parentID uuid.UUID) domain.Task {
	t.Helper()
	c, err := newSubtaskSvc(e).Create(t.Context(), e.mem, parentID, subtask.Input{Title: "Việc con"})
	if err != nil {
		t.Fatal(err)
	}
	return c
}

func (e *kanbanEnv) get(t *testing.T, id uuid.UUID) domain.Task {
	t.Helper()
	tk, err := e.repo.Get(t.Context(), id)
	if err != nil {
		t.Fatal(err)
	}
	return tk
}

func (e *kanbanEnv) countMoves(t *testing.T, id uuid.UUID) (n int) {
	t.Helper()
	if err := e.db.QueryRow(t.Context(), `SELECT count(*) FROM task_move_history WHERE task_id = $1`, id).Scan(&n); err != nil {
		t.Fatal(err)
	}
	return n
}

func TestFinish_KPI02_RequiresHours_DB(t *testing.T) {
	e := newKanbanEnv(t)
	t.Run("0 giờ: kéo và duyệt đều bị chặn, thẻ và lịch sử không đổi", func(t *testing.T) {
		tk := toReview(t, e, "Chưa có giờ")
		e.newSubtask(t, tk.ID) // có việc con nhưng việc con cũng 0 giờ
		moves := e.countMoves(t, tk.ID)
		if _, err := e.move(t, e.mgr, tk.ID, "Hoàn thành", 0); !errors.Is(err, domain.ErrTaskHoursRequired) {
			t.Fatalf("kéo: %v", err)
		}
		if _, err := newReviewSvc(e).Approve(t.Context(), e.mgr, tk.ID, kanban.ReviewInput{Version: tk.Version}); !errors.Is(err, domain.ErrTaskHoursRequired) {
			t.Fatalf("duyệt: %v", err)
		}
		got := e.get(t, tk.ID)
		if got.ColumnID != tk.ColumnID || got.Version != tk.Version || got.Position != tk.Position ||
			e.countMoves(t, tk.ID) != moves || countReviews(t, e, tk.ID) != 0 {
			t.Fatalf("bị chặn mà dữ liệu vẫn đổi: %+v", got)
		}
	})
	t.Run("có giờ ở chính nó", func(t *testing.T) {
		tk := toReview(t, e, "Có giờ ở việc gốc")
		e.logTime(t, tk.ID, 1)
		// Ghi giờ không đổi version nên bản client đang giữ vẫn duyệt được.
		if _, err := newReviewSvc(e).Approve(t.Context(), e.mgr, tk.ID, kanban.ReviewInput{Version: tk.Version}); err != nil {
			t.Fatal(err)
		}
	})
	t.Run("chỉ việc con có giờ", func(t *testing.T) {
		tk := toReview(t, e, "Có giờ ở việc con")
		e.logTime(t, e.newSubtask(t, tk.ID).ID, 1)
		if _, err := e.move(t, e.mgr, tk.ID, "Hoàn thành", 0); err != nil {
			t.Fatal(err)
		}
	})
	t.Run("việc con 0 giờ vẫn hoàn thành được", func(t *testing.T) {
		c := e.newSubtask(t, e.newTask(t, "Việc cha").ID)
		got, err := newSubtaskSvc(e).Move(t.Context(), e.mem, c.ID, e.cols["Hoàn thành"])
		if err != nil || got.StatusGroup != domain.GroupDone {
			t.Fatalf("%+v %v", got, err)
		}
	})
}
