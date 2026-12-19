package postgres

import (
	"context"
	"fmt"
	"math"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/ai"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/infrastructure/postgres/sqlcgen"
)

// AIRepo cài đặt ai.Store: ghi ai_usage_log và đọc danh sách ứng viên cho gợi ý nhân sự.
type AIRepo struct{ q *sqlcgen.Queries }

var _ ai.Store = AIRepo{}

// NewAIRepo tạo AIRepo.
func NewAIRepo(db sqlcgen.DBTX) AIRepo { return AIRepo{q: sqlcgen.New(db)} }

// LogUsage ghi một dòng nhật ký gọi AI. Chỉ lưu số liệu đo đạc, không lưu prompt hay kết quả.
func (r AIRepo) LogUsage(ctx context.Context, l ai.UsageLog) error {
	err := r.q.InsertAIUsageLog(ctx, sqlcgen.InsertAIUsageLogParams{
		UserID:     l.UserID,
		ProjectID:  uuid.NullUUID{UUID: l.ProjectID, Valid: l.ProjectID != uuid.Nil},
		TaskKind:   string(l.Kind),
		Model:      l.Model,
		DurationMs: clampInt32(l.DurationMs),
		Success:    l.Success,
		ErrorCode:  pgtype.Text{String: l.ErrorCode, Valid: l.ErrorCode != ""},
	})
	if err != nil {
		return fmt.Errorf("postgres.AIRepo.LogUsage: %w", err)
	}
	return nil
}

// Candidates trả thành viên dự án nhận được việc, kèm kỹ năng (truy vấn thứ hai theo lô ID
// để tránh N+1), số việc gốc đang làm và phút đã ghi trong [from, to].
func (r AIRepo) Candidates(ctx context.Context, projectID uuid.UUID, from, to time.Time) ([]ai.Candidate, error) {
	rows, err := r.q.ListAssigneeCandidates(ctx, sqlcgen.ListAssigneeCandidatesParams{
		ProjectID: projectID,
		FromDate:  pgtype.Date{Time: from, Valid: true},
		ToDate:    pgtype.Date{Time: to, Valid: true},
	})
	if err != nil {
		return nil, fmt.Errorf("postgres.AIRepo.Candidates: %w", err)
	}
	if len(rows) == 0 {
		return nil, nil
	}
	ids := make([]uuid.UUID, len(rows))
	for i, x := range rows {
		ids[i] = x.ID
	}
	skillRows, err := r.q.ListUserSkillsByUserIDs(ctx, ids)
	if err != nil {
		return nil, fmt.Errorf("postgres.AIRepo.Candidates skills: %w", err)
	}
	skills := make(map[uuid.UUID][]ai.CandidateSkill, len(rows))
	for _, s := range skillRows {
		skills[s.UserID] = append(skills[s.UserID], ai.CandidateSkill{Name: s.Name, Level: domain.SkillLevel(s.Level)})
	}
	out := make([]ai.Candidate, len(rows))
	for i, x := range rows {
		out[i] = ai.Candidate{
			UserID:          x.ID,
			FullName:        x.FullName,
			Skills:          skills[x.ID],
			ActiveTasks:     int(x.ActiveTasks),
			TodoTasks:       int(x.TodoTasks),
			OpenStoryPoints: int(x.OpenStoryPoints),
			WeekMinutes:     int(x.WeekMinutes),
		}
	}
	return out, nil
}

// clampInt32 ép int về int32 không tràn (thời gian phản hồi luôn nhỏ, nhưng tránh gosec G115).
func clampInt32(v int) int32 {
	switch {
	case v < 0:
		return 0
	case v > math.MaxInt32:
		return math.MaxInt32
	default:
		return int32(v)
	}
}
