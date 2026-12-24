package gemini

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/ai"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

const (
	hiddenKey   = "test-key"
	privateText = "noi-dung-yeu-cau-rieng-tu"
	goodTasks   = `{"tasks":[{"title":"Thiết kế CSDL","description":"","storyPoint":3,"storyPointReason":""}]}`
)

// step là một phản hồi của máy chủ giả; lần gọi vượt quá danh sách nhận lại phản hồi cuối.
type step struct {
	status int
	text   string // JSON mô hình trả khi status = 200
	delay  time.Duration
}

func newRetryClient(t *testing.T, steps ...step) (*Client, *atomic.Int32) {
	t.Helper()
	calls := &atomic.Int32{}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = io.Copy(io.Discard, r.Body)
		st := steps[min(int(calls.Add(1)), len(steps))-1]
		select {
		case <-time.After(st.delay):
		case <-r.Context().Done():
			return
		}
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(st.status)
		if st.status == http.StatusOK {
			_, _ = io.WriteString(w, geminiReply(t, st.text))
			return
		}
		_, _ = fmt.Fprintf(w, `{"error":{"code":%d,"message":"%s","status":"X"}}`, st.status, privateText)
	}))
	t.Cleanup(srv.Close)
	c, err := New(t.Context(), Config{APIKey: hiddenKey, Model: "gemini-test", BaseURL: srv.URL, HTTPClient: srv.Client()})
	if err != nil {
		t.Fatal(err)
	}
	c.retryWait = func() time.Duration { return 10 * time.Millisecond }
	return c, calls
}

// captureLog gom log slog trong lúc test chạy (các test ở đây không chạy song song).
func captureLog(t *testing.T) *bytes.Buffer {
	t.Helper()
	buf := &bytes.Buffer{}
	old := slog.Default()
	slog.SetDefault(slog.New(slog.NewJSONHandler(buf, nil)))
	t.Cleanup(func() { slog.SetDefault(old) })
	return buf
}

func decompose(ctx context.Context, c *Client) error {
	_, err := c.Decompose(ctx, ai.DecomposeInput{Requirement: privateText})
	return err
}

func TestRetry503ThenSuccess_KPI04(t *testing.T) {
	logs := captureLog(t)
	c, calls := newRetryClient(t, step{status: 503}, step{status: 200, text: goodTasks})
	if err := decompose(t.Context(), c); err != nil {
		t.Fatalf("err = %v, want nil", err)
	}
	if calls.Load() != 2 {
		t.Fatalf("calls = %d, want 2", calls.Load())
	}
	out := logs.String()
	if !strings.Contains(out, `"retried":true`) || !strings.Contains(out, `"result":"ok"`) {
		t.Fatalf("log thiếu thông tin gọi lại: %s", out)
	}
	if strings.Contains(out, hiddenKey) || strings.Contains(out, privateText) {
		t.Fatalf("log lộ khóa hoặc nội dung: %s", out)
	}
}

func TestRetry503Twice_KPI04(t *testing.T) {
	logs := captureLog(t)
	c, calls := newRetryClient(t, step{status: 503})
	if err := decompose(t.Context(), c); !errors.Is(err, domain.ErrAIUnavailable) {
		t.Fatalf("err = %v, want ErrAIUnavailable", err)
	}
	if calls.Load() != 2 {
		t.Fatalf("calls = %d, want 2", calls.Load())
	}
	if !strings.Contains(logs.String(), `"result":"503"`) {
		t.Fatalf("log = %s", logs)
	}
}

func TestNoRetryOnOtherStatus_KPI04(t *testing.T) {
	for _, status := range []int{400, 401, 403, 429, 500, 502, 504} {
		t.Run(http.StatusText(status), func(t *testing.T) {
			logs := captureLog(t)
			c, calls := newRetryClient(t, step{status: status}, step{status: 200, text: goodTasks})
			if err := decompose(t.Context(), c); !errors.Is(err, domain.ErrAIUnavailable) {
				t.Fatalf("err = %v, want ErrAIUnavailable", err)
			}
			if calls.Load() != 1 || logs.Len() != 0 {
				t.Fatalf("calls = %d, log = %q; want 1 lần, không log", calls.Load(), logs)
			}
		})
	}
}

// Quá giờ ngay ở lần gọi đầu: giữ lỗi context, không gọi lại.
func TestNoRetryOnTimeout_KPI04(t *testing.T) {
	c, calls := newRetryClient(t, step{status: 200, text: goodTasks, delay: 2 * time.Second})
	c.retryMinLeft = 0
	ctx, cancel := context.WithTimeout(t.Context(), 100*time.Millisecond)
	defer cancel()
	if err := decompose(ctx, c); !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("err = %v, want DeadlineExceeded", err)
	}
	if calls.Load() != 1 {
		t.Fatalf("calls = %d, want 1", calls.Load())
	}
}

// 503 đến khi không còn đủ thời gian: trả ngay lỗi 503 như cũ, không chờ.
func TestNoRetryWhenNotEnoughTime_KPI04(t *testing.T) {
	logs := captureLog(t)
	c, calls := newRetryClient(t, step{status: 503}, step{status: 200, text: goodTasks})
	c.retryWait = defaultRetryWait
	ctx, cancel := context.WithTimeout(t.Context(), 1500*time.Millisecond) // < 400 ms + 1,5 giây
	defer cancel()
	start := time.Now()
	if err := decompose(ctx, c); !errors.Is(err, domain.ErrAIUnavailable) {
		t.Fatalf("err = %v, want ErrAIUnavailable", err)
	}
	if calls.Load() != 1 || time.Since(start) > 400*time.Millisecond {
		t.Fatalf("calls = %d sau %v; want 1, trả ngay", calls.Load(), time.Since(start))
	}
	if !strings.Contains(logs.String(), `"retried":false`) {
		t.Fatalf("log = %s", logs)
	}
}

