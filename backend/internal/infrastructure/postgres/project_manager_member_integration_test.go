//go:build integration

package postgres

// Hai FK thêm theo quyết định người dùng chốt 2026-12-12 (docs/decisions.md mục A):
//   - fk_project_manager_member (migration 20261211204323): Manager phụ trách phải là
//     thành viên dự án. DEFERRABLE INITIALLY DEFERRED nên lỗi xuất hiện lúc COMMIT.
//   - fk_workflow_transition_role (migration 20261211204324): vai trò trong luật chuyển
//     cột phải có trong bảng role.

import (
	"errors"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgconn"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/project"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// readMigrationUp đọc phần Up của một migration (bỏ phần Down) để chạy lại trong test.
func readMigrationUp(t *testing.T, file string) string {
	t.Helper()
	b, err := os.ReadFile("../../../db/migrations/" + file) //nolint:gosec // đường dẫn cố định trong repo
	if err != nil {
		t.Fatal(err)
	}
	up := string(b)
	if i := strings.Index(up, "-- +goose Down"); i >= 0 {
		up = up[:i]
	}
	return up
}

// readMigrationDown đọc phần Down của một migration.
func readMigrationDown(t *testing.T, file string) string {
	t.Helper()
	b, err := os.ReadFile("../../../db/migrations/" + file) //nolint:gosec // đường dẫn cố định trong repo
	if err != nil {
		t.Fatal(err)
	}
	_, down, ok := strings.Cut(string(b), "-- +goose Down")
	if !ok {
		t.Fatalf("%s không có phần Down", file)
	}
	return down
}

func TestIntegration_ProjectManagerMustBeMember_CF03(t *testing.T) {
	pool := newTestPool(t)
	ctx := t.Context()
	users := NewUserRepo(pool)
	mgrID := newIntegrationUser(t, users, "pm-fk-mgr@worktrack.local", domain.RoleManager)
	mgr := authz.Principal{UserID: mgrID, Role: domain.RoleManager}
	projects := project.NewService(NewProjectRepo(pool), NewProjectTx(pool))

	t.Run("luồng tạo dự án thật vẫn commit được (Manager là thành viên đầu tiên)", func(t *testing.T) {
		if _, err := projects.Create(ctx, mgr, project.Input{Name: "Dự án hợp lệ"}); err != nil {
			t.Fatalf("tạo dự án qua service phải thành công, nhận %v", err)
		}
	})

	t.Run("commit thất bại khi Manager không là thành viên", func(t *testing.T) {
		tx, err := pool.Begin(ctx)
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = tx.Rollback(ctx) }()
		// Câu INSERT chưa lỗi vì FK hoãn tới COMMIT.
		if _, err := tx.Exec(ctx, `INSERT INTO project (name, manager_id, created_by) VALUES ('Thiếu thành viên', $1, $1)`, mgrID); err != nil {
			t.Fatalf("INSERT không được lỗi trước COMMIT (FK DEFERRABLE), nhận %v", err)
		}
		wantFKViolation(t, tx.Commit(ctx), "fk_project_manager_member")
	})

	p, err := projects.Create(ctx, mgr, project.Input{Name: "Dự án để thử gỡ Manager"})
	if err != nil {
		t.Fatal(err)
	}

	t.Run("xóa Manager khỏi project_member thất bại", func(t *testing.T) {
		_, err := pool.Exec(ctx, `DELETE FROM project_member WHERE project_id = $1 AND user_id = $2`, p.ID, mgrID)
		wantFKViolation(t, err, "fk_project_manager_member")

		// Tầng ứng dụng vẫn chặn trước bằng lỗi nghiệp vụ (lớp bảo vệ thứ nhất).
		if err := projects.RemoveMember(ctx, mgr, p.ID, mgrID); !errors.Is(err, domain.ErrCannotRemoveProjectManager) {
			t.Fatalf("mong đợi ErrCannotRemoveProjectManager, nhận %v", err)
		}
	})

	t.Run("xóa cả dự án vẫn được (project_member xóa theo CASCADE)", func(t *testing.T) {
		if _, err := pool.Exec(ctx, `DELETE FROM project WHERE id = $1`, p.ID); err != nil {
			t.Fatalf("xóa dự án phải thành công, nhận %v", err)
		}
	})
}

