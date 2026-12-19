//go:build integration

package postgres

import (
	"bytes"
	"encoding/hex"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/account"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/securetoken"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

const newTestPassword = "matkhaumoi9"

// giveToken gắn token 72 giờ cho tài khoản active (QUYEN-1) và trả chuỗi thô như trong link.
func (e authEnv) giveToken(t *testing.T, id uuid.UUID) string {
	t.Helper()
	raw, hash, err := securetoken.New()
	if err != nil {
		t.Fatal(err)
	}
	if _, err := e.pool.Exec(t.Context(),
		`UPDATE app_user SET activation_token_hash = $2, activation_expires_at = $3 WHERE id = $1`,
		id, hash, time.Now().Add(domain.ActivationTokenTTL)); err != nil {
		t.Fatal(err)
	}
	return raw
}

func (e authEnv) useLink(t *testing.T, raw, password string) *http.Response {
	t.Helper()
	return e.post(t, "/api/v1/auth/activation", `{"token":"`+raw+`","password":"`+password+`"}`, nil)
}

func (e authEnv) loginWith(t *testing.T, email, password string) int {
	t.Helper()
	return e.post(t, "/api/v1/auth/login", `{"email":"`+email+`","password":"`+password+`"}`, nil).StatusCode
}

func (e authEnv) passwordHash(t *testing.T, id uuid.UUID) string {
	t.Helper()
	u, err := e.users.GetByID(t.Context(), id)
	if err != nil {
		t.Fatal(err)
	}
	return u.PasswordHash
}

// CF-01 (QUYEN-1): đặt lại mật khẩu xong thì mọi phiên cũ của người đó hết hiệu lực, người khác không ảnh hưởng.
func TestPasswordReset_RevokesSessions_CF01(t *testing.T) {
	e := newAuthEnv(t)
	id := e.userWithPassword(t, "pr-m@it.local", domain.RoleMember)
	e.userWithPassword(t, "pr-o@it.local", domain.RoleMember)
	deviceA, deviceB := e.login(t, "pr-m@it.local").Cookies(), e.login(t, "pr-m@it.local").Cookies()
	other := e.login(t, "pr-o@it.local").Cookies()
	// Đang bị khóa 15 phút do nhập sai (B8): đặt lại mật khẩu phải gỡ luôn.
	if _, err := e.pool.Exec(t.Context(), `UPDATE app_user SET locked_until = now() + interval '10 minutes' WHERE id = $1`, id); err != nil {
		t.Fatal(err)
	}
	raw := e.giveToken(t, id)

	res := e.post(t, "/api/v1/auth/activation/verify", `{"token":"`+raw+`"}`, nil)
	if body := bodyOf(t, res); res.StatusCode != http.StatusOK || !strings.Contains(body, `"purpose":"password_reset"`) {
		t.Fatalf("verify: %d %s", res.StatusCode, body)
	}
	if res := e.useLink(t, raw, newTestPassword); res.StatusCode != http.StatusNoContent {
		t.Fatalf("đặt lại: %d %s", res.StatusCode, bodyOf(t, res))
	}

	for name, c := range map[string][]*http.Cookie{"A": deviceA, "B": deviceB} {
		if res := e.post(t, "/api/v1/auth/refresh", "", c); res.StatusCode != http.StatusUnauthorized {
			t.Errorf("phiên cũ %s: %d, muốn 401", name, res.StatusCode)
		}
	}
	if res := e.post(t, "/api/v1/auth/refresh", "", other); res.StatusCode != http.StatusOK {
		t.Errorf("phiên của người khác: %d, muốn 200", res.StatusCode)
	}
	if code := e.loginWith(t, "pr-m@it.local", sessionTestPassword); code != http.StatusUnauthorized {
		t.Errorf("mật khẩu cũ: %d, muốn 401", code)
	}
	if code := e.loginWith(t, "pr-m@it.local", newTestPassword); code != http.StatusOK {
		t.Errorf("mật khẩu mới: %d, muốn 200", code)
	}
	if res := e.useLink(t, raw, "matkhaukhac8"); res.StatusCode != http.StatusBadRequest {
		t.Errorf("dùng lại link: %d, muốn 400", res.StatusCode)
	}
}

// CF-01 (QUYEN-1): khóa tài khoản hủy link đang chờ; mở khóa lại thì link cũ vẫn không dùng được.
func TestPasswordReset_LockCancelsLink_CF01(t *testing.T) {
	e := newAuthEnv(t)
	admin := authz.Principal{UserID: e.userWithPassword(t, "lc-a@it.local", domain.RoleAdmin), Role: domain.RoleAdmin}
	id := e.userWithPassword(t, "lc-m@it.local", domain.RoleMember)
	raw := e.giveToken(t, id)

	if err := e.acc.LockUser(t.Context(), admin, id); err != nil {
		t.Fatal(err)
	}
	if res := e.useLink(t, raw, newTestPassword); res.StatusCode != http.StatusBadRequest {
		t.Errorf("đang khóa: %d, muốn 400", res.StatusCode)
	}
	if err := e.acc.UnlockUser(t.Context(), admin, id); err != nil {
		t.Fatal(err)
	}
	if res := e.useLink(t, raw, newTestPassword); res.StatusCode != http.StatusBadRequest {
		t.Errorf("sau mở khóa: %d, muốn 400", res.StatusCode)
	}
	if code := e.loginWith(t, "lc-m@it.local", sessionTestPassword); code != http.StatusOK {
		t.Errorf("mật khẩu phải giữ nguyên: %d, muốn 200", code)
	}
}

// CF-01 (QUYEN-1): token gắn đúng một người. Token kích hoạt của tài khoản pending không đụng được
// mật khẩu của tài khoản active khác.
func TestPasswordReset_PendingTokenCannotResetOther_CF01(t *testing.T) {
	e := newAuthEnv(t)
	victim := e.userWithPassword(t, "bt-v@it.local", domain.RoleAdmin)
	victimRaw := e.giveToken(t, victim) // nạn nhân cũng đang có link chờ: hai token không lẫn nhau
	before := e.passwordHash(t, victim)
	raw, hash, _ := securetoken.New()
	pending, err := e.users.Create(t.Context(), account.NewUser{
		Email: "bt-p@it.local", FullName: "Người Chờ", Role: domain.RoleMember,
		ActivationTokenHash: hash, ActivationExpiresAt: time.Now().Add(domain.ActivationTokenTTL),
	})
	if err != nil {
		t.Fatal(err)
	}

	// Gọi thẳng kho dữ liệu: câu SQL tự chặn, không chỉ dựa vào use case.
	if err := e.users.ResetPassword(t.Context(), victim, hash, "hash-gia", time.Now()); !errors.Is(err, domain.ErrActivationTokenInvalid) {
		t.Errorf("token người pending + id nạn nhân: %v", err)
	}
	if err := e.users.ResetPassword(t.Context(), pending, hash, "hash-gia", time.Now()); !errors.Is(err, domain.ErrActivationTokenInvalid) {
		t.Errorf("đặt lại mật khẩu cho tài khoản pending: %v", err)
	}

	if res := e.useLink(t, raw, newTestPassword); res.StatusCode != http.StatusNoContent {
		t.Fatalf("kích hoạt chính mình: %d", res.StatusCode)
	}
	if e.passwordHash(t, victim) != before {
		t.Fatal("token của người pending đã đổi mật khẩu người khác")
	}
	if u, _ := e.users.GetByID(t.Context(), pending); u.Status != domain.UserStatusActive {
		t.Fatalf("người pending: %s, muốn active", u.Status)
	}
	if code := e.loginWith(t, "bt-v@it.local", newTestPassword); code != http.StatusUnauthorized {
		t.Errorf("đăng nhập nạn nhân bằng mật khẩu mới: %d, muốn 401", code)
	}
	if code := e.loginWith(t, "bt-v@it.local", sessionTestPassword); code != http.StatusOK {
		t.Errorf("nạn nhân vẫn dùng mật khẩu cũ: %d, muốn 200", code)
	}
	if res := e.post(t, "/api/v1/auth/activation/verify", `{"token":"`+victimRaw+`"}`, nil); res.StatusCode != http.StatusOK {
		t.Errorf("link của nạn nhân phải còn nguyên: %d", res.StatusCode)
	}
}

// syncBuffer: server ghi log ở goroutine khác với test.
type syncBuffer struct {
	mu sync.Mutex
	b  bytes.Buffer
}

func (s *syncBuffer) Write(p []byte) (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.b.Write(p)
}

func (s *syncBuffer) String() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.b.String()
}

