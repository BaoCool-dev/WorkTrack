//go:build integration

package postgres

import (
	"context"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/bcrypt"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/account"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/auth"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/infrastructure/realtime"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/infrastructure/security"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/transport/httpapi"
)

const sessionTestPassword = "matkhau123"

// authEnv: router HTTP thật nối với Postgres thật (auth, khóa tài khoản, middleware đọc CSDL).
type authEnv struct {
	pool  *pgxpool.Pool
	srv   *httptest.Server
	users *UserRepo
	acc   *account.Service
	jwt   *security.JWT
	mail  *captureMailer
}

// captureMailer giữ email đặt lại mật khẩu cuối cùng; err khác nil thì giả lập máy chủ thư hỏng.
type captureMailer struct {
	noopMailer
	last account.PasswordResetEmail
	err  error
}

func (m *captureMailer) SendPasswordReset(_ context.Context, e account.PasswordResetEmail) error {
	m.last = e
	return m.err
}

func newAuthEnv(t *testing.T) authEnv {
	t.Helper()
	pool := newTestPool(t)
	users := NewUserRepo(pool)
	jwt, err := security.NewJWT([]byte("integration-secret-at-least-32-bytes!!"), 15*time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	mail := &captureMailer{}
	// slog.Default() như main.go, để captureLogs bắt được cả log của use case.
	acc := account.NewService(users, NewUserTx(pool), mail, realtime.NewHub(), "http://x", time.Now, slog.Default())
	srv := httptest.NewServer(httpapi.NewRouter(httpapi.Deps{
		DB:         pool,
		Auth:       auth.NewService(users, NewRefreshTokenRepo(pool), security.NewBcryptHasher(bcrypt.MinCost), jwt, time.Now),
		Accounts:   acc,
		Tokens:     jwt,
		UserStatus: users,
	}))
	t.Cleanup(srv.Close)
	return authEnv{pool: pool, srv: srv, users: users, acc: acc, jwt: jwt, mail: mail}
}

// userWithPassword tạo tài khoản active có mật khẩu thật để đăng nhập qua API.
func (e authEnv) userWithPassword(t *testing.T, email string, role domain.Role) uuid.UUID {
	t.Helper()
	id := activeUser(t, e.pool, e.users, email, role)
	hash, err := bcrypt.GenerateFromPassword([]byte(sessionTestPassword), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := e.pool.Exec(t.Context(), `UPDATE app_user SET password_hash = $2 WHERE id = $1`, id, string(hash)); err != nil {
		t.Fatal(err)
	}
	return id
}

func (e authEnv) post(t *testing.T, path, body string, cookies []*http.Cookie) *http.Response {
	t.Helper()
	req, err := http.NewRequestWithContext(t.Context(), http.MethodPost, e.srv.URL+path, strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	for _, c := range cookies {
		req.AddCookie(c)
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = res.Body.Close() })
	return res
}

func (e authEnv) login(t *testing.T, email string) *http.Response {
	return e.post(t, "/api/v1/auth/login", `{"email":"`+email+`","password":"`+sessionTestPassword+`"}`, nil)
}

func bodyOf(t *testing.T, res *http.Response) string {
	t.Helper()
	b, err := io.ReadAll(res.Body)
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

// CF-01 (N2): sau khi khóa, refresh token cũ bị từ chối và đăng nhập lại bị 403 AUTH_ACCOUNT_DISABLED.
func TestAccountLock_RefreshAndLoginRejected_CF01(t *testing.T) {
	e := newAuthEnv(t)
	admin := authz.Principal{UserID: e.userWithPassword(t, "lk-a@it.local", domain.RoleAdmin), Role: domain.RoleAdmin}
	mem := e.userWithPassword(t, "lk-m@it.local", domain.RoleMember)

	res := e.login(t, "lk-m@it.local")
	if res.StatusCode != http.StatusOK {
		t.Fatalf("đăng nhập trước khi khóa: %d %s", res.StatusCode, bodyOf(t, res))
	}
	cookies := res.Cookies()
	if len(cookies) == 0 {
		t.Fatal("đăng nhập không trả cookie refresh")
	}

	if err := e.acc.LockUser(t.Context(), admin, mem); err != nil {
		t.Fatalf("LockUser: %v", err)
	}

	if res := e.post(t, "/api/v1/auth/refresh", "", cookies); res.StatusCode != http.StatusUnauthorized {
		t.Fatalf("refresh sau khi khóa: %d %s; muốn 401", res.StatusCode, bodyOf(t, res))
	}
	res = e.login(t, "lk-m@it.local")
	if body := bodyOf(t, res); res.StatusCode != http.StatusForbidden || !strings.Contains(body, `"AUTH_ACCOUNT_DISABLED"`) {
		t.Fatalf("đăng nhập sau khi khóa: %d %s; muốn 403 AUTH_ACCOUNT_DISABLED", res.StatusCode, body)
	}
}

// CF-01 (N1): Admin bị hạ xuống Member trong CSDL; access token cũ (JWT vẫn ghi admin)
// gọi API chỉ Admin → 403, vì middleware dùng vai trò đọc từ CSDL.
func TestRoleChange_OldTokenLosesAdmin_CF01(t *testing.T) {
	e := newAuthEnv(t)
	id := e.userWithPassword(t, "dm-a@it.local", domain.RoleAdmin)
	token, _, err := e.jwt.Issue(authz.Principal{UserID: id, Role: domain.RoleAdmin}, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	get := func() int {
		req, _ := http.NewRequestWithContext(t.Context(), http.MethodGet, e.srv.URL+"/api/v1/users", nil)
		req.Header.Set("Authorization", "Bearer "+token)
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		_ = res.Body.Close()
		return res.StatusCode
	}
	if code := get(); code != http.StatusOK {
		t.Fatalf("trước khi hạ: %d; muốn 200", code)
	}
	if _, err := e.pool.Exec(t.Context(), `UPDATE app_user SET role_id = (SELECT id FROM role WHERE code = 'member') WHERE id = $1`, id); err != nil {
		t.Fatal(err)
	}
	if code := get(); code != http.StatusForbidden {
		t.Fatalf("sau khi hạ, token cũ: %d; muốn 403", code)
	}
}
