package httpapi

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// Lỗi 403 về quyền phải kèm câu hướng dẫn liên hệ Quản lý dự án hoặc Quản trị viên;
// lỗi 403 về trạng thái tài khoản (chưa kích hoạt, bị vô hiệu) giữ câu riêng của nó.
func TestForbiddenMessages_IncludeContactHint_CF01(t *testing.T) {
	const hint = "Nếu cần quyền này, hãy liên hệ Quản lý dự án hoặc Quản trị viên."
	accountState := map[string]bool{"AUTH_ACCOUNT_NOT_ACTIVE": true, "AUTH_ACCOUNT_DISABLED": true}
	n := 0
	for _, row := range domainErrors {
		if row.he.status != http.StatusForbidden {
			continue
		}
		has := strings.HasSuffix(row.he.msg, hint)
		if accountState[row.he.code] {
			if has {
				t.Errorf("%s là trạng thái tài khoản, không nên kèm câu liên hệ quyền", row.he.code)
			}
			continue
		}
		n++
		if !has {
			t.Errorf("%s: message %q thiếu câu %q", row.he.code, row.he.msg, hint)
		}
	}
	if n < 4 {
		t.Fatalf("chỉ thấy %d lỗi 403 về quyền, mong đợi ít nhất 4", n)
	}
}

// Qua writeError: body JSON trả đúng câu đầy đủ cho FORBIDDEN.
func TestWriteError_ForbiddenBody_CF01(t *testing.T) {
	rec := httptest.NewRecorder()
	writeError(rec, httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/", nil), domain.ErrForbidden)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("status = %d, want 403", rec.Code)
	}
	want := "Bạn không có quyền thực hiện thao tác này. Nếu cần quyền này, hãy liên hệ Quản lý dự án hoặc Quản trị viên."
	if !strings.Contains(rec.Body.String(), want) {
		t.Fatalf("body = %s, want chứa %q", rec.Body, want)
	}
}
