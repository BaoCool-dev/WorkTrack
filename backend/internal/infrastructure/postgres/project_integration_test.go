//go:build integration

package postgres

import (
	"errors"
	"fmt"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/account"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/project"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

func newIntegrationUser(t *testing.T, users *UserRepo, email string, role domain.Role) uuid.UUID {
	t.Helper()
	id, err := users.Create(t.Context(), account.NewUser{
		Email: email, FullName: email, Role: role,
		ActivationTokenHash: []byte(email), ActivationExpiresAt: time.Now().Add(time.Hour),
	})
	if err != nil {
		t.Fatal(err)
	}
	return id
}

// Tên tiếng Việt gõ dạng tổ hợp (NFD) và dạng dựng sẵn (NFC) phải bị coi là trùng
// với ràng buộc lower(name) của CSDL — nhờ service chuẩn hóa NFC trước khi ghi.
func TestProjectRepo_NameNFCDuplicate_CF03(t *testing.T) {
	pool := newTestPool(t)
	ctx := t.Context()
	mgrID := newIntegrationUser(t, NewUserRepo(pool), "mgr-nfc@worktrack.local", domain.RoleManager)
	svc := project.NewService(NewProjectRepo(pool), NewProjectTx(pool))
	mgr := authz.Principal{UserID: mgrID, Role: domain.RoleManager}

	p, err := svc.Create(ctx, mgr, project.Input{Name: "Dự án A"})
	if err != nil {
		t.Fatalf("tạo dự án dạng dựng sẵn: %v", err)
	}
	if _, err := svc.Create(ctx, mgr, project.Input{Name: "Dự án A"}); !errors.Is(err, domain.ErrProjectNameTaken) {
		t.Fatalf("trùng tên dự án dạng tổ hợp NFD: %v", err)
	}
	if _, err := svc.AddColumn(ctx, mgr, p.ID, "Chờ duyệt", "in_progress"); err != nil {
		t.Fatalf("thêm cột dạng dựng sẵn: %v", err)
	}
	if _, err := svc.AddColumn(ctx, mgr, p.ID, "Chờ duyệt", "in_progress"); !errors.Is(err, domain.ErrColumnNameTaken) {
		t.Fatalf("trùng tên cột dạng tổ hợp NFD: %v", err)
	}
}

// A1: chuyển người phụ trách trên Postgres thật, gồm khóa ngoại fk_project_manager_member lúc COMMIT.
func TestProjectRepo_TransferManager_CF03(t *testing.T) {
	pool := newTestPool(t)
	ctx := t.Context()
	users := NewUserRepo(pool)
	oldID := newIntegrationUser(t, users, "transfer-old@worktrack.local", domain.RoleManager)
	newID := newIntegrationUser(t, users, "transfer-new@worktrack.local", domain.RoleManager)
	admin := authz.Principal{UserID: newIntegrationUser(t, users, "transfer-admin@worktrack.local", domain.RoleAdmin), Role: domain.RoleAdmin}
	svc := project.NewService(NewProjectRepo(pool), NewProjectTx(pool))
	p, err := svc.Create(ctx, authz.Principal{UserID: oldID, Role: domain.RoleManager}, project.Input{Name: "Dự án chuyển giao"})
	if err != nil {
		t.Fatal(err)
	}

	// Người nhận còn chờ kích hoạt: từ chối, không để lại thành viên thừa.
	if _, err := svc.TransferManager(ctx, admin, p.ID, newID); !errors.Is(err, domain.ErrInvalidProjectManager) {
		t.Fatalf("người nhận chờ kích hoạt: %v", err)
	}
	if ok, err := NewProjectRepo(pool).IsMember(ctx, p.ID, newID); err != nil || ok {
		t.Fatalf("bị từ chối thì không được thêm thành viên: %v, %v", ok, err)
	}

	if _, err := pool.Exec(ctx, `UPDATE app_user SET status = 'active', password_hash = 'x' WHERE id = $1`, newID); err != nil {
		t.Fatal(err)
	}
	setProjectStatus(t, pool, p.ID, "completed") // dự án đã đóng vẫn chuyển được
	got, err := svc.TransferManager(ctx, admin, p.ID, newID)
	if err != nil {
		t.Fatal(err)
	}
	if got.ManagerID != newID || got.ManagerName != "transfer-new@worktrack.local" || got.MemberCount != 2 || got.Status != "completed" {
		t.Errorf("dự án trả về = %+v", got)
	}
	// Đọc lại ngoài transaction để chắc đã COMMIT; người cũ vẫn là thành viên.
	repo := NewProjectRepo(pool)
	if saved, err := repo.Get(ctx, p.ID); err != nil || saved.ManagerID != newID {
		t.Errorf("sau commit: %+v, %v", saved, err)
	}
	if ok, err := repo.IsMember(ctx, p.ID, oldID); err != nil || !ok {
		t.Errorf("người cũ phải còn là thành viên: %v, %v", ok, err)
	}
	var logs int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM activity_log WHERE project_id = $1 AND actor_id = $2
		AND action = 'update' AND entity_type = 'project' AND detail LIKE '%chuyển người phụ trách%'`, p.ID, admin.UserID).Scan(&logs); err != nil || logs != 1 {
		t.Errorf("nhật ký = %d dòng, %v", logs, err)
	}

	if _, err := svc.TransferManager(ctx, admin, p.ID, newID); !errors.Is(err, domain.ErrProjectManagerSame) {
		t.Errorf("chuyển cho chính người đang phụ trách: %v", err)
	}
	if err := repo.UpdateManager(ctx, uuid.New(), newID); !errors.Is(err, domain.ErrProjectNotFound) {
		t.Errorf("dự án không tồn tại: %v", err)
	}
}

// Người nhận bị khóa hoặc đổi vai trò (chưa commit) đúng lúc đang chuyển: lệnh chuyển phải chờ rồi xét
// theo trạng thái mới, không để dự án rơi vào tay người vừa mất quyền.
func TestProjectRepo_TransferManager_RecipientChangedConcurrently_CF03(t *testing.T) {
	pool := newTestPool(t)
	ctx := t.Context()
	users := NewUserRepo(pool)
	svc := project.NewService(NewProjectRepo(pool), NewProjectTx(pool))
	owner := authz.Principal{UserID: activeUser(t, pool, users, "race-owner@it.local", domain.RoleManager), Role: domain.RoleManager}
	admin := authz.Principal{UserID: activeUser(t, pool, users, "race-admin@it.local", domain.RoleAdmin), Role: domain.RoleAdmin}
	const setRole = `UPDATE app_user SET role_id = (SELECT id FROM role WHERE code = '%s') WHERE id = $1`

	cases := []struct {
		name, email string
		role        domain.Role
		change      string
		want        error
	}{
		{"bị khóa", "race-1@it.local", domain.RoleManager, `UPDATE app_user SET status = 'disabled' WHERE id = $1`, domain.ErrInvalidProjectManager},
		{"bị hạ vai trò", "race-2@it.local", domain.RoleManager, fmt.Sprintf(setRole, "member"), domain.ErrInvalidProjectManager},
		{"vừa được nâng quyền", "race-3@it.local", domain.RoleMember, fmt.Sprintf(setRole, "manager"), nil},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			to := activeUser(t, pool, users, tc.email, tc.role)
			p, err := svc.Create(ctx, owner, project.Input{Name: "Dự án " + tc.name})
			if err != nil {
				t.Fatal(err)
			}
			tx, err := pool.Begin(ctx)
			if err != nil {
				t.Fatal(err)
			}
			defer func() { _ = tx.Rollback(ctx) }()
			var pid int32
			if err := tx.QueryRow(ctx, `SELECT pg_backend_pid()`).Scan(&pid); err != nil {
				t.Fatal(err)
			}
			if _, err := tx.Exec(ctx, tc.change, to); err != nil {
				t.Fatal(err)
			}

			done := make(chan error, 1)
			go func() {
				_, err := svc.TransferManager(ctx, admin, p.ID, to)
				done <- err
			}()
			// Chỉ commit khi lệnh chuyển thật sự đang chờ khóa của transaction này.
			deadline := time.Now().Add(5 * time.Second)
			for waiting := 0; waiting == 0; {
				select {
				case err := <-done:
					t.Fatalf("lệnh chuyển không chờ người nhận: %v", err)
				case <-time.After(10 * time.Millisecond):
				}
				if time.Now().After(deadline) {
					t.Fatal("quá 5 giây mà lệnh chuyển chưa chờ khóa")
				}
				if err := pool.QueryRow(ctx, `SELECT count(*) FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))`, pid).Scan(&waiting); err != nil {
					t.Fatal(err)
				}
			}
			if err := tx.Commit(ctx); err != nil {
				t.Fatal(err)
			}
			if err := <-done; !errors.Is(err, tc.want) {
				t.Fatalf("lỗi = %v, muốn %v", err, tc.want)
			}
			wantManager := owner.UserID
			if tc.want == nil {
				wantManager = to
			}
			if saved, err := NewProjectRepo(pool).Get(ctx, p.ID); err != nil || saved.ManagerID != wantManager {
				t.Fatalf("người phụ trách sau commit: %+v, %v", saved, err)
			}
		})
	}
}

// Chiều ngược lại: đã đọc người nhận thì lệnh khóa tài khoản/đổi vai trò (FOR UPDATE) phải chờ.
func TestProjectRepo_TransferManager_RecipientLocked_CF03(t *testing.T) {
	pool := newTestPool(t)
	ctx := t.Context()
	id := activeUser(t, pool, NewUserRepo(pool), "share@it.local", domain.RoleManager)
	err := NewProjectTx(pool).InTx(ctx, func(st project.Store) error {
		c, err := st.GetCandidateForShare(ctx, id)
		if err != nil {
			return err
		}
		if c.UserID != id || c.Role != domain.RoleManager || c.Status != domain.UserStatusActive {
			t.Errorf("người nhận = %+v", c)
		}
		var pgErr *pgconn.PgError
		if _, err := pool.Exec(ctx, `SELECT 1 FROM app_user WHERE id = $1 FOR UPDATE NOWAIT`, id); !errors.As(err, &pgErr) || pgErr.Code != "55P03" {
			t.Errorf("muốn lock_not_available (55P03), nhận %v", err)
		}
		if _, err := st.GetCandidateForShare(ctx, uuid.New()); !errors.Is(err, domain.ErrUserNotFound) {
			t.Errorf("không tồn tại: %v", err)
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}

// Chạy Service thật trên Postgres: transaction, ràng buộc DEFERRABLE vị trí cột, cascade luật chuyển.
func TestProjectRepo_ServiceFlow_CF03(t *testing.T) {
	pool := newTestPool(t)
	ctx := t.Context()
	users := NewUserRepo(pool)
	mgrID := newIntegrationUser(t, users, "mgr@worktrack.local", domain.RoleManager)
	memID := newIntegrationUser(t, users, "mem@worktrack.local", domain.RoleMember)
	adminID := newIntegrationUser(t, users, "admin@worktrack.local", domain.RoleAdmin)

	svc := project.NewService(NewProjectRepo(pool), NewProjectTx(pool))
	mgr := authz.Principal{UserID: mgrID, Role: domain.RoleManager}
	mem := authz.Principal{UserID: memID, Role: domain.RoleMember}
	ceo := authz.Principal{UserID: uuid.New(), Role: domain.RoleCEO}

	start := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)
	p, err := svc.Create(ctx, mgr, project.Input{Name: "Cổng thông tin", StartDate: &start})
	if err != nil {
		t.Fatal(err)
	}
	if p.Status != domain.ProjectNew || p.StartDate == nil || !p.StartDate.Equal(start) || p.MemberCount != 1 {
		t.Fatalf("dự án vừa tạo sai: %+v", p)
	}
	if _, err := svc.Create(ctx, mgr, project.Input{Name: "cổng thông tin"}); !errors.Is(err, domain.ErrProjectNameTaken) {
		t.Fatalf("trùng tên không phân biệt hoa thường: %v", err)
	}

	b, err := svc.GetBoard(ctx, mgr, p.ID)
	if err != nil {
		t.Fatal(err)
	}
	if len(b.Columns) != 5 || len(b.Transitions) == 0 {
		t.Fatalf("bảng mặc định: %d cột, %d luật", len(b.Columns), len(b.Transitions))
	}

	// Member chưa là thành viên → không thấy (404); CEO thấy tất cả.
	if _, err := svc.Get(ctx, mem, p.ID); !errors.Is(err, domain.ErrProjectNotFound) {
		t.Fatalf("member ngoài dự án: %v", err)
	}
	if page, err := svc.List(ctx, ceo, project.ListInput{}, domain.PageRequest{Page: 1, PageSize: 20}); err != nil || page.Total != 1 {
		t.Fatalf("CEO list: %+v %v", page, err)
	}
	if err := svc.AddMember(ctx, mgr, p.ID, adminID); !errors.Is(err, domain.ErrInvalidProjectMember) {
		t.Fatalf("thêm Admin vào dự án: %v", err)
	}
	if err := svc.AddMember(ctx, mgr, p.ID, memID); err != nil {
		t.Fatal(err)
	}
	if err := svc.AddMember(ctx, mgr, p.ID, memID); err != nil {
		t.Fatalf("thêm lại phải idempotent: %v", err)
	}
	if page, err := svc.List(ctx, mem, project.ListInput{Search: "thông"}, domain.PageRequest{Page: 1, PageSize: 20}); err != nil || page.Total != 1 {
		t.Fatalf("member list sau khi thêm: %+v %v", page, err)
	}

	// Đảo ngược thứ tự cột: chỉ chạy được nhờ ràng buộc vị trí DEFERRABLE.
	ids := make([]uuid.UUID, len(b.Columns))
	for i, c := range b.Columns {
		ids[len(ids)-1-i] = c.ID
	}
	b, err = svc.ReorderColumns(ctx, mgr, p.ID, ids)
	if err != nil {
		t.Fatalf("sắp xếp cột: %v", err)
	}
	for i, c := range b.Columns {
		if c.ID != ids[i] || c.Position != i {
			t.Fatalf("vị trí sau sắp xếp sai tại %d: %+v", i, c)
		}
	}

	// Xóa cột: luật liên quan biến mất (cascade), vị trí đánh lại liên tục.
	victim := b.Columns[1]
	if victim.StatusGroup == domain.GroupDone {
		victim = b.Columns[2]
	}
	b, err = svc.DeleteColumn(ctx, mgr, p.ID, victim.ID)
	if err != nil {
		t.Fatalf("xóa cột: %v", err)
	}
	for i, c := range b.Columns {
		if c.Position != i {
			t.Fatalf("vị trí sau xóa không liên tục: %+v", b.Columns)
		}
	}
	for _, tr := range b.Transitions {
		if tr.FromColumnID == victim.ID || tr.ToColumnID == victim.ID {
			t.Fatal("luật chuyển của cột đã xóa vẫn còn")
		}
	}
	if _, err := svc.AddColumn(ctx, mgr, p.ID, b.Columns[0].Name, "todo"); !errors.Is(err, domain.ErrColumnNameTaken) {
		t.Fatalf("trùng tên cột: %v", err)
	}

	// Lỗi giữa transaction → rollback (luật chuyển tham chiếu cột lạ).
	before := len(b.Transitions)
	bad := []domain.Transition{{FromColumnID: b.Columns[0].ID, ToColumnID: uuid.New(), Role: domain.TransitionManager}}
	if _, err := svc.ReplaceTransitions(ctx, mgr, p.ID, bad); err == nil {
		t.Fatal("luật chuyển tới cột lạ phải bị từ chối")
	}
	if b2, _ := svc.GetBoard(ctx, mgr, p.ID); len(b2.Transitions) != before {
		t.Fatalf("không rollback: %d → %d luật", before, len(b2.Transitions))
	}

	// IDOR qua SQL thật: mã cột của dự án A gọi trên đường dẫn dự án B → không tìm thấy, A không đổi.
	p2, err := svc.Create(ctx, mgr, project.Input{Name: "Dự án thứ hai"})
	if err != nil {
		t.Fatal(err)
	}
	colA := b.Columns[0]
	if _, err := svc.UpdateColumn(ctx, mgr, p2.ID, colA.ID, "Bị đổi", "todo"); !errors.Is(err, domain.ErrColumnNotFound) {
		t.Fatalf("sửa cột dự án khác: %v", err)
	}
	if _, err := svc.DeleteColumn(ctx, mgr, p2.ID, colA.ID); !errors.Is(err, domain.ErrColumnNotFound) {
		t.Fatalf("xóa cột dự án khác: %v", err)
	}
	if b3, _ := svc.GetBoard(ctx, mgr, p.ID); b3.Columns[0].Name != colA.Name {
		t.Fatal("cột dự án A bị thay đổi qua dự án B")
	}

	if err := svc.RemoveMember(ctx, mgr, p.ID, mgrID); !errors.Is(err, domain.ErrCannotRemoveProjectManager) {
		t.Fatalf("bỏ Manager phụ trách: %v", err)
	}
	if err := svc.RemoveMember(ctx, mgr, p.ID, memID); err != nil {
		t.Fatal(err)
	}
}
