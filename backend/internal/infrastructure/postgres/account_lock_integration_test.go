//go:build integration

package postgres

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/account"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/infrastructure/realtime"
)

type noopMailer struct{}

func (noopMailer) SendActivation(_ context.Context, _ account.ActivationEmail) error { return nil }

func (noopMailer) SendPasswordReset(_ context.Context, _ account.PasswordResetEmail) error {
	return nil
}

// activeUser tạo tài khoản rồi chuyển sang active (luồng kích hoạt không phải đối tượng test ở đây).
func activeUser(t *testing.T, pool interface {
	Exec(context.Context, string, ...any) (pgconn.CommandTag, error)
}, users *UserRepo, email string, role domain.Role) uuid.UUID {
	t.Helper()
	id := newIntegrationUser(t, users, email, role)
	if _, err := pool.Exec(t.Context(), `UPDATE app_user SET status = 'active', password_hash = 'x', activation_token_hash = NULL, activation_expires_at = NULL WHERE id = $1`, id); err != nil {
		t.Fatal(err)
	}
	return id
}

// Khóa/mở trên Postgres thật: trạng thái đổi, CEO khóa được Admin, Admin không khóa được Admin.
func TestAccountLock_Integration_CF01(t *testing.T) {
	pool := newTestPool(t)
	ctx := t.Context()
	users := NewUserRepo(pool)
	svc := account.NewService(users, NewUserTx(pool), noopMailer{}, realtime.NewHub(), "http://x", time.Now, slog.New(slog.NewTextHandler(io.Discard, nil)))

	ceo := authz.Principal{UserID: activeUser(t, pool, users, "ceo@it.local", domain.RoleCEO), Role: domain.RoleCEO}
	a1 := activeUser(t, pool, users, "a1@it.local", domain.RoleAdmin)
	a2 := activeUser(t, pool, users, "a2@it.local", domain.RoleAdmin)
	mem := activeUser(t, pool, users, "mem@it.local", domain.RoleMember)
	admin := authz.Principal{UserID: a1, Role: domain.RoleAdmin}

	if err := svc.LockUser(ctx, admin, a2); !errors.Is(err, domain.ErrForbidden) {
		t.Fatalf("Admin khóa Admin: err = %v, muốn ErrForbidden", err)
	}
	if err := svc.LockUser(ctx, admin, mem); err != nil {
		t.Fatalf("Admin khóa Member: %v", err)
	}
	if u, _ := users.GetByID(ctx, mem); u.Status != domain.UserStatusDisabled {
		t.Fatalf("status = %q, muốn disabled", u.Status)
	}
	if err := svc.UnlockUser(ctx, admin, mem); err != nil {
		t.Fatalf("Admin mở Member: %v", err)
	}
	if err := svc.LockUser(ctx, ceo, a2); err != nil {
		t.Fatalf("CEO khóa Admin: %v", err)
	}
	if err := svc.LockUser(ctx, ceo, a1); !errors.Is(err, domain.ErrLastActiveAdmin) {
		t.Fatalf("khóa Admin cuối: err = %v, muốn ErrLastActiveAdmin", err)
	}
	if err := svc.UnlockUser(ctx, ceo, a2); err != nil {
		t.Fatalf("CEO mở Admin: %v", err)
	}
}

