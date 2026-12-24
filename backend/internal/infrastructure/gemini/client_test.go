package gemini

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/ai"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// geminiReply bọc text JSON vào khung phản hồi generateContent của Gemini API.
func geminiReply(t *testing.T, text string) string {
	t.Helper()
	b, err := json.Marshal(map[string]any{
		"candidates": []any{map[string]any{
			"content": map[string]any{"role": "model", "parts": []any{map[string]any{"text": text}}},
		}},
	})
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

type captured struct {
	path, body, apiKey string
}

func newTestClient(t *testing.T, status int, body string, delay time.Duration) (*Client, *captured) {
	t.Helper()
	got := &captured{}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b, _ := io.ReadAll(r.Body)
		got.path, got.body, got.apiKey = r.URL.Path, string(b), r.Header.Get("x-goog-api-key")
		if delay > 0 {
			select {
			case <-time.After(delay):
			case <-r.Context().Done():
				return
			}
		}
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(status)
		_, _ = io.WriteString(w, body)
	}))
	t.Cleanup(srv.Close)
	c, err := New(context.Background(), Config{APIKey: "test-key", Model: "gemini-test", BaseURL: srv.URL, HTTPClient: srv.Client()})
	if err != nil {
		t.Fatal(err)
	}
	return c, got
}

func TestNewRequiresKeyAndModel(t *testing.T) {
	if _, err := New(context.Background(), Config{Model: "m"}); err == nil {
		t.Fatal("want error without api key")
	}
	if _, err := New(context.Background(), Config{APIKey: "k"}); err == nil {
		t.Fatal("want error without model")
	}
}

func TestDecomposeParsesStructuredOutput(t *testing.T) {
	text := `{"tasks":[{"title":"Màn đăng nhập","description":"Form email + mật khẩu","storyPoint":3},{"title":"API đăng nhập","description":"","storyPoint":5}]}`
	c, got := newTestClient(t, http.StatusOK, geminiReply(t, text), 0)
	tasks, err := c.Decompose(context.Background(), ai.DecomposeInput{ProjectName: "Dự án A", Requirement: "Làm chức năng đăng nhập"})
	if err != nil {
		t.Fatalf("err = %v", err)
	}
	want := []domain.AIDraftTask{{Title: "Màn đăng nhập", Description: "Form email + mật khẩu", StoryPoint: 3}, {Title: "API đăng nhập", StoryPoint: 5}}
	if len(tasks) != len(want) || tasks[0] != want[0] || tasks[1] != want[1] {
		t.Fatalf("tasks = %+v", tasks)
	}
	if !strings.HasSuffix(got.path, "/models/gemini-test:generateContent") {
		t.Errorf("path = %q", got.path)
	}
	if got.apiKey != "test-key" {
		t.Errorf("api key header = %q", got.apiKey)
	}
	for _, s := range []string{"application/json", "responseSchema", "Làm chức năng đăng nhập"} {
		if !strings.Contains(got.body, s) {
			t.Errorf("request body thiếu %q", s)
		}
	}
	if c.Model("") != "gemini-test" {
		t.Errorf("model = %q", c.Model(""))
	}
}

// Mô hình chọn ở Cấu hình AI phải đi vào URL của đúng lần gọi đó, không cần tạo lại client.
func TestModelPerCall_CF12(t *testing.T) {
	c, got := newTestClient(t, http.StatusOK, geminiReply(t, `{"tasks":[{"title":"A","description":"","storyPoint":3}]}`), 0)
	for _, m := range []string{"gemini-3.6-flash", "gemini-3.5-flash-lite"} {
		if _, err := c.Decompose(context.Background(), ai.DecomposeInput{Model: m, ProjectName: "A", Requirement: "Làm chức năng"}); err != nil {
			t.Fatalf("decompose %s: %v", m, err)
		}
		if !strings.HasSuffix(got.path, "/models/"+m+":generateContent") {
			t.Errorf("path = %q, muốn mô hình %s", got.path, m)
		}
		if c.Model(m) != m {
			t.Errorf("Model(%q) = %q", m, c.Model(m))
		}
	}

	c, got = newTestClient(t, http.StatusOK, geminiReply(t, `{"suggestions":[{"ref":"U1","reason":"Phù hợp"}]}`), 0)
	// Chỉ kiểm URL: nội dung phản hồi đã có test riêng.
	_, _ = c.SuggestAssignees(context.Background(), ai.SuggestInput{Model: "gemini-3.6-flash"})
	if !strings.HasSuffix(got.path, "/models/gemini-3.6-flash:generateContent") {
		t.Errorf("path gợi ý = %q", got.path)
	}
}

func TestDecomposeBadOutput(t *testing.T) {
	cases := map[string]string{
		"rác":                 `xin chào, đây không phải JSON`,
		"thiếu tasks":         `{"items":[]}`,
		"thiếu storyPoint":    `{"tasks":[{"title":"A","description":"B"}]}`,
		"thiếu title":         `{"tasks":[{"description":"B","storyPoint":3}]}`,
		"Story Point âm":      `{"tasks":[{"title":"A","description":"B","storyPoint":-3}]}`,
		"Story Point bằng 0":  `{"tasks":[{"title":"A","description":"B","storyPoint":0}]}`,
		"Story Point số thực": `{"tasks":[{"title":"A","description":"B","storyPoint":2.5}]}`,
	}
	for name, text := range cases {
		t.Run(name, func(t *testing.T) {
			c, _ := newTestClient(t, http.StatusOK, geminiReply(t, text), 0)
			_, err := c.Decompose(context.Background(), ai.DecomposeInput{Requirement: "x"})
			if !errors.Is(err, domain.ErrAIBadOutput) {
				t.Fatalf("err = %v, want ErrAIBadOutput", err)
			}
		})
	}
}