func TestIntegration_ProjectManagerMemberMigration_HaltsOnViolations(t *testing.T) {
	pool := newTestPool(t)
	ctx := t.Context()
	users := NewUserRepo(pool)
	mgrID := newIntegrationUser(t, users, "pm-mig-mgr@worktrack.local", domain.RoleManager)
	mgr := authz.Principal{UserID: mgrID, Role: domain.RoleManager}
	projects := project.NewService(NewProjectRepo(pool), NewProjectTx(pool))

	p, err := projects.Create(ctx, mgr, project.Input{Name: "Dự án kiểm thử migration Manager"})
	if err != nil {
		t.Fatal(err)
	}

	// Dựng lại dữ liệu cũ vi phạm: bỏ FK rồi gỡ Manager khỏi thành viên.
	if _, err := pool.Exec(ctx, `ALTER TABLE project DROP CONSTRAINT fk_project_manager_member`); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `DELETE FROM project_member WHERE project_id = $1 AND user_id = $2`, p.ID, mgrID); err != nil {
		t.Fatal(err)
	}

	up := readMigrationUp(t, "20261211204323_project_manager_must_be_member.sql")
	tx, err := pool.Begin(ctx) // goose chạy mỗi migration trong một transaction
	if err != nil {
		t.Fatal(err)
	}
	_, err = tx.Exec(ctx, up)
	_ = tx.Rollback(ctx)

	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) || pgErr.Code != "P0001" {
		t.Fatalf("migration phải dừng bằng RAISE EXCEPTION (P0001), nhận %v", err)
	}
	for _, want := range []string{"project_id=" + p.ID.String(), "manager_id=" + mgrID.String()} {
		if !strings.Contains(pgErr.Detail, want) {
			t.Errorf("DETAIL thiếu %q, nhận %q", want, pgErr.Detail)
		}
	}

	// Không tự sửa dữ liệu: không thêm lại Manager vào thành viên, không tạo FK.
	var memberRows, fkRows int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM project_member WHERE project_id = $1 AND user_id = $2`,
		p.ID, mgrID).Scan(&memberRows); err != nil {
		t.Fatal(err)
	}
	if memberRows != 0 {
		t.Errorf("migration không được tự thêm Manager vào thành viên")
	}
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace
		WHERE c.conname = 'fk_project_manager_member' AND n.nspname = current_schema()`).Scan(&fkRows); err != nil {
		t.Fatal(err)
	}
	if fkRows != 0 {
		t.Errorf("FK không được tạo khi migration dừng")
	}
}

func TestIntegration_WorkflowTransitionRoleFK_CF05(t *testing.T) {
	pool := newTestPool(t)
	ctx := t.Context()
	users := NewUserRepo(pool)
	mgrID := newIntegrationUser(t, users, "wt-fk-mgr@worktrack.local", domain.RoleManager)
	mgr := authz.Principal{UserID: mgrID, Role: domain.RoleManager}
	projects := project.NewService(NewProjectRepo(pool), NewProjectTx(pool))

	p, err := projects.Create(ctx, mgr, project.Input{Name: "Dự án kiểm thử FK vai trò"})
	if err != nil {
		t.Fatal(err)
	}
	var fromID, toID string
	if err := pool.QueryRow(ctx, `SELECT
			(SELECT id::text FROM board_column WHERE project_id = $1 ORDER BY position LIMIT 1),
			(SELECT id::text FROM board_column WHERE project_id = $1 ORDER BY position DESC LIMIT 1)`,
		p.ID).Scan(&fromID, &toID); err != nil {
		t.Fatal(err)
	}
	insert := `INSERT INTO workflow_transition (project_id, from_column_id, to_column_id, role) VALUES ($1, $2, $3, $4)`

	t.Run("CHECK luật nghiệp vụ vẫn chặn vai trò có thật nhưng không được kéo thẻ", func(t *testing.T) {
		_, err := pool.Exec(ctx, insert, p.ID, fromID, toID, "admin")
		var pgErr *pgconn.PgError
		if !errors.As(err, &pgErr) || pgErr.Code != "23514" || pgErr.ConstraintName != "ck_workflow_transition_role" {
			t.Fatalf("mong đợi vi phạm CHECK ck_workflow_transition_role, nhận %v", err)
		}
	})

	t.Run("vai trò không có trong bảng role bị FK chặn", func(t *testing.T) {
		// Bỏ CHECK trong schema test để chắc chắn chính FK (không phải CHECK) chặn.
		if _, err := pool.Exec(ctx, `ALTER TABLE workflow_transition DROP CONSTRAINT ck_workflow_transition_role`); err != nil {
			t.Fatal(err)
		}
		_, err := pool.Exec(ctx, insert, p.ID, fromID, toID, "khong_ton_tai")
		wantFKViolation(t, err, "fk_workflow_transition_role")
	})
}