// captureLogs chuyển log mặc định (mức DEBUG) vào bộ đệm trong lúc test chạy.
func captureLogs(t *testing.T) *syncBuffer {
	t.Helper()
	buf, old := &syncBuffer{}, slog.Default()
	slog.SetDefault(slog.New(slog.NewJSONHandler(buf, &slog.HandlerOptions{Level: slog.LevelDebug})))
	t.Cleanup(func() { slog.SetDefault(old) })
	return buf
}

// assertNoSecrets: log máy chủ và activity_log không chứa token, hash token, link hay mật khẩu.
func (e authEnv) assertNoSecrets(t *testing.T, logs, raw string, passwords ...string) {
	t.Helper()
	var activity string
	if err := e.pool.QueryRow(t.Context(), `SELECT coalesce(string_agg(a::text, E'\n'), '') FROM activity_log a`).Scan(&activity); err != nil {
		t.Fatal(err)
	}
	secrets := append([]string{raw, hex.EncodeToString(securetoken.Hash(raw)), "/activate", "token="}, passwords...)
	for where, text := range map[string]string{"log máy chủ": logs, "activity_log": activity} {
		for _, s := range secrets {
			if strings.Contains(text, s) {
				t.Errorf("%s chứa %q", where, s)
			}
		}
	}
}

