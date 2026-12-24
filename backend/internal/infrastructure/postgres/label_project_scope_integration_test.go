//go:build integration

package postgres

import (
	"errors"
	"testing"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/label"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/project"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/setting"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/task"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/infrastructure/realtime"
	"github.com/google/uuid"
)

// Nhãn riêng theo dự án (quyết định 2026-12-12): unique theo phạm vi, trigger chặn
// gắn nhãn dự án khác, xóa dự án thì nhãn riêng mất theo.
func TestLabelProjectScope_Integration_CF06(t *testing.T) {
	pool := newTestPool(t)
	ctx := t.Context()
	users := NewUserRepo(pool)
	mgrID := newIntegrationUser(t, users, "lbl-mgr@worktrack.local", domain.RoleManager)
	adminID := newIntegrationUser(t, users, "lbl-admin@worktrack.local", domain.RoleAdmin)
	mgr := authz.Principal{UserID: mgrID, Role: domain.RoleManager}
	admin := authz.Principal{UserID: adminID, Role: domain.RoleAdmin}

	projects := project.NewService(NewProjectRepo(pool), NewProjectTx(pool))
	tasks := task.NewService(NewTaskRepo(pool), NewTaskTx(pool), projects, setting.NewService(NewSettingRepo(pool)), realtime.NewHub())
	labels := label.NewService(NewLabelRepo(pool), NewLabelTx(pool), projects)

	pA, err := projects.Create(ctx, mgr, project.Input{Name: "Dự án nhãn A"})
	if err != nil {
		t.Fatal(err)
	}
	pB, err := projects.Create(ctx, mgr, project.Input{Name: "Dự án nhãn B"})
	if err != nil {
		t.Fatal(err)
	}

	// Unique theo phạm vi: cùng tên ở nhãn chung, dự án A, dự án B đều được.
	shared, err := labels.Create(ctx, admin, "Gấp")
	if err != nil {
		t.Fatal(err)
	}
	labA, err := labels.CreateForProject(ctx, mgr, pA.ID, "Gấp")
	if err != nil {
		t.Fatalf("cùng tên với nhãn chung phải được: %v", err)
	}
	labB, err := labels.CreateForProject(ctx, mgr, pB.ID, "gấp")
	if err != nil {
		t.Fatalf("cùng tên ở dự án khác phải được: %v", err)
	}
	if _, err := labels.CreateForProject(ctx, mgr, pA.ID, "GẤP"); !errors.Is(err, domain.ErrLabelNameTaken) {
		t.Fatalf("trùng tên trong cùng dự án: mong ErrLabelNameTaken, nhận %v", err)
	}
	if _, err := labels.Create(ctx, admin, "gấp"); !errors.Is(err, domain.ErrLabelNameTaken) {
		t.Fatalf("trùng tên nhãn chung: mong ErrLabelNameTaken, nhận %v", err)
	}

	// Danh sách khả dụng của A = riêng A + chung (không có nhãn của B).
	avail, err := labels.ListForProject(ctx, mgr, pA.ID)
	if err != nil {
		t.Fatal(err)
	}
	ids := map[uuid.UUID]bool{}
	for _, l := range avail {
		ids[l.ID] = true
		if l.CreatedAt.IsZero() { // màu nhãn theo thứ tự tạo (L7)
			t.Errorf("nhãn %s thiếu thời điểm tạo", l.Name)
		}
	}
	if !ids[shared.ID] || !ids[labA.ID] || ids[labB.ID] {
		t.Fatalf("nhãn khả dụng của dự án A sai: %+v", avail)
	}

	// Gắn nhãn chung + nhãn cùng dự án: được.
	tk, err := tasks.Create(ctx, mgr, pA.ID, task.Input{Title: "Việc có nhãn", LabelIDs: []uuid.UUID{shared.ID, labA.ID}})
	if err != nil {
		t.Fatalf("gắn nhãn chung + nhãn cùng dự án phải được: %v", err)
	}

	// Gắn nhãn của dự án B qua service: lỗi domain, không phải lỗi thô.
	if _, err := tasks.Create(ctx, mgr, pA.ID, task.Input{Title: "Sai nhãn", LabelIDs: []uuid.UUID{labB.ID}}); !errors.Is(err, domain.ErrLabelOtherProject) {
		t.Fatalf("mong ErrLabelOtherProject, nhận %v", err)
	}
	// Ghi thẳng SQL: trigger chặn với CONSTRAINT rõ ràng.
	_, err = pool.Exec(ctx, `INSERT INTO task_label (task_id, label_id) VALUES ($1, $2)`, tk.ID, labB.ID)
	wantCheckViolation(t, err, "ck_task_label_same_project")

	// Nhãn riêng đang gắn vào việc thì không xóa được.
	if err := labels.DeleteForProject(ctx, mgr, pA.ID, labA.ID); !errors.Is(err, domain.ErrLabelInUse) {
		t.Fatalf("mong ErrLabelInUse, nhận %v", err)
	}
	// Không sửa/xóa nhãn dự án B qua đường dự án A.
	if _, err := labels.UpdateForProject(ctx, mgr, pA.ID, labB.ID, "Đổi"); !errors.Is(err, domain.ErrLabelNotFound) {
		t.Fatalf("mong ErrLabelNotFound, nhận %v", err)
	}

	// Xóa dự án B (chưa có việc gắn nhãn): nhãn riêng của B mất theo.
	if _, err := pool.Exec(ctx, `DELETE FROM project WHERE id = $1`, pB.ID); err != nil {
		t.Fatalf("xóa dự án B: %v", err)
	}
	var n int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM label WHERE project_id = $1`, pB.ID).Scan(&n); err != nil {
		t.Fatal(err)
	}
	if n != 0 {
		t.Fatalf("nhãn riêng của dự án đã xóa còn %d", n)
	}

	// Xóa dự án A đang có việc gắn nhãn riêng: cascade task → task_label và project → label
	// phải chạy được cùng nhau; nhãn chung vẫn còn.
	if _, err := pool.Exec(ctx, `DELETE FROM project WHERE id = $1`, pA.ID); err != nil {
		t.Fatalf("xóa dự án A có việc gắn nhãn riêng: %v", err)
	}
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM label WHERE project_id = $1`, pA.ID).Scan(&n); err != nil {
		t.Fatal(err)
	}
	if n != 0 {
		t.Fatalf("nhãn riêng của dự án A còn %d", n)
	}
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM label WHERE id = $1`, shared.ID).Scan(&n); err != nil {
		t.Fatal(err)
	}
	if n != 1 {
		t.Fatal("nhãn chung bị mất khi xóa dự án")
	}
}
