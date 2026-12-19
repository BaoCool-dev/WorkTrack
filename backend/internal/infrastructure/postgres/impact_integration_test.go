//go:build integration

package postgres

import (
	"errors"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/account"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/project"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/setting"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// newProjectWithStatus tạo dự án (kèm bảng Kanban mặc định) rồi đặt thẳng trạng thái cần thử.
func newProjectWithStatus(t *testing.T, pool *pgxpool.Pool, mgr authz.Principal, name, status string) uuid.UUID {
	t.Helper()
	svc := project.NewService(NewProjectRepo(pool), NewProjectTx(pool))
	p, err := svc.Create(t.Context(), mgr, project.Input{Name: name})
	if err != nil {
		t.Fatal(err)
	}
	setProjectStatus(t, pool, p.ID, status)
	return p.ID
}

func setProjectStatus(t *testing.T, pool *pgxpool.Pool, id uuid.UUID, status string) {
	t.Helper()
	if _, err := pool.Exec(t.Context(), `UPDATE project SET status = $2 WHERE id = $1`, id, status); err != nil {
		t.Fatal(err)
	}
}

// addTask chèn một công việc vào cột đầu tiên thuộc nhóm trạng thái đã cho.
func addTask(t *testing.T, pool *pgxpool.Pool, projectID, assignee uuid.UUID, group string) {
	t.Helper()
	tag, err := pool.Exec(t.Context(), `
		INSERT INTO task (project_id, column_id, title, assignee_id, created_by)
		SELECT project_id, id, 'Việc thử', $2, $2 FROM board_column
		WHERE project_id = $1 AND status_group = $3 ORDER BY position LIMIT 1`, projectID, assignee, group)
	if err != nil {
		t.Fatal(err)
	}
	if tag.RowsAffected() != 1 {
		t.Fatalf("không có cột nhóm %s", group)
	}
}

func TestUserRepo_GetImpact_CF02(t *testing.T) {
	pool := newTestPool(t)
	ctx := t.Context()
	users := NewUserRepo(pool)
	mgrID := newIntegrationUser(t, users, "impact-mgr@worktrack.local", domain.RoleManager)
	otherID := newIntegrationUser(t, users, "impact-other@worktrack.local", domain.RoleManager)
	idleID := newIntegrationUser(t, users, "impact-idle@worktrack.local", domain.RoleMember)
	mgr := authz.Principal{UserID: mgrID, Role: domain.RoleManager}
	other := authz.Principal{UserID: otherID, Role: domain.RoleManager}

	running := newProjectWithStatus(t, pool, mgr, "Dự án đang chạy", "in_progress")
	completed := newProjectWithStatus(t, pool, mgr, "Dự án đã xong", "completed")
	joined := newProjectWithStatus(t, pool, other, "Dự án người khác", "new")
	projects := project.NewService(NewProjectRepo(pool), NewProjectTx(pool))
	if err := projects.AddMember(ctx, other, joined, mgrID); err != nil {
		t.Fatal(err)
	}

	addTask(t, pool, running, mgrID, "todo")
	addTask(t, pool, running, mgrID, "in_progress")
	addTask(t, pool, running, mgrID, "done")   // đã xong: không đếm
	addTask(t, pool, completed, mgrID, "todo") // dự án đã đóng: không đếm
	addTask(t, pool, joined, otherID, "todo")  // việc của người khác: không đếm

	got, err := users.GetImpact(ctx, mgrID)
	if err != nil {
		t.Fatal(err)
	}
	// Gồm cả dự án đã đóng (A1). So theo mã vì thứ tự tên tiếng Việt phụ thuộc collation của CSDL.
	managed := map[uuid.UUID]account.ProjectRef{}
	for _, p := range got.ManagedProjects {
		managed[p.ID] = p
	}
	if len(got.ManagedProjects) != 2 ||
		managed[running] != (account.ProjectRef{ID: running, Name: "Dự án đang chạy", Status: "in_progress"}) ||
		managed[completed] != (account.ProjectRef{ID: completed, Name: "Dự án đã xong", Status: "completed"}) {
		t.Errorf("managedProjects = %+v", got.ManagedProjects)
	}
	if got.MemberProjectCount != 2 || got.OpenTaskCount != 2 {
		t.Errorf("thành viên %d dự án, %d việc chưa xong; muốn 2 và 2", got.MemberProjectCount, got.OpenTaskCount)
	}

	idle, err := users.GetImpact(ctx, idleID)
	if err != nil || len(idle.ManagedProjects) != 0 || idle.MemberProjectCount != 0 || idle.OpenTaskCount != 0 {
		t.Errorf("người chưa tham gia dự án: %+v, err %v", idle, err)
	}
	if _, err := users.GetImpact(ctx, uuid.New()); !errors.Is(err, domain.ErrUserNotFound) {
		t.Errorf("người không tồn tại: %v", err)
	}
}

func TestSettingService_LockedByRunningProjects_B1(t *testing.T) {
	pool := newTestPool(t)
	ctx := t.Context()
	users := NewUserRepo(pool)
	mgr := authz.Principal{UserID: newIntegrationUser(t, users, "setting-mgr@worktrack.local", domain.RoleManager), Role: domain.RoleManager}
	admin := authz.Principal{UserID: newIntegrationUser(t, users, "setting-admin@worktrack.local", domain.RoleAdmin), Role: domain.RoleAdmin}
	svc := setting.NewService(NewSettingRepo(pool))
	id := newProjectWithStatus(t, pool, mgr, "Dự án thử hệ số", "new")

	cur, err := svc.Get(ctx, admin)
	if err != nil {
		t.Fatal(err)
	}
	hours := cur.HoursPerStoryPoint
	tests := []struct {
		status string
		locked bool
	}{
		{"new", false}, {"in_progress", true}, {"paused", true}, {"completed", false}, {"cancelled", false},
	}
	for _, tt := range tests {
		t.Run(tt.status, func(t *testing.T) {
			setProjectStatus(t, pool, id, tt.status)
			if _, err := svc.Update(ctx, admin, hours); err != nil {
				t.Fatalf("gửi đúng giá trị cũ: %v", err)
			}
			_, err := svc.Update(ctx, admin, hours+1)
			if tt.locked {
				if !errors.Is(err, domain.ErrSettingProjectsRunning) {
					t.Fatalf("err = %v, muốn ErrSettingProjectsRunning", err)
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			hours++
		})
	}
}
