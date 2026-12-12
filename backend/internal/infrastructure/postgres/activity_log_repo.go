package postgres

import (
	"context"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/activity"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/label"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/infrastructure/postgres/sqlcgen"
)

// ActivityLogRepo cài đặt activity.Logger (YCPCN-15).
//
// Tạo trên pgx.Tx của transaction đang chạy (NewActivityLogRepo(tx)) để log
// commit/rollback cùng thao tác chính. Tạo trên pool chỉ dùng khi thao tác
// không có transaction riêng.
type ActivityLogRepo struct{ q sqlcgen.Querier }

var _ activity.Logger = (*ActivityLogRepo)(nil)

// NewActivityLogRepo tạo Logger trên pool hoặc trên một transaction.
func NewActivityLogRepo(db sqlcgen.DBTX) *ActivityLogRepo {
	return &ActivityLogRepo{q: sqlcgen.New(db)}
}

// Log thêm một dòng nhật ký. CHECK ở CSDL chặn action/entity_type ngoài danh sách.
func (r *ActivityLogRepo) Log(ctx context.Context, e activity.Entry) error {
	_, err := r.q.InsertActivityLog(ctx, sqlcgen.InsertActivityLogParams{
		ActorID:    e.ActorID,
		Action:     string(e.Action),
		EntityType: string(e.EntityType),
		EntityID:   e.EntityID,
		ProjectID:  nullUUID(e.ProjectID),
		Detail:     e.Detail,
	})
	if err != nil {
		return fmt.Errorf("postgres.ActivityLogRepo log: %w", err)
	}
	return nil
}

// Log cho TaskRepo (và SubtaskRepo nhúng TaskRepo): dùng chung Querier của repo,
// nên khi repo được tạo trên tx thì log nằm trong CÙNG transaction.
func (r *TaskRepo) Log(ctx context.Context, e activity.Entry) error {
	return (&ActivityLogRepo{q: r.q}).Log(ctx, e)
}

// Log cho LabelRepo — cùng lý do như TaskRepo.Log.
func (r *LabelRepo) Log(ctx context.Context, e activity.Entry) error {
	return (&ActivityLogRepo{q: r.q}).Log(ctx, e)
}

// Log cho CommentRepo — cùng lý do như TaskRepo.Log.
func (r *CommentRepo) Log(ctx context.Context, e activity.Entry) error {
	return (&ActivityLogRepo{q: r.q}).Log(ctx, e)
}

// LabelTx cài đặt label.Transactor: thao tác nhãn + dòng log commit cùng nhau.
type LabelTx struct{ db txBeginner }

var _ label.Transactor = (*LabelTx)(nil)

// NewLabelTx tạo Transactor cho nhãn.
func NewLabelTx(db txBeginner) *LabelTx { return &LabelTx{db: db} }

// InTx chạy fn trong một transaction; commit khi fn trả nil.
func (t *LabelTx) InTx(ctx context.Context, fn func(label.Store) error) error {
	if err := pgx.BeginFunc(ctx, t.db, func(tx pgx.Tx) error {
		return fn(NewLabelRepo(tx))
	}); err != nil {
		return fmt.Errorf("label tx: %w", err)
	}
	return nil
}

// Log cho ProjectRepo — cùng lý do như TaskRepo.Log.
func (r *ProjectRepo) Log(ctx context.Context, e activity.Entry) error {
	return (&ActivityLogRepo{q: r.q}).Log(ctx, e)
}

// ActivityReadRepo cài đặt activity.Reader: đọc nhật ký theo dự án (chỉ đọc).
type ActivityReadRepo struct{ q sqlcgen.Querier }

var _ activity.Reader = (*ActivityReadRepo)(nil)

// NewActivityReadRepo tạo Reader trên pool.
func NewActivityReadRepo(db sqlcgen.DBTX) *ActivityReadRepo {
	return &ActivityReadRepo{q: sqlcgen.New(db)}
}

// ProjectManagerID trả Manager phụ trách; dự án không tồn tại → domain.ErrProjectNotFound.
func (r *ActivityReadRepo) ProjectManagerID(ctx context.Context, projectID uuid.UUID) (uuid.UUID, error) {
	p, err := r.q.GetProject(ctx, projectID)
	if err != nil {
		return uuid.Nil, projectErr(err)
	}
	return p.ManagerID, nil
}

// ListByProject trả một trang nhật ký (mới nhất trước) và tổng số dòng.
func (r *ActivityReadRepo) ListByProject(ctx context.Context, projectID uuid.UUID, p domain.PageRequest) ([]activity.Record, int, error) {
	total, err := r.q.CountActivityLogByProject(ctx, nullUUID(&projectID))
	if err != nil {
		return nil, 0, fmt.Errorf("postgres.ActivityReadRepo count: %w", err)
	}
	rows, err := r.q.ListActivityLogByProject(ctx, sqlcgen.ListActivityLogByProjectParams{
		ProjectID: nullUUID(&projectID), PageLimit: int32(p.PageSize), PageOffset: int32(p.Offset()), //nolint:gosec // đã chặn trần ở domain.NewPageRequest
	})
	if err != nil {
		return nil, 0, fmt.Errorf("postgres.ActivityReadRepo list: %w", err)
	}
	out := make([]activity.Record, 0, len(rows))
	for _, x := range rows {
		out = append(out, activity.Record{
			ID: x.ID, ActorID: x.ActorID, ActorName: x.ActorName,
			Action: activity.Action(x.Action), EntityType: activity.EntityType(x.EntityType),
			EntityID: x.EntityID, Detail: x.Detail, CreatedAt: x.CreatedAt.Time,
		})
	}
	return out, int(total), nil
}
