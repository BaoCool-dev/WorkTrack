package postgres

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/setting"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/infrastructure/postgres/sqlcgen"
)

// errAISettingMissing: migration luôn chèn sẵn dòng id=1, thiếu dòng là CSDL hỏng chứ không phải lỗi người dùng.
var errAISettingMissing = errors.New("ai_setting row is missing")

// AISettingRepo cài đặt setting.AIStore (CF-12).
type AISettingRepo struct{ q sqlcgen.Querier }

var _ setting.AIStore = (*AISettingRepo)(nil)

// NewAISettingRepo tạo AISettingRepo.
func NewAISettingRepo(db sqlcgen.DBTX) *AISettingRepo { return &AISettingRepo{q: sqlcgen.New(db)} }

// GetAI đọc cấu hình; cột NULL thành "" / 0 để use case điền giá trị ban đầu.
func (r *AISettingRepo) GetAI(ctx context.Context) (setting.AIRecord, error) {
	x, err := r.q.GetAISetting(ctx)
	if err != nil {
		return setting.AIRecord{}, fmt.Errorf("postgres.AISettingRepo get: %w", err)
	}
	return setting.AIRecord{
		Enabled: x.Enabled, Model: x.Model.String, TimeoutSeconds: int(x.TimeoutSeconds.Int32), UpdatedAt: x.UpdatedAt.Time,
	}, nil
}

// SetAI ghi cấu hình kèm người sửa.
func (r *AISettingRepo) SetAI(ctx context.Context, enabled bool, model string, timeoutSeconds int, by uuid.UUID) error {
	n, err := r.q.UpdateAISetting(ctx, sqlcgen.UpdateAISettingParams{
		Enabled:        enabled,
		Model:          text(model),
		TimeoutSeconds: pgtype.Int4{Int32: int32(timeoutSeconds), Valid: true}, //nolint:gosec // đã kiểm 5..29
		UpdatedBy:      uuid.NullUUID{UUID: by, Valid: true},
	})
	if err != nil {
		return fmt.Errorf("postgres.AISettingRepo set: %w", err)
	}
	if n == 0 {
		return fmt.Errorf("postgres.AISettingRepo set: %w", errAISettingMissing)
	}
	return nil
}
