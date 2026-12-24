//go:build integration

package postgres

import (
	"errors"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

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

func TestDeleteLog_KPI02_LastLogOfDoneTask_DB(t *testing.T) {
	e := newKanbanEnv(t)
	tk := toReview(t, e, "Xóa giờ sau khi xong")
	last := e.logTime(t, e.newSubtask(t, tk.ID).ID, 30)
	if _, err := e.move(t, e.mgr, tk.ID, "Hoàn thành", 0); err != nil {
		t.Fatal(err)
	}
	logs := newTimeLogSvc(e)
	if err := logs.Delete(t.Context(), e.mem, last.ID); !errors.Is(err, domain.ErrLastTimeLogOnDone) {
		t.Fatalf("dòng cuối (ở việc con): %v", err)
	}
	if got := e.get(t, tk.ID); got.ActualMinutes != 30 {
		t.Fatalf("giờ = %d, want 30", got.ActualMinutes)
	}
	e.logTime(t, tk.ID, 45) // ghi dòng đúng trước, rồi xóa được dòng sai
	if err := logs.Delete(t.Context(), e.mem, last.ID); err != nil {
		t.Fatalf("còn dòng khác: %v", err)
	}
}

// Chạy thật hai thao tác cùng lúc nhiều lượt: đúng một bên thắng, không bao giờ hoàn thành với 0 giờ.
func TestConcurrent_KPI02_DeleteLogVsFinish_DB(t *testing.T) {
	e := newKanbanEnv(t)
	logs, reviews := newTimeLogSvc(e), newReviewSvc(e)
	const rounds = 15
	for _, c := range []struct {
		name           string
		onChild, byApp bool
	}{
		{"kéo thả, giờ ở việc gốc", false, false},
		{"kéo thả, giờ ở việc con", true, false},
		{"duyệt, giờ ở việc gốc", false, true},
		{"duyệt, giờ ở việc con", true, true},
	} {
		t.Run(c.name, func(t *testing.T) {
			finished := 0
			for i := range rounds {
				tk := toReview(t, e, "Đua")
				target := tk.ID
				if c.onChild {
					target = e.newSubtask(t, tk.ID).ID
				}
				l := e.logTime(t, target, 1)

				var delErr, finErr error
				start := make(chan struct{})
				var wg sync.WaitGroup
				wg.Go(func() {
					<-start
					delErr = logs.Delete(t.Context(), e.mem, l.ID)
				})
				wg.Go(func() {
					<-start
					// Xóa giờ đọc dữ liệu trước khi khóa nên thường tới khóa sau; lượt lẻ cho nó đi trước
					// để cả hai chiều thắng đều xảy ra.
					time.Sleep(time.Duration(i%2) * 2 * time.Millisecond)
					if c.byApp {
						_, finErr = reviews.Approve(t.Context(), e.mgr, tk.ID, kanban.ReviewInput{Version: tk.Version})
						return
					}
					_, finErr = e.kanban.Move(t.Context(), e.mgr, tk.ID, kanban.MoveInput{ColumnID: e.cols["Hoàn thành"], Version: tk.Version})
				})
				close(start)
				wg.Wait()

				got := e.get(t, tk.ID)
				if got.StatusGroup == domain.GroupDone && got.ActualMinutes == 0 {
					t.Fatal("việc gốc hoàn thành với 0 giờ")
				}
				switch {
				case finErr == nil && errors.Is(delErr, domain.ErrLastTimeLogOnDone):
					finished++
				case delErr == nil && errors.Is(finErr, domain.ErrTaskHoursRequired):
				default:
					t.Fatalf("phải đúng một bên thắng: xóa=%v hoàn thành=%v", delErr, finErr)
				}
				// Trả việc về Chưa làm để không vướng giới hạn WIP ở lượt sau.
				if _, err := e.db.Exec(t.Context(), `UPDATE task SET column_id = $1 WHERE id = $2`, e.cols["Tồn đọng"], tk.ID); err != nil {
					t.Fatal(err)
				}
			}
			t.Logf("%d lượt: hoàn thành thắng %d, xóa giờ thắng %d", rounds, finished, rounds-finished)
		})
	}
}

// Dựng chắc chắn từng thứ tự chen nhau. Giao dịch đối thủ chỉ khóa dòng VIỆC GỐC (không khóa dự án),
// nên test này đỏ nếu xóa giờ ở việc con chỉ khóa việc con.
func TestConcurrent_KPI02_WaitsOnRootRow_DB(t *testing.T) {
	e := newKanbanEnv(t)
	// run giữ khóa việc gốc, chạy op song song, chắc chắn op phải đợi, rồi commit thay đổi của đối thủ.
	run := func(t *testing.T, rootID uuid.UUID, rival string, args []any, op func() error) error {
		t.Helper()
		tx, err := e.db.BeginTx(t.Context(), pgx.TxOptions{})
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = tx.Rollback(t.Context()) }()
		if _, err := tx.Exec(t.Context(), `SELECT id FROM task WHERE id = $1 FOR UPDATE`, rootID); err != nil {
			t.Fatal(err)
		}
		if _, err := tx.Exec(t.Context(), rival, args...); err != nil {
			t.Fatal(err)
		}
		res := make(chan error, 1)
		go func() { res <- op() }()
		select {
		case err := <-res:
			t.Fatalf("không đợi khóa việc gốc, đã trả về: %v", err)
		case <-time.After(400 * time.Millisecond):
		}
		if err := tx.Commit(t.Context()); err != nil {
			t.Fatal(err)
		}
		select {
		case err := <-res:
			return err
		case <-time.After(10 * time.Second):
			t.Fatal("vẫn kẹt sau khi đối thủ commit")
			return nil
		}
	}
	setup := func(t *testing.T) (domain.Task, domain.TimeLog) {
		tk := toReview(t, e, "Thứ tự khóa")
		return tk, e.logTime(t, e.newSubtask(t, tk.ID).ID, 30)
	}
	t.Run("hoàn thành trước, xóa giờ của việc con đợi rồi bị chặn", func(t *testing.T) {
		tk, l := setup(t)
		err := run(t, tk.ID, `UPDATE task SET column_id = $1, updated_at = now() WHERE id = $2`, []any{e.cols["Hoàn thành"], tk.ID},
			func() error { return newTimeLogSvc(e).Delete(t.Context(), e.mem, l.ID) })
		if !errors.Is(err, domain.ErrLastTimeLogOnDone) {
			t.Fatalf("err = %v", err)
		}
	})
	t.Run("xóa giờ trước, hoàn thành đợi rồi bị chặn", func(t *testing.T) {
		tk, l := setup(t)
		err := run(t, tk.ID, `DELETE FROM time_log WHERE id = $1`, []any{l.ID}, func() error {
			_, err := e.kanban.Move(t.Context(), e.mgr, tk.ID, kanban.MoveInput{ColumnID: e.cols["Hoàn thành"], Version: tk.Version})
			return err
		})
		if !errors.Is(err, domain.ErrTaskHoursRequired) {
			t.Fatalf("err = %v", err)
		}
	})
}