func TestCancelWhileWaiting_KPI04(t *testing.T) {
	logs := captureLog(t)
	c, calls := newRetryClient(t, step{status: 503}, step{status: 200, text: goodTasks})
	waiting := make(chan struct{})
	c.retryWait = func() time.Duration { close(waiting); return 10 * time.Second }
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	go func() {
		<-waiting
		time.Sleep(20 * time.Millisecond)
		cancel()
	}()
	start := time.Now()
	if err := decompose(ctx, c); !errors.Is(err, context.Canceled) {
		t.Fatalf("err = %v, want Canceled", err)
	}
	if calls.Load() != 1 || time.Since(start) > 2*time.Second {
		t.Fatalf("calls = %d sau %v; want 1, dừng ngay", calls.Load(), time.Since(start))
	}
	if !strings.Contains(logs.String(), `"reason":"canceled"`) {
		t.Fatalf("log = %s", logs)
	}
}

func TestDefaultRetryWait_KPI04(t *testing.T) {
	for range 1000 {
		if w := defaultRetryWait(); w < 400*time.Millisecond || w > 600*time.Millisecond {
			t.Fatalf("wait = %v, want 400–600 ms", w)
		}
	}
}

// --- Cộng dồn với lần thử lại của ai.Service khi đầu ra sai định dạng ---

type svcStub struct {
	managerID uuid.UUID
	timeout   time.Duration
	logs      []ai.UsageLog
}

func (s *svcStub) LogUsage(_ context.Context, l ai.UsageLog) error {
	s.logs = append(s.logs, l)
	return nil
}

func (*svcStub) Candidates(context.Context, uuid.UUID, time.Time, time.Time) ([]ai.Candidate, error) {
	return nil, nil
}

func (s *svcStub) Get(_ context.Context, _ authz.Principal, id uuid.UUID) (domain.Project, error) {
	return domain.Project{ID: id, ManagerID: s.managerID}, nil
}

func (s *svcStub) AIConfig(context.Context) (ai.Config, error) {
	return ai.Config{Enabled: true, Model: "gemini-test", Timeout: s.timeout}, nil
}

func runService(t *testing.T, c *Client, timeout time.Duration) (*svcStub, time.Duration, error) {
	t.Helper()
	st := &svcStub{managerID: uuid.New(), timeout: timeout}
	svc := ai.NewService(c, st, st, nil, st, time.Now)
	start := time.Now()
	_, err := svc.Decompose(t.Context(), authz.Principal{UserID: st.managerID, Role: domain.RoleManager},
		uuid.New(), "Xây dựng chức năng đăng nhập")
	return st, time.Since(start), err
}

func TestStackedRetriesAtMostFourCalls_KPI04(t *testing.T) {
	bad := step{status: 200, text: `{"sai":1}`}
	busy := step{status: 503}
	good := step{status: 200, text: goodTasks}
	cases := []struct {
		name  string
		steps []step
		want  error
	}{
		{"503, sai định dạng, 503, thành công", []step{busy, bad, busy, good}, nil},
		{"503, sai định dạng, 503, 503", []step{busy, bad, busy, busy, good}, domain.ErrAIUnavailable},
		{"503, sai định dạng, 503, sai định dạng", []step{busy, bad, busy, bad, good}, domain.ErrAIBadOutput},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			c, calls := newRetryClient(t, tc.steps...)
			c.retryWait = defaultRetryWait
			const timeout = 10 * time.Second
			st, took, err := runService(t, c, timeout)
			if !errors.Is(err, tc.want) {
				t.Fatalf("err = %v, want %v", err, tc.want)
			}
			if calls.Load() != 4 || took >= timeout {
				t.Fatalf("calls = %d sau %v; want đúng 4 lần, dưới %v", calls.Load(), took, timeout)
			}
			// Một dòng nhật ký cho mỗi lần service gọi adapter, không theo số lần gọi HTTP.
			if len(st.logs) != 2 || st.logs[0].ErrorCode != "bad_output" {
				t.Fatalf("logs = %+v, want 2 dòng", st.logs)
			}
		})
	}
}

// Máy chủ chậm: lần gọi thứ tư bị cắt đúng hạn chót chung, các lần gọi lại không nới thêm giờ.
func TestStackedRetriesStopAtDeadline_KPI04(t *testing.T) {
	c, calls := newRetryClient(t,
		step{status: 503, delay: 100 * time.Millisecond},
		step{status: 200, text: `{"sai":1}`, delay: 100 * time.Millisecond},
		step{status: 503, delay: 100 * time.Millisecond},
		step{status: 200, text: goodTasks, delay: 5 * time.Second})
	c.retryMinLeft = 50 * time.Millisecond
	const timeout = time.Second
	st, took, err := runService(t, c, timeout)
	if !errors.Is(err, domain.ErrAITimeout) {
		t.Fatalf("err = %v, want ErrAITimeout", err)
	}
	if calls.Load() != 4 || took < timeout || took > timeout+500*time.Millisecond {
		t.Fatalf("calls = %d sau %v; want 4, dừng ở %v", calls.Load(), took, timeout)
	}
	if len(st.logs) != 2 || st.logs[1].ErrorCode != "timeout" {
		t.Fatalf("logs = %+v", st.logs)
	}
}
