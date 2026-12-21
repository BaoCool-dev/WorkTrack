package postgres

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/activity"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/sprint"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/infrastructure/postgres/sqlcgen"
)

// SprintRepo cài đặt sprint.Store (CF-13).
type SprintRepo struct{ q sqlcgen.Querier }

var _ sprint.Store = (*SprintRepo)(nil)

// NewSprintRepo tạo SprintRepo.
func NewSprintRepo(db sqlcgen.DBTX) *SprintRepo { return &SprintRepo{q: sqlcgen.New(db)} }

func toSprint(x sqlcgen.Sprint) domain.Sprint {
	s := domain.Sprint{
		ID: x.ID, ProjectID: x.ProjectID, Name: x.Name,
		StartDate: x.StartDate.Time, EndDate: x.EndDate.Time, Status: domain.SprintStatus(x.Status),
		CreatedAt: x.CreatedAt.Time, UpdatedAt: x.UpdatedAt.Time,
		ActivatedAt: timePtr(x.ActivatedAt), ClosedAt: timePtr(x.ClosedAt),
	}
	if x.Goal.Valid {
		g := x.Goal.String
		s.Goal = &g
	}
	return s
}

// Create thêm chu kỳ (status mặc định planned trong CSDL).
func (r *SprintRepo) Create(ctx context.Context, s domain.Sprint) (domain.Sprint, error) {
	p := sqlcgen.CreateSprintParams{
		ProjectID: s.ProjectID, Name: s.Name,
		StartDate: pgtype.Date{Time: s.StartDate, Valid: true},
		EndDate:   pgtype.Date{Time: s.EndDate, Valid: true},
	}
	if s.Goal != nil {
		p.Goal = text(*s.Goal)
	}
	row, err := r.q.CreateSprint(ctx, p)
	if err != nil {
		return domain.Sprint{}, fmt.Errorf("postgres.SprintRepo create: %w", err)
	}
	return toSprint(row), nil
}

// ListByProject trả chu kỳ của dự án, mới nhất trước.
func (r *SprintRepo) ListByProject(ctx context.Context, projectID uuid.UUID) ([]domain.Sprint, error) {
	rows, err := r.q.ListSprintsByProject(ctx, projectID)
	if err != nil {
		return nil, fmt.Errorf("postgres.SprintRepo list: %w", err)
	}
	out := make([]domain.Sprint, 0, len(rows))
	for _, x := range rows {
		out = append(out, toSprint(x))
	}
	return out, nil
}

// Get đọc một chu kỳ của dự án.
func (r *SprintRepo) Get(ctx context.Context, projectID, id uuid.UUID) (domain.Sprint, error) {
	row, err := r.q.GetSprint(ctx, sqlcgen.GetSprintParams{ID: id, ProjectID: projectID})
	return sprintRow(row, err, "get")
}

// GetForUpdate đọc và khóa dòng chu kỳ (chỉ có nghĩa khi repo chạy trên transaction).
func (r *SprintRepo) GetForUpdate(ctx context.Context, projectID, id uuid.UUID) (domain.Sprint, error) {
	row, err := r.q.GetSprintForUpdate(ctx, sqlcgen.GetSprintForUpdateParams{ID: id, ProjectID: projectID})
	return sprintRow(row, err, "get for update")
}

func sprintRow(row sqlcgen.Sprint, err error, op string) (domain.Sprint, error) {
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Sprint{}, domain.ErrSprintNotFound
	}
	if err != nil {
		return domain.Sprint{}, fmt.Errorf("postgres.SprintRepo %s: %w", op, err)
	}
	return toSprint(row), nil
}

// HasActive báo dự án đã có chu kỳ active chưa.
func (r *SprintRepo) HasActive(ctx context.Context, projectID uuid.UUID) (bool, error) {
	ok, err := r.q.HasActiveSprint(ctx, projectID)
	if err != nil {
		return false, fmt.Errorf("postgres.SprintRepo has active: %w", err)
	}
	return ok, nil
}

// SaveStatus ghi trạng thái; vi phạm ux_sprint_one_active (R07) → ErrSprintAlreadyActive.
func (r *SprintRepo) SaveStatus(ctx context.Context, s domain.Sprint) (domain.Sprint, error) {
	p := sqlcgen.SetSprintStatusParams{Status: string(s.Status), ID: s.ID, ProjectID: s.ProjectID}
	if s.ActivatedAt != nil {
		p.ActivatedAt = ts(*s.ActivatedAt)
	}
	if s.ClosedAt != nil {
		p.ClosedAt = ts(*s.ClosedAt)
	}
	row, err := r.q.SetSprintStatus(ctx, p)
	if isUniqueViolation(err) {
		return domain.Sprint{}, domain.ErrSprintAlreadyActive
	}
	return sprintRow(row, err, "save status")
}

// Log ghi nhật ký dự án trên cùng Querier (cùng transaction khi repo tạo trên tx).
func (r *SprintRepo) Log(ctx context.Context, e activity.Entry) error {
	return (&ActivityLogRepo{q: r.q}).Log(ctx, e)
}

// SprintTx cài đặt sprint.Transactor.
type SprintTx struct{ db txBeginner }

var _ sprint.Transactor = (*SprintTx)(nil)

// NewSprintTx tạo Transactor cho chu kỳ.
func NewSprintTx(db txBeginner) *SprintTx { return &SprintTx{db: db} }

// InTx chạy fn trong một transaction; commit khi fn trả nil.
func (t *SprintTx) InTx(ctx context.Context, fn func(sprint.Store) error) error {
	if err := pgx.BeginFunc(ctx, t.db, func(tx pgx.Tx) error {
		return fn(NewSprintRepo(tx))
	}); err != nil {
		return fmt.Errorf("sprint tx: %w", err)
	}
	return nil
}
