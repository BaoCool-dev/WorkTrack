package activity

import (
	"context"
	"fmt"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// Record là một dòng nhật ký đọc ra để hiển thị (kèm tên người thao tác).
type Record struct {
	ID         uuid.UUID
	ActorID    uuid.UUID
	ActorName  string
	Action     Action
	EntityType EntityType
	EntityID   uuid.UUID
	Detail     string
	CreatedAt  time.Time
}

// Reader là cổng đọc nhật ký theo dự án. Chỉ đọc — nhật ký không sửa, không xóa.
type Reader interface {
	// ProjectManagerID trả Manager phụ trách dự án; domain.ErrProjectNotFound nếu không có.
	ProjectManagerID(ctx context.Context, projectID uuid.UUID) (uuid.UUID, error)
	// ListByProject trả một trang, mới nhất trước, và tổng số dòng.
	ListByProject(ctx context.Context, projectID uuid.UUID, p domain.PageRequest) ([]Record, int, error)
}

// Service: use case xem nhật ký thao tác của một dự án (YCPCN-15). Chỉ đọc.
type Service struct{ r Reader }

// NewService tạo Service.
func NewService(r Reader) *Service { return &Service{r: r} }

// ListProject trả nhật ký của dự án, có phân trang.
//
// Quyền (theo authz hiện có): CEO xem mọi dự án (ViewAllProjects); Manager chỉ xem
// dự án mình phụ trách (RequireProjectManager). Admin, Member → ErrForbidden theo vai trò,
// kiểm TRƯỚC khi tra dự án nên không dò được dự án nào tồn tại. Manager không phụ trách →
// ErrProjectNotFound, giống hệt dự án không tồn tại.
func (s *Service) ListProject(ctx context.Context, actor authz.Principal, projectID uuid.UUID,
	p domain.PageRequest,
) (domain.Page[Record], error) {
	viewAll := authz.Can(actor.Role, authz.ViewAllProjects)
	if !viewAll && !authz.Can(actor.Role, authz.CreateProject) {
		return domain.Page[Record]{}, domain.ErrForbidden
	}
	managerID, err := s.r.ProjectManagerID(ctx, projectID)
	if err != nil {
		return domain.Page[Record]{}, err
	}
	if !viewAll {
		// Manager không phụ trách dự án nhận 404 y như dự án không tồn tại: trả 403 ở đây
		// sẽ cho biết "dự án có thật", dò được id dự án của người khác.
		if err := authz.RequireProjectManager(actor, managerID); err != nil {
			return domain.Page[Record]{}, domain.ErrProjectNotFound
		}
	}
	items, total, err := s.r.ListByProject(ctx, projectID, p)
	if err != nil {
		return domain.Page[Record]{}, fmt.Errorf("activity.ListProject: %w", err)
	}
	return domain.Page[Record]{Items: items, Page: p.Page, PageSize: p.PageSize, Total: total}, nil
}