// Hai CEO khóa hai Admin cuối cùng cùng lúc: khóa hàng FOR UPDATE + đếm trong cùng transaction
// phải tuần tự hóa hai thao tác, đúng một bên thành công, hệ thống còn đúng một Admin active.
func TestAccountLock_ConcurrentLastAdmins_CF01(t *testing.T) {
	pool := newTestPool(t)
	ctx := t.Context()
	users := NewUserRepo(pool)
	svc := account.NewService(users, NewUserTx(pool), noopMailer{}, realtime.NewHub(), "http://x", time.Now, slog.New(slog.NewTextHandler(io.Discard, nil)))

	var nAdmins int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM app_user u JOIN role r ON r.id = u.role_id
		WHERE r.code = 'admin' AND u.status = 'active'`).Scan(&nAdmins); err != nil {
		t.Fatal(err)
	}
	if nAdmins != 0 {
		t.Skipf("schema đã có %d Admin seed, kịch bản cần đúng 2 Admin", nAdmins)
	}
	c1 := authz.Principal{UserID: activeUser(t, pool, users, "c1@it.local", domain.RoleCEO), Role: domain.RoleCEO}
	c2 := authz.Principal{UserID: activeUser(t, pool, users, "c2@it.local", domain.RoleCEO), Role: domain.RoleCEO}
	a1 := activeUser(t, pool, users, "a1@it.local", domain.RoleAdmin)
	a2 := activeUser(t, pool, users, "a2@it.local", domain.RoleAdmin)

	for i := 0; i < 5; i++ { // lặp vài vòng để tăng cơ hội hai transaction chồng nhau
		var wg sync.WaitGroup
		start := make(chan struct{})
		errs := make([]error, 2)
		for j, p := range []struct {
			who    authz.Principal
			target uuid.UUID
		}{{c1, a1}, {c2, a2}} {
			wg.Add(1)
			go func() {
				defer wg.Done()
				<-start
				errs[j] = svc.LockUser(ctx, p.who, p.target)
			}()
		}
		close(start)
		wg.Wait()

		ok, last := 0, 0
		for _, err := range errs {
			switch {
			case err == nil:
				ok++
			case errors.Is(err, domain.ErrLastActiveAdmin):
				last++
			default:
				t.Fatalf("vòng %d: lỗi lạ %v", i, err)
			}
		}
		if ok != 1 || last != 1 {
			t.Fatalf("vòng %d: ok=%d last=%d, muốn đúng 1 thành công 1 bị chặn", i, ok, last)
		}
		// Mở lại để vòng sau bắt đầu với 2 Admin active.
		for _, id := range []uuid.UUID{a1, a2} {
			if u, _ := users.GetByID(ctx, id); u.Status == domain.UserStatusDisabled {
				if err := svc.UnlockUser(ctx, c1, id); err != nil {
					t.Fatal(err)
				}
			}
		}
	}
}

// Khóa có hiệu lực ngay trên Postgres thật: GetAuthState (middleware dùng) thấy disabled ngay sau
// LockUser, kết nối realtime của người bị khóa bị đóng, của người khác vẫn mở.
func TestAccountLock_TakesEffectImmediately_CF01(t *testing.T) {
	pool := newTestPool(t)
	ctx := t.Context()
	users := NewUserRepo(pool)
	hub := realtime.NewHub()
	svc := account.NewService(users, NewUserTx(pool), noopMailer{}, hub, "http://x", time.Now, slog.New(slog.NewTextHandler(io.Discard, nil)))

	admin := authz.Principal{UserID: activeUser(t, pool, users, "imm-a@it.local", domain.RoleAdmin), Role: domain.RoleAdmin}
	mem := activeUser(t, pool, users, "imm-m@it.local", domain.RoleMember)
	other := activeUser(t, pool, users, "imm-o@it.local", domain.RoleMember)

	pid := uuid.New()
	memMsgs, leaveMem := hub.Join(pid, mem, "")
	defer leaveMem()
	otherMsgs, leaveOther := hub.Join(pid, other, "")
	defer leaveOther()

	if err := svc.LockUser(ctx, admin, mem); err != nil {
		t.Fatalf("LockUser: %v", err)
	}
	if st, role, err := users.GetAuthState(ctx, mem); err != nil || st != domain.UserStatusDisabled || role != domain.RoleMember {
		t.Fatalf("GetAuthState(mem) = %q, %q, %v; muốn disabled, member", st, role, err)
	}
	if st, _, err := users.GetAuthState(ctx, other); err != nil || st != domain.UserStatusActive {
		t.Fatalf("GetAuthState(other) = %q, %v; muốn active", st, err)
	}
	if !drainedClosed(memMsgs) {
		t.Error("kênh realtime của người bị khóa chưa bị đóng")
	}
	if drainedClosed(otherMsgs) {
		t.Error("kênh realtime của người khác bị đóng nhầm")
	}
}

// drainedClosed đọc hết tin đang chờ; true nếu kênh đã đóng.
func drainedClosed(ch <-chan []byte) bool {
	for {
		select {
		case _, ok := <-ch:
			if !ok {
				return true
			}
		default:
			return false
		}
	}
}
