//go:build integration

package postgres

// FK ghép fk_task_assignee_member (migration 20261211201219, quyết định 2026-12-12):
// người nhận việc phải là thành viên của chính dự án chứa công việc. Test cả hai phía:
// giao việc cho người ngoài dự án bị chặn, và gỡ thành viên đang nhận việc trả lỗi
// nghiệp vụ ErrProjectMemberHasTasks (HTTP 409) thay vì lỗi 500.

import (
	"errors"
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
