// Package gemini cài đặt port ai.Assistant (CF-12) bằng SDK chính thức google.golang.org/genai.
// Adapter chỉ gọi mô hình (gọi lại một lần khi 503) và parse JSON; quyền, timeout, ghi ai_usage_log và kiểm tra
// nghiệp vụ (Story Point Fibonacci, mã ứng viên hợp lệ) nằm ở application/ai và domain.
package gemini

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"math/rand/v2"
	"net/http"
	"strconv"
	"strings"
	"time"

	"google.golang.org/genai"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/ai"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// Config cấu hình adapter. APIKey và Model lấy từ biến môi trường, không hard-code.
type Config struct {
	APIKey string
	Model  string
	// BaseURL để trống dùng endpoint mặc định của Gemini API; test trỏ vào httptest.
	BaseURL    string
	HTTPClient *http.Client
}

// Client cài đặt ai.Assistant.
type Client struct {
	client *genai.Client
	model  string
	// retryWait trả thời gian chờ trước khi gọi lại sau 503; test thay bằng giá trị ngắn.
	retryWait func() time.Duration
	// retryMinLeft: sau khi chờ phải còn ít nhất chừng này thời gian thì mới gọi lại.
	retryMinLeft time.Duration
}

// Gọi lại khi Gemini báo 503: chờ 500 ms ± 100 ms rồi gọi thêm đúng một lần.
const (
	retryWaitBase   = 500 * time.Millisecond
	retryWaitJitter = 100 * time.Millisecond
	// Lượt phân rã thành công nhanh nhất đo được là 1.539 ms (KPI-04, 24/12/2026).
	retryMinLeft = 1500 * time.Millisecond
)

var _ ai.Assistant = (*Client)(nil)

// New tạo Client. Truyền API key tường minh để SDK không tự đọc GOOGLE_API_KEY/GEMINI_API_KEY.
func New(ctx context.Context, cfg Config) (*Client, error) {
	if cfg.APIKey == "" {
		return nil, errors.New("gemini: missing api key")
	}
	if cfg.Model == "" {
		return nil, errors.New("gemini: missing model")
	}
	cc := &genai.ClientConfig{
		APIKey:     cfg.APIKey,
		Backend:    genai.BackendGeminiAPI,
		HTTPClient: cfg.HTTPClient,
	}
	if cfg.BaseURL != "" {
		cc.HTTPOptions = genai.HTTPOptions{BaseURL: cfg.BaseURL}
	}
	c, err := genai.NewClient(ctx, cc)
	if err != nil {
		return nil, fmt.Errorf("gemini new client: %w", err)
	}
	return &Client{client: c, model: cfg.Model, retryWait: defaultRetryWait, retryMinLeft: retryMinLeft}, nil
}

// Model trả mô hình thực dùng: mô hình đang cấu hình, hoặc mặc định của Client khi để trống.
func (c *Client) Model(configured string) string {
	if configured == "" {
		return c.model
	}
	return configured
}

// Decompose gọi Gemini phân rã yêu cầu thành công việc cha.
func (c *Client) Decompose(ctx context.Context, in ai.DecomposeInput) ([]domain.AIDraftTask, error) {
	text, err := c.generate(ctx, c.Model(in.Model), decomposePrompt(in), decomposeSchema())
	if err != nil {
		return nil, err
	}
	return parseDecompose(text)
}

// SuggestAssignees gọi Gemini chọn tối đa 3 mã ứng viên kèm lý do.
func (c *Client) SuggestAssignees(ctx context.Context, in ai.SuggestInput) ([]domain.AIRawSuggestion, error) {
	text, err := c.generate(ctx, c.Model(in.Model), suggestPrompt(in), suggestSchema())
	if err != nil {
		return nil, err
	}
	return parseSuggest(text)
}

