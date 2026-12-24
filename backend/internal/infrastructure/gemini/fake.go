package gemini

import (
	"context"
	"fmt"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/ai"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// FakeModel là tên mô hình ghi vào ai_usage_log khi chạy adapter giả lập.
const FakeModel = "fake"

const (
	fakeMaxTasks      = 5
	fakeTitleMaxRunes = 120
)

// Fake là adapter giả lập dùng khi chưa có GEMINI_API_KEY (giả định mục C): kết quả
// tất định, không gọi mạng — để chạy giao diện và test end-to-end trên máy dev/CI.
// Không dùng cho KPI 4 (đo thời gian phản hồi thật).
type Fake struct{}

var _ ai.Assistant = Fake{}

// Model luôn trả "fake": mô hình đang cấu hình không được gọi thật nên không ghi vào nhật ký.
func (Fake) Model(string) string { return FakeModel }

// Decompose tách yêu cầu theo dòng/câu, mỗi đoạn thành một công việc cha (tối đa 5).
// Story Point theo độ dài đoạn: ngắn 2, vừa 3, dài 5.
func (Fake) Decompose(ctx context.Context, in ai.DecomposeInput) ([]domain.AIDraftTask, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	parts := splitRequirement(in.Requirement)
	if len(parts) > fakeMaxTasks {
		parts = parts[:fakeMaxTasks]
	}
	tasks := make([]domain.AIDraftTask, 0, len(parts))
	for _, p := range parts {
		sp, reason := fakeStoryPoint(p)
		tasks = append(tasks, domain.AIDraftTask{
			Title:            shorten(p, fakeTitleMaxRunes),
			Description:      "Bản giả lập (chưa cấu hình GEMINI_API_KEY): " + p,
			StoryPoint:       sp,
			StoryPointReason: reason,
		})
	}
	return tasks, nil
}

// SuggestAssignees chọn tối đa 3 ứng viên ít việc đang làm nhất, rồi ít giờ tuần này nhất.
func (Fake) SuggestAssignees(ctx context.Context, in ai.SuggestInput) ([]domain.AIRawSuggestion, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	cands := slices.Clone(in.Candidates)
	slices.SortStableFunc(cands, func(a, b ai.PromptCandidate) int {
		if a.ActiveTasks != b.ActiveTasks {
			return a.ActiveTasks - b.ActiveTasks
		}
		return a.WeekMinutes - b.WeekMinutes
	})
	if len(cands) > domain.AISuggestionCount {
		cands = cands[:domain.AISuggestionCount]
	}
	res := make([]domain.AIRawSuggestion, 0, len(cands))
	for _, c := range cands {
		res = append(res, domain.AIRawSuggestion{Ref: c.Ref, Reason: fakeReason(c)})
	}
	return res, nil
}

func splitRequirement(s string) []string {
	var out []string
	for line := range strings.SplitSeq(s, "\n") {
		for sentence := range strings.SplitSeq(line, ".") {
			p := strings.TrimSpace(strings.TrimLeft(strings.TrimSpace(sentence), "-*•0123456789) "))
			if utf8.RuneCountInString(p) >= 3 {
				out = append(out, p)
			}
		}
	}
	if len(out) == 0 {
		out = append(out, strings.TrimSpace(s))
	}
	return out
}

// fakeStoryPoint trả điểm kèm lý do nói đúng căn cứ của bản giả lập: độ dài đoạn yêu cầu.
func fakeStoryPoint(s string) (int, string) {
	switch n := utf8.RuneCountInString(s); {
	case n < 60:
		return 2, "Yêu cầu chỉ có một ý ngắn, khối lượng nhỏ. (Bản giả lập)"
	case n < 150:
		return 3, "Yêu cầu có vài chi tiết cần xử lý, khối lượng vừa. (Bản giả lập)"
	default:
		return 5, "Yêu cầu dài, nhiều chi tiết và còn điểm cần hỏi lại. (Bản giả lập)"
	}
}

func fakeReason(c ai.PromptCandidate) string {
	skills := "chưa khai báo kỹ năng"
	if len(c.Skills) > 0 {
		names := make([]string, 0, len(c.Skills))
		for _, s := range c.Skills {
			names = append(names, s.Name)
		}
		skills = "kỹ năng " + strings.Join(names, ", ")
	}
	return fmt.Sprintf("Đang làm %d việc, đã ghi %d phút tuần này; %s. (Bản giả lập)",
		c.ActiveTasks, c.WeekMinutes, skills)
}

func shorten(s string, n int) string {
	if utf8.RuneCountInString(s) <= n {
		return s
	}
	r := []rune(s)
	return strings.TrimSpace(string(r[:n-1])) + "…"
}
