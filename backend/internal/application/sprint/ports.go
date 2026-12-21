package sprint

import (
	"context"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/activity"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// Store là port lưu chu kỳ. Mọi hàm đọc/ghi một chu kỳ đều lọc theo projectID:
// chu kỳ thuộc dự án khác → ErrSprintNotFound (không lộ chu kỳ tồn tại).
type Store interface {
	// Create thêm chu kỳ (trạng thái planned) và trả bản ghi đã lưu.
	Create(ctx context.Context, s domain.Sprint) (domain.Sprint, error)
	// ListByProject trả chu kỳ của dự án, mới nhất trước (start_date giảm dần).
	ListByProject(ctx context.Context, projectID uuid.UUID) ([]domain.Sprint, error)
	// Get đọc một chu kỳ (không khóa) — dùng cho báo cáo.
	Get(ctx context.Context, projectID, id uuid.UUID) (domain.Sprint, error)
	// GetForUpdate đọc và khóa dòng chu kỳ trong transaction. Không có → ErrSprintNotFound.
	GetForUpdate(ctx context.Context, projectID, id uuid.UUID) (domain.Sprint, error)
	// HasActive báo dự án đã có chu kỳ active chưa (R07).
	HasActive(ctx context.Context, projectID uuid.UUID) (bool, error)
	// SaveStatus ghi status, activated_at, closed_at. Vi phạm ux_sprint_one_active → ErrSprintAlreadyActive.
	SaveStatus(ctx context.Context, s domain.Sprint) (domain.Sprint, error)

	// Logger ghi nhật ký dự án trong cùng transaction (YCPCN-15).
	activity.Logger
}

// Transactor chạy fn trong một transaction: đổi chu kỳ và dòng log cùng commit/rollback.
type Transactor interface {
	InTx(ctx context.Context, fn func(Store) error) error
}

// Projects là port đọc dự án kèm kiểm tra quyền xem (project.Service cài đặt).
// Trả ErrProjectNotFound khi actor không xem được dự án (Admin, người ngoài dự án).
type Projects interface {
	Get(ctx context.Context, actor authz.Principal, id uuid.UUID) (domain.Project, error)
}