// CF-01 (QUYEN-1): dùng link (đúng, sai mật khẩu, dùng lại) không để lại token hay mật khẩu trong log.
func TestPasswordReset_NoTokenInLogs_CF01(t *testing.T) {
	logs := captureLogs(t)
	e := newAuthEnv(t)
	id := e.userWithPassword(t, "nl-m@it.local", domain.RoleMember)
	raw := e.giveToken(t, id)

	e.post(t, "/api/v1/auth/activation/verify", `{"token":"`+raw+`"}`, nil)
	e.useLink(t, raw, "yeu")
	if res := e.useLink(t, raw, newTestPassword); res.StatusCode != http.StatusNoContent {
		t.Fatalf("đặt lại: %d", res.StatusCode)
	}
	e.useLink(t, raw, newTestPassword)
	e.srv.Close() // chờ mọi request ghi log xong

	out := logs.String()
	if n := strings.Count(out, "/api/v1/auth/activation"); n != 4 {
		t.Fatalf("bắt được %d dòng log, muốn 4 (nếu 0 thì test không kiểm gì)", n)
	}
	e.assertNoSecrets(t, out, raw, newTestPassword)
}

// postAs gọi API bằng access token của một tài khoản.
func (e authEnv) postAs(t *testing.T, p authz.Principal, path string) *http.Response {
	t.Helper()
	token, _, err := e.jwt.Issue(p, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	req, err := http.NewRequestWithContext(t.Context(), http.MethodPost, e.srv.URL+path, nil)
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Authorization", "Bearer "+token)
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = res.Body.Close() })
	return res
}

