package httpapi

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

// Sau reverse proxy (deploy), RemoteAddr là IP của Caddy; giới hạn tần suất phải tính theo IP thật.
func TestClientIP_TrustForwardedFor_Deploy(t *testing.T) {
	old := trustForwardedFor
	t.Cleanup(func() { trustForwardedFor = old })

	r := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/", nil)
	r.RemoteAddr = "172.18.0.5:41234"
	r.Header.Set("X-Forwarded-For", "198.51.100.7, 203.0.113.9")

	trustForwardedFor = false
	if got := clientIP(r); got != "172.18.0.5" {
		t.Fatalf("không tin proxy: muốn 172.18.0.5, có %q", got)
	}

	trustForwardedFor = true
	if got := clientIP(r); got != "203.0.113.9" {
		t.Fatalf("tin proxy: muốn phần tử cuối 203.0.113.9, có %q", got)
	}

	r.Header.Del("X-Forwarded-For")
	if got := clientIP(r); got != "172.18.0.5" {
		t.Fatalf("thiếu header: muốn quay về RemoteAddr, có %q", got)
	}
}
