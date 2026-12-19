//go:build integration

package postgres

import (
	"errors"
	"sync"
	"testing"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/project"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/timelog"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// H1 — hai lần ghi song song của cùng một người, cùng một ngày: khóa advisory theo (người, ngày)
// buộc lần thứ hai đọc tổng SAU khi lần đầu commit, nên chỉ một lần lọt.
func TestTimeLog_DailyLimitConcurrent_DB_H1(t *testing.T) {
	f := newTLFixture(t)
	ctx := t.Context()
	if _, err := f.logs.Create(ctx, f.mem, f.parentID, timelog.Input{Minutes: 840, Note: "Sáng"}); err != nil {
		t.Fatal(err)
	}

	// Còn 600 phút trong ngày; hai lần 400 phút chạy song song → đúng một lần thành công.
	const workers = 2
	errs := make([]error, workers)
	var wg sync.WaitGroup
	for i := range workers {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, errs[i] = f.logs.Create(ctx, f.mem, f.parentID, timelog.Input{Minutes: 400, Note: "Song song"})
		}()
	}
	wg.Wait()

	ok, limited := 0, 0
	for _, err := range errs {
		switch {
		case err == nil:
			ok++
		case errors.Is(err, domain.ErrDailyLogLimit):
			limited++
		default:
			t.Fatalf("lỗi ngoài dự kiến: %v", err)
		}
	}
	if ok != 1 || limited != 1 {
		t.Fatalf("ok=%d limited=%d, muốn 1/1", ok, limited)
	}

	var total int
	if err := f.pool.QueryRow(ctx,
		`SELECT COALESCE(SUM(minutes),0) FROM time_log WHERE user_id = $1`, f.mem.UserID).Scan(&total); err != nil {
		t.Fatal(err)
	}
	if total != 1240 {
		t.Fatalf("tổng phút = %d, muốn 1240", total)
	}
}

// H6 + H5 — dự án đã đóng: không ghi/xóa log giờ, không sửa cấu hình; đổi trạng thái để mở lại vẫn được.
func TestClosedProject_LocksLogAndConfig_DB_H5_H6(t *testing.T) {
	f := newTLFixture(t)
	ctx := t.Context()
	projects := project.NewService(NewProjectRepo(f.pool), NewProjectTx(f.pool))

	l, err := f.logs.Create(ctx, f.mem, f.parentID, timelog.Input{Minutes: 30, Note: "Trước khi đóng"})
	if err != nil {
		t.Fatal(err)
	}
	p, err := projects.Get(ctx, f.mgr, f.projID)
	if err != nil {
		t.Fatal(err)
	}
	in := project.Input{Name: p.Name, Description: p.Description, StartDate: p.StartDate, EndDate: p.EndDate}
	in.Status = string(domain.ProjectCompleted)
	if _, err := projects.Update(ctx, f.mgr, f.projID, in); err != nil {
		t.Fatal(err)
	}

	if _, err := f.logs.Create(ctx, f.mem, f.parentID, timelog.Input{Minutes: 10, Note: "Sau khi đóng"}); !errors.Is(err, domain.ErrProjectClosed) {
		t.Fatalf("H6 ghi log: %v", err)
	}
	if err := f.logs.Delete(ctx, f.mem, l.ID); !errors.Is(err, domain.ErrProjectClosed) {
		t.Fatalf("H6 xóa log: %v", err)
	}
	if _, err := projects.SetWIPLimit(ctx, f.mgr, f.projID, 3); !errors.Is(err, domain.ErrProjectConfigClosed) {
		t.Fatalf("H5 WIP: %v", err)
	}
	renamed := in
	renamed.Name = "Đổi tên khi đã đóng"
	if _, err := projects.Update(ctx, f.mgr, f.projID, renamed); !errors.Is(err, domain.ErrProjectConfigClosed) {
		t.Fatalf("H5 đổi tên: %v", err)
	}

	reopen := in
	reopen.Status = string(domain.ProjectInProgress)
	got, err := projects.Update(ctx, f.mgr, f.projID, reopen)
	if err != nil || got.Status != domain.ProjectInProgress || got.Name != p.Name {
		t.Fatalf("H5 mở lại: %+v %v", got, err)
	}
	if _, err := f.logs.Create(ctx, f.mem, f.parentID, timelog.Input{Minutes: 10, Note: "Sau khi mở lại"}); err != nil {
		t.Fatalf("mở lại rồi phải log được: %v", err)
	}
}