// generate yêu cầu đầu ra JSON theo schema (structured output) và trả phần text.
// model truyền theo từng lần gọi nên đổi cấu hình không cần tạo lại client.
func (c *Client) generate(ctx context.Context, model, prompt string, schema *genai.Schema) (string, error) {
	call := func() (*genai.GenerateContentResponse, error) {
		return c.client.Models.GenerateContent(ctx, model, genai.Text(prompt), &genai.GenerateContentConfig{
			ResponseMIMEType: "application/json",
			ResponseSchema:   schema,
		})
	}
	res, err := call()
	if isServiceUnavailable(err) {
		res, err = c.retryUnavailable(ctx, model, err, call)
	}
	if err != nil {
		return "", mapError(ctx, err)
	}
	text := strings.TrimSpace(res.Text())
	if text == "" {
		return "", fmt.Errorf("gemini empty response: %w", domain.ErrAIBadOutput)
	}
	return text, nil
}

// retryUnavailable gọi lại đúng một lần sau 503, trong hạn chót sẵn có của ctx (không nới timeout).
// Không đủ thời gian thì trả lại lỗi 503 ban đầu. Không dùng HTTPRetryOptions của SDK vì nó gọi lại
// cả khi lỗi mạng (docs/decisions.md mục A). Log không chứa khóa, prompt hay thông báo lỗi của Gemini.
func (c *Client) retryUnavailable(ctx context.Context, model string, first error,
	call func() (*genai.GenerateContentResponse, error),
) (*genai.GenerateContentResponse, error) {
	wait := c.retryWait()
	if deadline, ok := ctx.Deadline(); ok && time.Until(deadline) < wait+c.retryMinLeft {
		slog.WarnContext(ctx, "gemini 503", "model", model, "retried", false, "reason", "not_enough_time")
		return nil, first
	}
	timer := time.NewTimer(wait)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		slog.WarnContext(ctx, "gemini 503", "model", model, "retried", false, "reason", "canceled")
		return nil, ctx.Err()
	case <-timer.C:
	}
	res, err := call()
	slog.WarnContext(ctx, "gemini 503", "model", model, "retried", true,
		"wait_ms", wait.Milliseconds(), "result", callResult(ctx, err))
	return res, err
}

func defaultRetryWait() time.Duration {
	//nolint:gosec // dao động thời gian chờ, không dùng cho bảo mật
	return retryWaitBase - retryWaitJitter + rand.N(2*retryWaitJitter+1)
}

func isServiceUnavailable(err error) bool {
	var apiErr genai.APIError
	return errors.As(err, &apiErr) && apiErr.Code == http.StatusServiceUnavailable
}

// callResult tóm tắt kết quả một lần gọi để ghi log: ok, timeout, canceled, mã HTTP hoặc network.
func callResult(ctx context.Context, err error) string {
	var apiErr genai.APIError
	switch {
	case err == nil:
		return "ok"
	case errors.Is(ctx.Err(), context.DeadlineExceeded):
		return "timeout"
	case ctx.Err() != nil:
		return "canceled"
	case errors.As(err, &apiErr):
		return strconv.Itoa(apiErr.Code)
	}
	return "network"
}

// mapError: lỗi context giữ nguyên để use case phân loại timeout/hủy;
// mọi lỗi khác (HTTP 4xx/5xx từ genai.APIError, lỗi mạng) → ErrAIUnavailable.
func mapError(ctx context.Context, err error) error {
	if ctxErr := ctx.Err(); ctxErr != nil {
		return fmt.Errorf("gemini: %w", ctxErr)
	}
	if errors.Is(err, context.DeadlineExceeded) || errors.Is(err, context.Canceled) {
		return fmt.Errorf("gemini: %w", err)
	}
	var apiErr genai.APIError
	if errors.As(err, &apiErr) {
		return fmt.Errorf("gemini api %d %s: %w", apiErr.Code, apiErr.Status, domain.ErrAIUnavailable)
	}
	return fmt.Errorf("gemini call: %w: %w", err, domain.ErrAIUnavailable)
}

