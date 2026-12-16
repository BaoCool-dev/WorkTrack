package domain

import (
	"slices"
	"strings"
	"unicode"

	"github.com/google/uuid"
)

// GV10 — xếp hạng ứng viên nhận việc bằng luật thuần, KHÔNG cần AI.
// Dùng cho hai việc:
//  1. Lọc trước: chỉ gửi tối đa AIPromptCandidateMax người điểm cao nhất vào prompt
//     (prompt ngắn hơn, AI chọn trong nhóm hợp lý).
//  2. Dự phòng: Gemini lỗi/hết giờ thì vẫn trả Top 3 theo bảng xếp hạng này,
//     lý do ghi rõ là xếp hạng tự động để Manager biết không phải AI chọn.
//
// Điểm = AIRankSkillWeight × số kỹ năng khớp − tải hiện tại.
// Tải = 3 × việc đang làm + 1 × việc chưa bắt đầu + SP còn mở + số giờ đã ghi tuần này / 4.
// Việc đang làm nặng nhất vì đang chiếm thời gian thật; giờ tuần này nhẹ nhất vì chỉ là dấu hiệu bận.

const (
	// AIPromptCandidateMax: số ứng viên tối đa đưa vào prompt gợi ý nhân sự.
	AIPromptCandidateMax = 15
	// AIRankSkillWeight: một kỹ năng khớp bằng chừng này điểm tải — kỹ năng phù hợp được ưu tiên
	// hơn người rảnh nhưng không biết việc, trừ khi người kia đã quá tải.
	AIRankSkillWeight = 10
	// AIFallbackReason: lý do hiển thị khi Top 3 lấy từ xếp hạng tự động (Gemini không phản hồi).
	AIFallbackReason = "Xếp hạng tự động do Trợ lý AI không phản hồi"
)

// RankCandidate là dữ liệu tối thiểu để xếp hạng một ứng viên.
type RankCandidate struct {
	UserID          uuid.UUID
	Skills          []string // tên kỹ năng
	ActiveTasks     int      // việc gốc đang làm
	TodoTasks       int      // việc gốc chưa bắt đầu
	OpenStoryPoints int      // tổng SP việc gốc chưa Done
	WeekMinutes     int      // phút đã ghi tuần này
}

// RankedCandidate là ứng viên kèm điểm sau khi xếp hạng.
type RankedCandidate struct {
	RankCandidate
	SkillMatches int
	Load         int
	Score        int
}

// RankCandidates xếp ứng viên theo điểm giảm dần. Hòa điểm → tải thấp hơn đứng trước,
// rồi giữ nguyên thứ tự đầu vào (sắp xếp ổn định) để kết quả lặp lại được.
// Khớp kỹ năng: không phân biệt hoa thường, so theo nguyên từ (kỹ năng "Go" không khớp "Google")
// với tiêu đề công việc và với từng nhãn.
func RankCandidates(cands []RankCandidate, title string, labels []string) []RankedCandidate {
	texts := make([][]string, 0, len(labels)+1)
	texts = append(texts, rankWords(title))
	for _, l := range labels {
		texts = append(texts, rankWords(l))
	}

	out := make([]RankedCandidate, len(cands))
	for i, c := range cands {
		matches := 0
		for _, s := range c.Skills {
			if skillMatches(rankWords(s), texts) {
				matches++
			}
		}
		load := 3*c.ActiveTasks + c.TodoTasks + c.OpenStoryPoints + c.WeekMinutes/240
		out[i] = RankedCandidate{RankCandidate: c, SkillMatches: matches, Load: load,
			Score: AIRankSkillWeight*matches - load}
	}
	slices.SortStableFunc(out, func(a, b RankedCandidate) int {
		if a.Score != b.Score {
			return b.Score - a.Score
		}
		return a.Load - b.Load
	})
	return out
}

// skillMatches: kỹ năng (đã tách từ) xuất hiện liền mạch trong ít nhất một đoạn văn bản.
func skillMatches(skill []string, texts [][]string) bool {
	if len(skill) == 0 {
		return false
	}
	for _, words := range texts {
		for i := 0; i+len(skill) <= len(words); i++ {
			if slices.Equal(words[i:i+len(skill)], skill) {
				return true
			}
		}
	}
	return false
}

// rankWords tách chuỗi thành các từ viết thường. Ký tự nối thường gặp trong tên công nghệ
// (+, #, .) được giữ trong từ để "C++", "C#", "Node.js" không bị cắt; dấu chấm ở đầu/cuối từ
// (cuối câu) thì bỏ để "Go." vẫn khớp "Go".
func rankWords(s string) []string {
	fields := strings.FieldsFunc(strings.ToLower(s), func(r rune) bool {
		return !unicode.IsLetter(r) && !unicode.IsDigit(r) && r != '+' && r != '#' && r != '.'
	})
	out := fields[:0]
	for _, f := range fields {
		if f = strings.Trim(f, "."); f != "" {
			out = append(out, f)
		}
	}
	return out
}
