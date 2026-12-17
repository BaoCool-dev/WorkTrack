package domain_test

import (
	"testing"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// GV10: xếp hạng ứng viên bằng luật thuần (lọc trước khi gửi prompt + dự phòng khi AI lỗi).
func TestRankCandidates_GV10(t *testing.T) {
	a, b, c, d := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	cands := []domain.RankCandidate{
		// A: khớp "go" (nhãn) — tải 3*2 + 1 + 5 + 480/240 = 14 → điểm 10 - 14 = -4
		{UserID: a, Skills: []string{"Go"}, ActiveTasks: 2, TodoTasks: 1, OpenStoryPoints: 5, WeekMinutes: 480},
		// B: khớp "go" và "postgresql" (tiêu đề) — tải 3 → điểm 20 - 3 = 17
		{UserID: b, Skills: []string{"GO", "PostgreSQL", "React"}, ActiveTasks: 1},
		// C: không khớp — "Google" không được tính là "Go"; tải 0 → điểm 0
		{UserID: c, Skills: []string{"Google Cloud"}},
		// D: không kỹ năng, tải 0 → điểm 0, hòa C và cùng tải → giữ thứ tự đầu vào (C trước D)
		{UserID: d},
	}
	got := domain.RankCandidates(cands, "Viết API báo cáo trên PostgreSQL.", []string{"backend", "go"})

	wantOrder := []uuid.UUID{b, c, d, a}
	wantScore := []int{17, 0, 0, -4}
	wantMatch := []int{2, 0, 0, 1}
	for i, r := range got {
		if r.UserID != wantOrder[i] || r.Score != wantScore[i] || r.SkillMatches != wantMatch[i] {
			t.Fatalf("hạng %d = %+v, want user %v điểm %d khớp %d", i+1, r, wantOrder[i], wantScore[i], wantMatch[i])
		}
	}
	if got[3].Load != 14 {
		t.Errorf("tải A = %d, want 14", got[3].Load)
	}
}

func TestRankCandidates_TieBreakByLoad_GV10(t *testing.T) {
	// Cùng điểm 0: X khớp 1 kỹ năng nhưng tải 10; Y không khớp, tải 0 → Y rảnh hơn đứng trước.
	x, y := uuid.New(), uuid.New()
	got := domain.RankCandidates([]domain.RankCandidate{
		{UserID: x, Skills: []string{"C++"}, ActiveTasks: 3, TodoTasks: 1},
		{UserID: y},
	}, "Tối ưu module c++", nil)
	if got[0].UserID != y || got[1].UserID != x || got[1].SkillMatches != 1 || got[0].Score != got[1].Score {
		t.Fatalf("got = %+v", got)
	}
}

func TestRankCandidates_Empty_GV10(t *testing.T) {
	if got := domain.RankCandidates(nil, "x", nil); len(got) != 0 {
		t.Fatalf("got = %+v", got)
	}
}
