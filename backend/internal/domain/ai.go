package domain

import (
	"regexp"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/google/uuid"
)

// CF-12 — Trợ lý AI. Quy tắc thuần cho đầu vào và đầu ra của AI.
// Kết quả AI LUÔN là bản xem trước (CLAUDE.md §5.9): ở đây chỉ kiểm tra và làm sạch,
// không có gì được ghi vào CSDL cho tới khi Manager bấm Chấp nhận / Import.

// AIKind là loại việc gọi AI, lưu ở ai_usage_log.task_kind.
type AIKind string

const (
	AIKindDecompose        AIKind = "decompose"
	AIKindSuggestAssignees AIKind = "suggest_assignees"
)

const (
	AIRequirementMinRunes = 10
	AIRequirementMaxRunes = 5000
	// AIDecomposeMaxItems: số công việc cha tối đa trong một lần phân rã — đủ cho một yêu cầu,
	// đủ nhỏ để Manager đọc hết bản xem trước.
	AIDecomposeMaxItems = 15
	// AISuggestionCount: gợi ý Top 3 nhân sự.
	AISuggestionCount = 3
	AIReasonMaxRunes  = 500
	// AIStoryPointReasonMaxRunes: lý do Story Point là một câu ngắn; dài hơn thì cắt gọn.
	AIStoryPointReasonMaxRunes = 200
	// Timeout một yêu cầu AI, tính bằng giây. Route AI có timeout 30s nên tối đa 29s
	// để server còn kịp trả lỗi AI_TIMEOUT thay vì bị cắt ngang.
	AITimeoutMinSeconds = 5
	AITimeoutMaxSeconds = 29
)

// AIModels là các mô hình Gemini được phép chọn; phần tử đầu là mặc định.
// Danh sách hay đổi theo Google nên đặt ở đây, không đặt CHECK trong CSDL.
var AIModels = []string{"gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite"}

// DefaultAIModel là mô hình dùng khi chưa cấu hình gì.
func DefaultAIModel() string { return AIModels[0] }

// ValidateAIModel kiểm mô hình thuộc AIModels.
func ValidateAIModel(model string) error {
	if !slices.Contains(AIModels, model) {
		return ErrInvalidAIModel
	}
	return nil
}

// ValidateAITimeoutSeconds kiểm timeout trong khoảng 5–29 giây.
func ValidateAITimeoutSeconds(s int) error {
	if s < AITimeoutMinSeconds || s > AITimeoutMaxSeconds {
		return ErrInvalidAITimeout
	}
	return nil
}

// AIDraftTask là một công việc cha AI đề xuất (chưa lưu).
type AIDraftTask struct {
	Title       string
	Description string
	StoryPoint  int
	// StoryPointReason: vì sao AI chọn số điểm đó; có thể rỗng. Chỉ để xem trước, không lưu.
	StoryPointReason string
}

// AIRawSuggestion là gợi ý thô AI trả về: Ref là mã ẩn danh (U1, U2…) server đã gửi trong prompt.
type AIRawSuggestion struct {
	Ref    string
	Reason string
}

// AISuggestion là gợi ý đã ánh xạ ngược về người dùng thật.
type AISuggestion struct {
	UserID uuid.UUID
	Reason string
}

// NormalizeAIRequirement cắt khoảng trắng hai đầu; 10–5000 ký tự.
// Dưới 10 ký tự gần như chắc chắn không đủ để phân rã — tránh tốn một lượt gọi AI.
func NormalizeAIRequirement(s string) (string, error) {
	r := strings.TrimSpace(s)
	n := utf8.RuneCountInString(r)
	if n < AIRequirementMinRunes || n > AIRequirementMaxRunes {
		return "", ErrInvalidAIRequirement
	}
	return r, nil
}

var (
	emailPattern = regexp.MustCompile(`[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}`)
	// Số điện thoại VN: bắt đầu bằng +84 hoặc 0, theo sau 8–10 chữ số, cho phép dấu cách/chấm/gạch giữa các số.
	// \b ở đầu nhánh "0" để không ăn vào giữa một số dài hơn (mã đơn, ngày tháng).
	phonePattern = regexp.MustCompile(`(?:\+84|\b0)(?:[ .\-]?\d){8,10}\b`)
)

// RedactSensitive che email và số điện thoại trong văn bản trước khi gửi sang Gemini
// (không gửi dữ liệu nhạy cảm ra dịch vụ ngoài). Manager có thể lỡ dán thông tin khách hàng
// vào yêu cầu — che ở server, không tin vào việc người dùng tự xóa.
func RedactSensitive(s string) string {
	s = emailPattern.ReplaceAllString(s, "[email]")
	return phonePattern.ReplaceAllString(s, "[số điện thoại]")
}