func TestEmptyCandidatesIsBadOutput(t *testing.T) {
	c, _ := newTestClient(t, http.StatusOK, `{"candidates":[]}`, 0)
	_, err := c.Decompose(context.Background(), ai.DecomposeInput{Requirement: "x"})
	if !errors.Is(err, domain.ErrAIBadOutput) {
		t.Fatalf("err = %v, want ErrAIBadOutput", err)
	}
}

func TestAPIErrorIsUnavailable(t *testing.T) {
	for _, status := range []int{http.StatusInternalServerError, http.StatusTooManyRequests, http.StatusForbidden} {
		c, _ := newTestClient(t, status, `{"error":{"code":500,"message":"boom","status":"INTERNAL"}}`, 0)
		_, err := c.Decompose(context.Background(), ai.DecomposeInput{Requirement: "x"})
		if !errors.Is(err, domain.ErrAIUnavailable) {
			t.Fatalf("status %d: err = %v, want ErrAIUnavailable", status, err)
		}
	}
}

func TestDeadlineKeepsContextError(t *testing.T) {
	c, _ := newTestClient(t, http.StatusOK, geminiReply(t, `{"tasks":[]}`), 2*time.Second)
	ctx, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
	defer cancel()
	_, err := c.Decompose(ctx, ai.DecomposeInput{Requirement: "x"})
	if !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("err = %v, want DeadlineExceeded", err)
	}
}

func TestSuggestParsesAndPromptHasNoPersonalData(t *testing.T) {
	text := `{"suggestions":[{"ref":"U2","reason":"Có kỹ năng Go"},{"ref":"U1","reason":"Ít việc"}]}`
	c, got := newTestClient(t, http.StatusOK, geminiReply(t, text), 0)
	sp := 5
	res, err := c.SuggestAssignees(context.Background(), ai.SuggestInput{
		TaskTitle: "API báo cáo", StoryPoint: &sp, Labels: []string{"backend"},
		Candidates: []ai.PromptCandidate{
			{Ref: "U1", ActiveTasks: 1, WeekMinutes: 60},
			{Ref: "U2", Skills: []ai.CandidateSkill{{Name: "Go", Level: domain.SkillLevel("advanced")}}, ActiveTasks: 2},
		},
	})
	if err != nil {
		t.Fatalf("err = %v", err)
	}
	if len(res) != 2 || res[0].Ref != "U2" || res[0].Reason != "Có kỹ năng Go" {
		t.Fatalf("res = %+v", res)
	}
	if !strings.Contains(got.body, "U2") || !strings.Contains(got.body, "Go (advanced)") {
		t.Errorf("prompt thiếu dữ liệu ứng viên: %s", got.body)
	}
	if strings.Contains(got.body, "@") {
		t.Errorf("prompt không được chứa email: %s", got.body)
	}
}

func TestSuggestBadOutput(t *testing.T) {
	cases := map[string]string{
		"rác":               `[1,2,3`,
		"thiếu suggestions": `{}`,
		"thiếu reason":      `{"suggestions":[{"ref":"U1"}]}`,
		"thiếu ref":         `{"suggestions":[{"reason":"x"}]}`,
	}
	for name, text := range cases {
		t.Run(name, func(t *testing.T) {
			c, _ := newTestClient(t, http.StatusOK, geminiReply(t, text), 0)
			_, err := c.SuggestAssignees(context.Background(), ai.SuggestInput{TaskTitle: "x"})
			if !errors.Is(err, domain.ErrAIBadOutput) {
				t.Fatalf("err = %v, want ErrAIBadOutput", err)
			}
		})
	}
}

// Lý do Story Point sai kiểu hoặc thiếu thì bỏ trống, không làm hỏng cả kết quả (không gọi lại AI).
func TestDecomposeStoryPointReason_CF12(t *testing.T) {
	text := `{"tasks":[
		{"title":"A","description":"","storyPoint":3,"storyPointReason":"Cần gửi email và kiểm liên kết hết hạn."},
		{"title":"B","description":"","storyPoint":2},
		{"title":"C","description":"","storyPoint":1,"storyPointReason":null},
		{"title":"D","description":"","storyPoint":5,"storyPointReason":{"vi":"sai kiểu"}}]}`
	c, got := newTestClient(t, http.StatusOK, geminiReply(t, text), 0)
	tasks, err := c.Decompose(context.Background(), ai.DecomposeInput{Requirement: "x"})
	if err != nil {
		t.Fatal(err)
	}
	want := []string{"Cần gửi email và kiểm liên kết hết hạn.", "", "", ""}
	for i, w := range want {
		if tasks[i].StoryPointReason != w {
			t.Errorf("việc %d: lý do = %q, want %q", i, tasks[i].StoryPointReason, w)
		}
	}
	// Có trong cả prompt lẫn schema gửi đi.
	if n := strings.Count(got.body, "storyPointReason"); n < 3 {
		t.Errorf("request nhắc storyPointReason %d lần, muốn có ở prompt và schema", n)
	}
}
