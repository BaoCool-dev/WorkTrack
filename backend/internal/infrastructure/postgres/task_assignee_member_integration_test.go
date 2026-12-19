//go:build integration

package postgres

// FK ghép fk_task_assignee_member (migration 20261211201219, quyết định 2026-12-12):
// người nhận việc phải là thành viên của chính dự án chứa công việc. Test cả hai phía:
// giao việc cho người ngoài dự án bị chặn, và gỡ thành viên đang nhận việc trả lỗi
// nghiệp vụ ErrProjectMemberHasTasks (HTTP 409) thay vì lỗi 500.

import (
	"errors"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgconn"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/project"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/setting"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/task"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/infrastructure/realtime"
)

func wantFKViolation(t *testing.T, err error, constraint string) {
	t.Helper()
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) || pgErr.Code != "23503" || pgErr.ConstraintName != constraint {
		t.Fatalf("mong đợi vi phạm FK %s, nhận %v", constraint, err)
	}
}

func TestIntegration_TaskAssigneeMustBeMember_CF03_CF06(t *testing.T) {
	pool := newTestPool(t)
	ctx := t.Context()
	users := NewUserRepo(pool)
	mgrID := newIntegrationUser(t, users, "fk-mgr@worktrack.local", domain.RoleManager)
	memberID := newIntegrationUser(t, users, "fk-member@worktrack.local", domain.RoleMember)
	outsiderID := newIntegrationUser(t, users, "fk-outsider@worktrack.local", domain.RoleMember)
	mgr := authz.Principal{UserID: mgrID, Role: domain.RoleManager}

	projects := project.NewService(NewProjectRepo(pool), NewProjectTx(pool))
	settings := setting.NewService(NewSettingRepo(pool))
	taskRepo := NewTaskRepo(pool)
	tasks := task.NewService(taskRepo, NewTaskTx(pool), projects, settings, realtime.NewHub())

	p, err := projects.Create(ctx, mgr, project.Input{Name: "Dự án kiểm thử FK người nhận việc"})
	if err != nil {
		t.Fatal(err)
	}
	if err := projects.AddMember(ctx, mgr, p.ID, memberID); err != nil {
		t.Fatal(err)
	}
	sp := 3
	assigned, err := tasks.Create(ctx, mgr, p.ID, task.Input{Title: "Việc đã giao", StoryPoint: &sp, AssigneeID: &memberID})
	if err != nil {
		t.Fatalf("giao việc cho thành viên phải hợp lệ: %v", err)
	}

	t.Run("ghi_thang_csdl_giao_cho_nguoi_ngoai_du_an_bi_chan", func(t *testing.T) {
		_, err := pool.Exec(ctx, `UPDATE task SET assignee_id = $2 WHERE id = $1`, assigned.ID, outsiderID)
		wantFKViolation(t, err, fkTaskAssigneeMember)
	})

	t.Run("repo_giao_cho_nguoi_ngoai_du_an_tra_ErrInvalidAssignee", func(t *testing.T) {
		err := taskRepo.SetAssignee(ctx, assigned.ID, &outsiderID)
		if !errors.Is(err, domain.ErrInvalidAssignee) {
			t.Fatalf("mong đợi ErrInvalidAssignee, nhận %v", err)
		}
	})

	t.Run("bo_giao_viec_assignee_null_hop_le", func(t *testing.T) {
		draft, err := tasks.Create(ctx, mgr, p.ID, task.Input{Title: "Việc chưa giao", StoryPoint: &sp})
		if err != nil {
			t.Fatalf("việc không có người nhận phải hợp lệ: %v", err)
		}
		if err := taskRepo.SetAssignee(ctx, draft.ID, nil); err != nil {
			t.Fatalf("assignee_id NULL không bị FK kiểm: %v", err)
		}
	})

	// Danh sách thành viên báo trước số việc đang giao: > 0 thì nút "Gỡ" sẽ bị FK chặn.
	t.Run("danh_sach_thanh_vien_bao_so_viec_dang_giao", func(t *testing.T) {
		counts := func() (assignedN, openN int) {
			t.Helper()
			ms, err := projects.ListMembers(ctx, mgr, p.ID)
			if err != nil {
				t.Fatal(err)
			}
			for _, m := range ms {
				if m.UserID == memberID {
					return m.AssignedTaskCount, m.OpenTaskCount
				}
			}
			t.Fatal("không thấy thành viên trong danh sách")
			return 0, 0
		}
		if a, o := counts(); a != 1 || o != 1 {
			t.Fatalf("việc ở cột chưa xong: assigned=%d open=%d, muốn 1/1", a, o)
		}
		// Việc đã xong vẫn bị FK tính (chặn gỡ) nhưng không còn là việc dở.
		if _, err := pool.Exec(ctx, `UPDATE task SET column_id = (
			SELECT id FROM board_column WHERE project_id = $2 AND status_group = 'done' ORDER BY position LIMIT 1)
			WHERE id = $1`, assigned.ID, p.ID); err != nil {
			t.Fatal(err)
		}
		if a, o := counts(); a != 1 || o != 0 {
			t.Fatalf("việc ở cột xong: assigned=%d open=%d, muốn 1/0", a, o)
		}
	})

	t.Run("go_thanh_vien_dang_nhan_viec_tra_ErrProjectMemberHasTasks", func(t *testing.T) {
		err := projects.RemoveMember(ctx, mgr, p.ID, memberID)
		if !errors.Is(err, domain.ErrProjectMemberHasTasks) {
			t.Fatalf("mong đợi ErrProjectMemberHasTasks, nhận %v", err)
		}
	})

	t.Run("chuyen_viec_roi_go_thanh_vien_thanh_cong", func(t *testing.T) {
		if err := taskRepo.SetAssignee(ctx, assigned.ID, nil); err != nil {
			t.Fatal(err)
		}
		if err := projects.RemoveMember(ctx, mgr, p.ID, memberID); err != nil {
			t.Fatalf("gỡ thành viên không còn nhận việc phải thành công: %v", err)
		}
	})

	// Không có luồng xóa dự án trong ứng dụng, nhưng xóa thẳng ở CSDL vẫn phải chạy:
	// cascade project → task và project → project_member không được RESTRICT chặn.
	t.Run("xoa_du_an_con_viec_da_giao_van_cascade", func(t *testing.T) {
		other, err := projects.Create(ctx, mgr, project.Input{Name: "Dự án sẽ xóa"})
		if err != nil {
			t.Fatal(err)
		}
		if _, err := tasks.Create(ctx, mgr, other.ID, task.Input{Title: "Việc giao cho Manager", StoryPoint: &sp, AssigneeID: &mgrID}); err != nil {
			t.Fatal(err)
		}
		if _, err := pool.Exec(ctx, `DELETE FROM project WHERE id = $1`, other.ID); err != nil {
			t.Fatalf("xóa dự án bị chặn: %v", err)
		}
	})
}