// ValidateAIDraftTasks kiểm đầu ra phân rã bằng CHÍNH các luật tạo công việc thật
// (tiêu đề, mô tả, Story Point Fibonacci) — để bản xem trước nào hiển thị cũng import được.
// Sai bất kỳ mục nào → ErrAIBadOutput (use case sẽ thử lại một lần). Riêng lý do Story Point thiếu
// hoặc quá dài thì vẫn nhận: không đáng để bỏ cả kết quả hay gọi lại AI.
func ValidateAIDraftTasks(in []AIDraftTask) ([]AIDraftTask, error) {
	if len(in) == 0 || len(in) > AIDecomposeMaxItems {
		return nil, ErrAIBadOutput
	}
	out := make([]AIDraftTask, 0, len(in))
	for _, d := range in {
		title, err := NormalizeTaskTitle(d.Title)
		if err != nil {
			return nil, ErrAIBadOutput
		}
		desc, err := NormalizeTaskDescription(d.Description)
		if err != nil {
			return nil, ErrAIBadOutput
		}
		if err := ValidateStoryPoint(d.StoryPoint); err != nil {
			return nil, ErrAIBadOutput
		}
		out = append(out, AIDraftTask{Title: title, Description: desc, StoryPoint: d.StoryPoint,
			StoryPointReason: normalizeStoryPointReason(d.StoryPointReason)})
	}
	return out, nil
}

// normalizeStoryPointReason gộp về một dòng, dài quá thì cắt ở hết từ và thêm dấu "…".
func normalizeStoryPointReason(s string) string {
	s = strings.Join(strings.Fields(s), " ")
	if utf8.RuneCountInString(s) <= AIStoryPointReasonMaxRunes {
		return s
	}
	cut := truncateRunes(s, AIStoryPointReasonMaxRunes-1)
	if i := strings.LastIndex(cut, " "); i > 0 {
		cut = cut[:i]
	}
	return cut + "…"
}

// ResolveAISuggestions ánh xạ mã ẩn danh về người thật. AI có thể "bịa" người không có trong danh sách
// hoặc lặp lại — những mục đó bị bỏ, không làm hỏng cả kết quả. Giữ thứ tự AI xếp, tối đa 3.
// Không còn gợi ý hợp lệ nào → ErrAIBadOutput.
func ResolveAISuggestions(raw []AIRawSuggestion, refs map[string]uuid.UUID) ([]AISuggestion, error) {
	out := make([]AISuggestion, 0, AISuggestionCount)
	seen := make(map[uuid.UUID]bool, len(raw))
	for _, r := range raw {
		id, ok := refs[strings.TrimSpace(r.Ref)]
		reason := strings.TrimSpace(r.Reason)
		if !ok || seen[id] || reason == "" {
			continue
		}
		seen[id] = true
		out = append(out, AISuggestion{UserID: id, Reason: truncateRunes(reason, AIReasonMaxRunes)})
		if len(out) == AISuggestionCount {
			break
		}
	}
	if len(out) == 0 {
		return nil, ErrAIBadOutput
	}
	return out, nil
}

// Mã ẩn danh trong câu, kèm chữ "ứng viên" đứng trước nếu có. Lấy trọn dãy số nên U10 không lẫn với U1.
var aiRefPattern = regexp.MustCompile(`(?i)(ứng viên\s+)?\bU\d+\b`)

// NameAIRefs thay mã ẩn danh (U1, U2…) trong lý do AI viết bằng tên người, để người dùng đọc được.
// Chạy ở server SAU khi AI trả lời: tên thật không bao giờ được gửi đi. Mã không có trong names
// (AI bịa) thành "ứng viên khác".
func NameAIRefs(reason string, names map[string]string) string {
	return aiRefPattern.ReplaceAllStringFunc(reason, func(m string) string {
		at := strings.LastIndexAny(m, "Uu")
		prefix, ref := m[:at], strings.ToUpper(m[at:])
		if name, ok := names[ref]; ok {
			return prefix + name
		}
		if prefix != "" {
			return prefix + "khác"
		}
		return "ứng viên khác"
	})
}

func truncateRunes(s string, n int) string {
	if utf8.RuneCountInString(s) <= n {
		return s
	}
	return string([]rune(s)[:n])
}
