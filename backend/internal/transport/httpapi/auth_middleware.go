package httpapi

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// TokenVerifier kiểm tra access token và trả Principal (cài đặt: security.JWT).
type TokenVerifier interface {
	Verify(token string, now time.Time) (authz.Principal, error)
}

// UserStatusReader đọc trạng thái và vai trò hiện tại của tài khoản theo id (cài đặt: postgres.UserRepo).
type UserStatusReader interface {
	GetAuthState(ctx context.Context, id uuid.UUID) (domain.UserStatus, domain.Role, error)
}

// refreshPrincipal: JWT hợp lệ chưa đủ — sau khi token được cấp, tài khoản có thể bị khóa
// hoặc bị đổi vai trò. Vì vậy mỗi request đọc lại cả hai từ CSDL (một truy vấn theo khóa chính):
//   - bị khóa → từ chối ngay, không chờ access token hết hạn;
//   - vai trò trong CSDL thay cho vai trò ghi trong JWT, để Admin bị hạ xuống Member
//     mất quyền Admin ngay với cả token cũ.
func refreshPrincipal(ctx context.Context, users UserStatusReader, p authz.Principal) (authz.Principal, error) {
	st, role, err := users.GetAuthState(ctx, p.UserID)
	switch {
	case errors.Is(err, domain.ErrUserNotFound):
		return authz.Principal{}, domain.ErrUnauthenticated
	case err != nil:
		return authz.Principal{}, err // lỗi CSDL → 500, không coi là đăng nhập hợp lệ
	case st != domain.UserStatusActive:
		return authz.Principal{}, domain.ErrSessionAccountDisabled
	}
	p.Role = role
	return p, nil
}

type principalKey struct{}

// principalFrom lấy người dùng đã xác thực từ context (chỉ có sau RequireAuth).
func principalFrom(ctx context.Context) (authz.Principal, bool) {
	p, ok := ctx.Value(principalKey{}).(authz.Principal)
	return p, ok
}

// requireAuth đọc "Authorization: Bearer <token>"; thiếu/sai/hết hạn → 401.
// Tài khoản không còn active (bị khóa) → 401 ACCOUNT_DISABLED.
func requireAuth(v TokenVerifier, users UserStatusReader, now func() time.Time) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			scheme, token, ok := strings.Cut(r.Header.Get("Authorization"), " ")
			if !ok || !strings.EqualFold(scheme, "Bearer") || token == "" {
				writeError(w, r, domain.ErrUnauthenticated)
				return
			}
			p, err := v.Verify(token, now())
			if err != nil {
				writeError(w, r, domain.ErrUnauthenticated)
				return
			}
			if p, err = refreshPrincipal(r.Context(), users, p); err != nil {
				writeError(w, r, err)
				return
			}
			next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), principalKey{}, p)))
		})
	}
}

// requirePermission chặn sớm (403) theo ma trận authz; use case vẫn tự kiểm tra lại.
func requirePermission(perm authz.Permission) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			p, ok := principalFrom(r.Context())
			if !ok {
				writeError(w, r, domain.ErrUnauthenticated)
				return
			}
			if err := authz.Require(p, perm); err != nil {
				writeError(w, r, err)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}