// Migration gặp dữ liệu cũ vi phạm (việc giao cho người không còn là thành viên dự án)
// phải DỪNG kèm danh sách vi phạm, không tự sửa dữ liệu. Vì sao không tự sửa: tự thêm
// lại vào project_member sẽ âm thầm cấp lại quyền cho người Manager đã gỡ; tự đặt
// assignee_id = NULL sẽ âm thầm mất thông tin giao việc.
func TestIntegration_TaskAssigneeMemberMigration_HaltsOnViolations(t *testing.T) {
	pool := newTestPool(t)
	ctx := t.Context()
	users := NewUserRepo(pool)
	mgrID := newIntegrationUser(t, users, "fk-mig-mgr@worktrack.local", domain.RoleManager)
	memberID := newIntegrationUser(t, users, "fk-mig-member@worktrack.local", domain.RoleMember)
	mgr := authz.Principal{UserID: mgrID, Role: domain.RoleManager}

	projects := project.NewService(NewProjectRepo(pool), NewProjectTx(pool))
	settings := setting.NewService(NewSettingRepo(pool))
	tasks := task.NewService(NewTaskRepo(pool), NewTaskTx(pool), projects, settings, realtime.NewHub())

	p, err := projects.Create(ctx, mgr, project.Input{Name: "Dự án kiểm thử migration FK"})
	if err != nil {
		t.Fatal(err)
	}
	if err := projects.AddMember(ctx, mgr, p.ID, memberID); err != nil {
		t.Fatal(err)
	}
	sp := 2
	orphan, err := tasks.Create(ctx, mgr, p.ID, task.Input{Title: "Việc của người sẽ bị gỡ", StoryPoint: &sp, AssigneeID: &memberID})
	if err != nil {
		t.Fatal(err)
	}

	// Dựng lại trạng thái trước migration: bỏ FK + index rồi gỡ thành viên
	// (dữ liệu cũ kiểu này từng có thể xảy ra khi chỉ kiểm ở tầng ứng dụng).
	if _, err := pool.Exec(ctx, `DROP INDEX ix_task_project_assignee;
		ALTER TABLE task DROP CONSTRAINT fk_task_assignee_member;`); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `DELETE FROM project_member WHERE project_id = $1 AND user_id = $2`, p.ID, memberID); err != nil {
		t.Fatal(err)
	}

	b, err := os.ReadFile("../../../db/migrations/20261211201219_task_assignee_must_be_member.sql") //nolint:gosec // đường dẫn cố định trong repo
	if err != nil {
		t.Fatal(err)
	}
	up := string(b)
	if i := strings.Index(up, "-- +goose Down"); i >= 0 {
		up = up[:i]
	}

	// Chạy trong transaction như goose.
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	_, err = tx.Exec(ctx, up)
	_ = tx.Rollback(ctx)

	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) || pgErr.Code != "P0001" {
		t.Fatalf("migration phải dừng bằng RAISE EXCEPTION (P0001), nhận %v", err)
	}
	for _, want := range []string{
		"task_id=" + orphan.ID.String(),
		"project_id=" + p.ID.String(),
		"assignee_id=" + memberID.String(),
	} {
		if !strings.Contains(pgErr.Detail, want) {
			t.Errorf("DETAIL thiếu %q, nhận %q", want, pgErr.Detail)
		}
	}

	// Không tự sửa dữ liệu: không thêm lại thành viên, không đổi người nhận việc, chưa có FK.
	var memberRows int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM project_member WHERE project_id = $1 AND user_id = $2`,
		p.ID, memberID).Scan(&memberRows); err != nil {
		t.Fatal(err)
	}
	if memberRows != 0 {
		t.Errorf("migration không được tự thêm lại thành viên đã gỡ")
	}
	var assignee string
	if err := pool.QueryRow(ctx, `SELECT assignee_id::text FROM task WHERE id = $1`, orphan.ID).Scan(&assignee); err != nil {
		t.Fatal(err)
	}
	if assignee != memberID.String() {
		t.Errorf("migration không được đổi người nhận việc, nhận %s", assignee)
	}
	var fkCount int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM pg_constraint WHERE conname = $1
		AND connamespace = current_schema()::regnamespace`, fkTaskAssigneeMember).Scan(&fkCount); err != nil {
		t.Fatal(err)
	}
	if fkCount != 0 {
		t.Errorf("FK không được tạo khi migration đã dừng")
	}
}