// CF-01 (QUYEN-1): trọn luồng Admin gửi link → người dùng đặt lại, qua API và Postgres thật.
// Link gửi lại thay link cũ; log máy chủ và activity_log không chứa token, kể cả khi gửi email lỗi.
func TestPasswordReset_AdminSendsLink_CF01(t *testing.T) {
	logs := captureLogs(t)
	e := newAuthEnv(t)
	admin := authz.Principal{UserID: e.userWithPassword(t, "sl-a@it.local", domain.RoleAdmin), Role: domain.RoleAdmin}
	id := e.userWithPassword(t, "sl-m@it.local", domain.RoleMember)
	path := "/api/v1/users/" + id.String() + "/password-reset-email"
	tokenOf := func() string {
		_, raw, ok := strings.Cut(e.mail.last.Link, "token=")
		if !ok {
			t.Fatalf("link lạ: %q", e.mail.last.Link)
		}
		return raw
	}

	if res := e.postAs(t, admin, path); res.StatusCode != http.StatusNoContent {
		t.Fatalf("gửi link: %d %s", res.StatusCode, bodyOf(t, res))
	}
	first := tokenOf()
	if code := e.loginWith(t, "sl-m@it.local", sessionTestPassword); code != http.StatusOK {
		t.Errorf("gửi link xong mật khẩu cũ vẫn phải dùng được: %d", code)
	}
	e.mail.err = errors.New("smtp hỏng")
	if res := e.postAs(t, admin, path); res.StatusCode != http.StatusBadGateway {
		t.Errorf("email lỗi: %d, muốn 502", res.StatusCode)
	}
	failed := tokenOf()
	e.mail.err = nil
	if res := e.postAs(t, admin, path); res.StatusCode != http.StatusNoContent {
		t.Fatalf("gửi lại: %d", res.StatusCode)
	}
	second := tokenOf()
	if res := e.useLink(t, first, newTestPassword); res.StatusCode != http.StatusBadRequest {
		t.Errorf("link cũ: %d, muốn 400", res.StatusCode)
	}
	if res := e.useLink(t, second, newTestPassword); res.StatusCode != http.StatusNoContent {
		t.Fatalf("link mới: %d", res.StatusCode)
	}
	if code := e.loginWith(t, "sl-m@it.local", newTestPassword); code != http.StatusOK {
		t.Errorf("mật khẩu mới: %d", code)
	}

	var n int
	if err := e.pool.QueryRow(t.Context(), `SELECT count(*) FROM activity_log WHERE actor_id = $1 AND entity_id = $2 AND action = 'update'`, admin.UserID, id).Scan(&n); err != nil || n != 3 {
		t.Errorf("activity_log: %d dòng (%v), muốn 3", n, err)
	}
	e.srv.Close()
	out := logs.String()
	if !strings.Contains(out, "password-reset-email") || !strings.Contains(out, "smtp hỏng") {
		t.Fatal("chưa bắt được log cần kiểm")
	}
	for _, raw := range []string{first, failed, second} {
		e.assertNoSecrets(t, out, raw, newTestPassword)
	}
}

// Câu SQL tự chặn: không gắn token đặt lại cho tài khoản pending hay disabled.
func TestUserRepo_SetPasswordResetToken_OnlyActive_CF01(t *testing.T) {
	e := newAuthEnv(t)
	id := e.userWithPassword(t, "sr-m@it.local", domain.RoleMember)
	for _, status := range []string{"pending", "disabled"} {
		if _, err := e.pool.Exec(t.Context(), `UPDATE app_user SET status = $2 WHERE id = $1`, id, status); err != nil {
			t.Fatal(err)
		}
		if err := e.users.SetPasswordResetToken(t.Context(), id, []byte("h"), time.Now().Add(time.Hour)); !errors.Is(err, domain.ErrUserNotActive) {
			t.Errorf("%s: %v, muốn ErrUserNotActive", status, err)
		}
	}
}