func decomposeSchema() *genai.Schema {
	return &genai.Schema{
		Type: genai.TypeObject,
		Properties: map[string]*genai.Schema{
			"tasks": {
				Type: genai.TypeArray,
				Items: &genai.Schema{
					Type: genai.TypeObject,
					Properties: map[string]*genai.Schema{
						"title":       {Type: genai.TypeString},
						"description": {Type: genai.TypeString},
						"storyPoint":  {Type: genai.TypeInteger},
						// Yêu cầu mô hình luôn viết lý do; parseDecompose vẫn nhận khi thiếu.
						"storyPointReason": {Type: genai.TypeString},
					},
					Required:         []string{"title", "description", "storyPoint", "storyPointReason"},
					PropertyOrdering: []string{"title", "description", "storyPoint", "storyPointReason"},
				},
			},
		},
		Required: []string{"tasks"},
	}
}

func suggestSchema() *genai.Schema {
	return &genai.Schema{
		Type: genai.TypeObject,
		Properties: map[string]*genai.Schema{
			"suggestions": {
				Type: genai.TypeArray,
				Items: &genai.Schema{
					Type: genai.TypeObject,
					Properties: map[string]*genai.Schema{
						"ref":    {Type: genai.TypeString},
						"reason": {Type: genai.TypeString},
					},
					Required:         []string{"ref", "reason"},
					PropertyOrdering: []string{"ref", "reason"},
				},
			},
		},
		Required: []string{"suggestions"},
	}
}

// Trường con trỏ để phân biệt "thiếu trường" với giá trị rỗng/0 — không tin đầu ra AI.
type decomposeOut struct {
	Tasks *[]struct {
		Title       *string `json:"title"`
		Description *string `json:"description"`
		StoryPoint  *int    `json:"storyPoint"`
		// RawMessage: lý do sai kiểu cũng không làm hỏng việc đọc cả danh sách.
		StoryPointReason json.RawMessage `json:"storyPointReason"`
	} `json:"tasks"`
}

type suggestOut struct {
	Suggestions *[]struct {
		Ref    *string `json:"ref"`
		Reason *string `json:"reason"`
	} `json:"suggestions"`
}

func parseDecompose(text string) ([]domain.AIDraftTask, error) {
	var out decomposeOut
	if err := json.Unmarshal([]byte(text), &out); err != nil {
		return nil, fmt.Errorf("gemini decompose json: %w: %w", err, domain.ErrAIBadOutput)
	}
	if out.Tasks == nil {
		return nil, fmt.Errorf("gemini decompose: missing tasks: %w", domain.ErrAIBadOutput)
	}
	tasks := make([]domain.AIDraftTask, 0, len(*out.Tasks))
	for i, t := range *out.Tasks {
		if t.Title == nil || t.StoryPoint == nil {
			return nil, fmt.Errorf("gemini decompose: task %d missing field: %w", i, domain.ErrAIBadOutput)
		}
		if *t.StoryPoint <= 0 {
			return nil, fmt.Errorf("gemini decompose: task %d story point %d: %w", i, *t.StoryPoint, domain.ErrAIBadOutput)
		}
		d := domain.AIDraftTask{Title: *t.Title, StoryPoint: *t.StoryPoint}
		if t.Description != nil {
			d.Description = *t.Description
		}
		if json.Unmarshal(t.StoryPointReason, &d.StoryPointReason) != nil {
			d.StoryPointReason = ""
		}
		tasks = append(tasks, d)
	}
	return tasks, nil
}

func parseSuggest(text string) ([]domain.AIRawSuggestion, error) {
	var out suggestOut
	if err := json.Unmarshal([]byte(text), &out); err != nil {
		return nil, fmt.Errorf("gemini suggest json: %w: %w", err, domain.ErrAIBadOutput)
	}
	if out.Suggestions == nil {
		return nil, fmt.Errorf("gemini suggest: missing suggestions: %w", domain.ErrAIBadOutput)
	}
	res := make([]domain.AIRawSuggestion, 0, len(*out.Suggestions))
	for i, s := range *out.Suggestions {
		if s.Ref == nil || s.Reason == nil {
			return nil, fmt.Errorf("gemini suggest: item %d missing field: %w", i, domain.ErrAIBadOutput)
		}
		res = append(res, domain.AIRawSuggestion{Ref: *s.Ref, Reason: *s.Reason})
	}
	return res, nil
}
