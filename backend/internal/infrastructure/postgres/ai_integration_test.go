//go:build integration

package postgres

import (
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/ai"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/task"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/timelog"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/infrastructure/realtime"
)

// CF-12 trên Postgres thật: ai_usage_log ghi đủ trường (kể cả lỗi), ứng viên kèm kỹ năng,
// số việc gốc đang làm (việc con không tính) và phút đã ghi trong khoảng ngày.
func TestAIRepo_LogUsageAndCandidates_CF12(t *testing.T) {
	e := newKanbanEnv(t)
	ctx := t.Context()
	repo := NewAIRepo(e.db)

	// LogUsage: một lần thành công, một lần hết giờ.
	if err := repo.LogUsage(ctx, ai.UsageLog{
		UserID: e.mgr.UserID, ProjectID: e.p.ID, Kind: domain.AIKindDecompose,
		Model: "fake", DurationMs: 1234, Success: true,
	}); err != nil {
		t.Fatal(err)
	}
	if err := repo.LogUsage(ctx, ai.UsageLog{
		UserID: e.mgr.UserID, ProjectID: e.p.ID, Kind: domain.AIKindSuggestAssignees,
		Model: "fake", DurationMs: 15000, Success: false, ErrorCode: "AI_TIMEOUT",
	}); err != nil {
		t.Fatal(err)
	}
	var (
		n, okMs int
		code    string
	)
	if err := e.db.QueryRow(ctx, `SELECT count(*) FROM ai_usage_log WHERE user_id = $1 AND project_id = $2`,
		e.mgr.UserID, e.p.ID).Scan(&n); err != nil || n != 2 {
		t.Fatalf("ai_usage_log = %d dòng (%v), want 2", n, err)
	}
	if err := e.db.QueryRow(ctx, `SELECT duration_ms FROM ai_usage_log WHERE task_kind = 'decompose' AND success AND error_code IS NULL`).
		Scan(&okMs); err != nil || okMs != 1234 {
		t.Fatalf("dòng thành công: duration=%d err=%v", okMs, err)
	}
	if err := e.db.QueryRow(ctx, `SELECT error_code FROM ai_usage_log WHERE task_kind = 'suggest_assignees' AND NOT success`).
		Scan(&code); err != nil || code != "AI_TIMEOUT" {
		t.Fatalf("dòng lỗi: code=%q err=%v", code, err)
	}

	// Candidates: Member có kỹ năng Go, 1 việc cha đang làm (việc ở todo không tính), 45 phút tuần này.
	org := NewOrgRepo(e.db)
	goID, err := org.CreateSkill(ctx, "Go")
	if err != nil {
		t.Fatal(err)
	}
	if err := NewUserRepo(e.db).ReplaceSkills(ctx, e.mem.UserID, []domain.UserSkill{{SkillID: goID, Level: domain.SkillSenior}}); err != nil {
		t.Fatal(err)
	}
	parent := e.newTask(t, "Việc đang làm")
	if _, err := e.move(t, e.mem, parent.ID, "Đang làm", 0); err != nil {
		t.Fatal(err)
	}
	// R02: newTask gán SP = 3 nên "Việc đang làm" góp 3 vào open_story_points. "Việc chưa làm" tạo
	// không SP (vẫn hợp lệ ở todo) để chỉ kiểm todo_tasks.
	sp, uid := 5, e.mem.UserID
	if _, err := e.tasks.Create(ctx, e.mgr, e.p.ID, task.Input{Title: "Việc chưa làm", AssigneeID: &uid}); err != nil {
		t.Fatal(err)
	}
	// GV10: việc chưa bắt đầu có SP để kiểm tra open_story_points (3 + 5 = 8) và todo_tasks (2).
	if _, err := e.tasks.Create(ctx, e.mgr, e.p.ID, task.Input{Title: "Việc có SP", AssigneeID: &uid, StoryPoint: &sp}); err != nil {
		t.Fatal(err)
	}
	logs := timelog.NewService(NewTimeLogRepo(e.db), NewTimeLogTx(e.db), e.projects, realtime.NewHub(), time.Now)
	if _, err := logs.Create(ctx, e.mem, parent.ID, timelog.Input{Minutes: 45, Note: "Làm"}); err != nil {
		t.Fatal(err)
	}

	from, to := domain.WeekRange(time.Now())
	got, err := repo.Candidates(ctx, e.p.ID, from, to)
	if err != nil {
		t.Fatal(err)
	}
	var mem *ai.Candidate
	for i := range got {
		if got[i].UserID == e.mem.UserID {
			mem = &got[i]
		}
	}
	if mem == nil {
		t.Fatalf("thiếu Member trong ứng viên: %+v", got)
	}
	if mem.ActiveTasks != 1 || mem.TodoTasks != 2 || mem.OpenStoryPoints != 8 || mem.WeekMinutes != 45 || mem.FullName == "" {
		t.Fatalf("ứng viên Member: %+v", mem)
	}
	if len(mem.Skills) != 1 || mem.Skills[0].Name != "Go" || mem.Skills[0].Level != domain.SkillSenior {
		t.Fatalf("kỹ năng Member: %+v", mem.Skills)
	}

	// Khoảng ngày khác → 0 phút; dự án không tồn tại → rỗng.
	old, err := repo.Candidates(ctx, e.p.ID, from.AddDate(0, 0, -14), to.AddDate(0, 0, -14))
	if err != nil {
		t.Fatal(err)
	}
	for _, c := range old {
		if c.UserID == e.mem.UserID && c.WeekMinutes != 0 {
			t.Fatalf("phút tuần cũ = %d, want 0", c.WeekMinutes)
		}
	}
	none, err := repo.Candidates(ctx, uuid.New(), from, to)
	if err != nil || len(none) != 0 {
		t.Fatalf("dự án không tồn tại: %v %v", none, err)
	}
}
