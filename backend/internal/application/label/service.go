// Package label: danh mục nhãn công việc (CF-06).
//   - Nhãn chung (project_id NULL): Admin/CEO quản lý; mọi người dùng đọc được.
//   - Nhãn riêng theo dự án (quyết định 2026-12-12): Manager phụ trách dự án quản lý;
//     ai xem được dự án thì đọc được nhãn khả dụng (chung + riêng) của dự án đó.
package label

import (
	"context"
	"fmt"
	"slices"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/activity"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// Store là port lưu nhãn. Tên đã chuẩn hóa trước khi gọi.
type Store interface {
	// List trả toàn bộ nhãn chung kèm số công việc đang gắn, sắp theo tên. visibleTo nil =
	// đếm mọi dự án; có giá trị = chỉ đếm công việc trong dự án người đó tham gia/phụ trách.
	List(ctx context.Context, visibleTo *uuid.UUID) ([]domain.Label, error)
	// Create trả ErrLabelNameTaken khi trùng tên (không phân biệt hoa thường).
	Create(ctx context.Context, name string) (uuid.UUID, error)
	// Update trả ErrLabelNotFound hoặc ErrLabelNameTaken.
	Update(ctx context.Context, id uuid.UUID, name string) error
	// Delete trả ErrLabelNotFound hoặc ErrLabelInUse khi nhãn còn gắn vào công việc.
	Delete(ctx context.Context, id uuid.UUID) error

	// ListProject trả nhãn khả dụng cho dự án: nhãn riêng của dự án trước, rồi nhãn chung.
	ListProject(ctx context.Context, projectID uuid.UUID) ([]domain.Label, error)
	// CreateProject trả ErrLabelNameTaken khi trùng tên trong cùng dự án.
	CreateProject(ctx context.Context, projectID uuid.UUID, name string) (uuid.UUID, error)
	// UpdateProject trả ErrLabelNotFound (kể cả nhãn thuộc dự án khác) hoặc ErrLabelNameTaken.
	UpdateProject(ctx context.Context, projectID, id uuid.UUID, name string) error
	// DeleteProject trả ErrLabelNotFound hoặc ErrLabelInUse.
	DeleteProject(ctx context.Context, projectID, id uuid.UUID) error

	// Logger ghi nhật ký thao tác trong cùng transaction (YCPCN-15).
	activity.Logger
}

// Transactor chạy fn trong một transaction: thao tác nhãn và dòng log cùng commit/rollback.
type Transactor interface {
	InTx(ctx context.Context, fn func(Store) error) error
}

// Projects là port đọc dự án kèm kiểm tra quyền xem (do project.Service cài đặt).
// Trả ErrProjectNotFound/ErrForbidden khi actor không xem được dự án.
type Projects interface {
	Get(ctx context.Context, actor authz.Principal, id uuid.UUID) (domain.Project, error)
}

// Service xử lý use case danh mục nhãn.
type Service struct {
	store    Store
	tx       Transactor
	projects Projects
}

// NewService tạo Service.
func NewService(store Store, tx Transactor, projects Projects) *Service {
	return &Service{store: store, tx: tx, projects: projects}
}

// logLabel tạo dòng nhật ký cho nhãn; projectID nil với nhãn chung.
func logLabel(st Store, ctx context.Context, actor authz.Principal, action activity.Action,
	id uuid.UUID, projectID *uuid.UUID, detail string) error {
	return st.Log(ctx, activity.Entry{
		ActorID: actor.UserID, Action: action, EntityType: activity.EntityLabel,
		EntityID: id, ProjectID: projectID, Detail: detail,
	})
}

// List trả danh mục nhãn cho mọi vai trò hợp lệ (cần để gắn/lọc công việc).
func (s *Service) List(ctx context.Context, actor authz.Principal) ([]domain.Label, error) {
	if !slices.Contains(domain.Roles, actor.Role) {
		return nil, domain.ErrForbidden
	}
	// Người quản lý danh mục (Admin, CEO) đếm mọi dự án: con số phải khớp luật chặn xóa nhãn
	// đang dùng. Chỉ trả một con số, không kèm tên dự án hay công việc nên không lộ nội dung.
	// Vai trò khác chỉ đếm trong dự án mình tham gia.
	var visibleTo *uuid.UUID
	if !authz.Can(actor.Role, authz.ManageOrg) {
		uid := actor.UserID
		visibleTo = &uid
	}
	xs, err := s.store.List(ctx, visibleTo)
	if err != nil {
		return nil, fmt.Errorf("list labels: %w", err)
	}
	if xs == nil {
		xs = []domain.Label{}
	}
	return xs, nil
}

func prepare(actor authz.Principal, raw string) (string, error) {
	if err := authz.Require(actor, authz.ManageOrg); err != nil {
		return "", err
	}
	return domain.NormalizeOrgName(raw)
}

// Create thêm nhãn.
func (s *Service) Create(ctx context.Context, actor authz.Principal, raw string) (domain.Label, error) {
	name, err := prepare(actor, raw)
	if err != nil {
		return domain.Label{}, err
	}
	var id uuid.UUID
	err = s.tx.InTx(ctx, func(st Store) error {
		var err error
		if id, err = st.Create(ctx, name); err != nil {
			return err
		}
		return logLabel(st, ctx, actor, activity.ActionCreate, id, nil, name)
	})
	if err != nil {
		return domain.Label{}, fmt.Errorf("create label: %w", err)
	}
	return domain.Label{ID: id, Name: name}, nil
}

// Update đổi tên nhãn.
func (s *Service) Update(ctx context.Context, actor authz.Principal, id uuid.UUID, raw string) (domain.Label, error) {
	name, err := prepare(actor, raw)
	if err != nil {
		return domain.Label{}, err
	}
	err = s.tx.InTx(ctx, func(st Store) error {
		if err := st.Update(ctx, id, name); err != nil {
			return err
		}
		return logLabel(st, ctx, actor, activity.ActionUpdate, id, nil, "tên -> "+name)
	})
	if err != nil {
		return domain.Label{}, fmt.Errorf("update label: %w", err)
	}
	return domain.Label{ID: id, Name: name}, nil
}

// Delete xóa nhãn không còn gắn vào công việc nào.
func (s *Service) Delete(ctx context.Context, actor authz.Principal, id uuid.UUID) error {
	if err := authz.Require(actor, authz.ManageOrg); err != nil {
		return err
	}
	err := s.tx.InTx(ctx, func(st Store) error {
		if err := st.Delete(ctx, id); err != nil {
			return err
		}
		return logLabel(st, ctx, actor, activity.ActionDelete, id, nil, "")
	})
	if err != nil {
		return fmt.Errorf("delete label: %w", err)
	}
	return nil
}

// ListForProject trả nhãn khả dụng (chung + riêng) cho người xem được dự án.
func (s *Service) ListForProject(ctx context.Context, actor authz.Principal, projectID uuid.UUID) ([]domain.Label, error) {
	if _, err := s.projects.Get(ctx, actor, projectID); err != nil {
		return nil, err
	}
	xs, err := s.store.ListProject(ctx, projectID)
	if err != nil {
		return nil, fmt.Errorf("list project labels: %w", err)
	}
	if xs == nil {
		xs = []domain.Label{}
	}
	return xs, nil
}

// requireProjectManager: chỉ Manager phụ trách dự án quản lý nhãn riêng của dự án.
// Vì sao không cho Admin/CEO: Admin không can thiệp cấu hình dự án (R: Admin không tạo dự án),
// CEO chỉ xem; họ quản lý nhãn chung qua /labels.
func (s *Service) requireProjectManager(ctx context.Context, actor authz.Principal, projectID uuid.UUID) error {
	p, err := s.projects.Get(ctx, actor, projectID)
	if err != nil {
		return err
	}
	if err := authz.RequireProjectManager(actor, p.ManagerID); err != nil {
		return err
	}
	// H5: nhãn riêng là một phần cấu hình dự án → dự án đã đóng thì khóa, phải mở lại trước.
	// Kiểm trước transaction (không khóa dòng dự án) là đủ: nhãn không ảnh hưởng số liệu,
	// lỡ trùng lúc vừa đóng dự án cũng không làm sai báo cáo.
	return p.Status.EnsureConfigOpen()
}

// CreateForProject thêm nhãn riêng cho dự án.
func (s *Service) CreateForProject(ctx context.Context, actor authz.Principal, projectID uuid.UUID, raw string) (domain.Label, error) {
	if err := s.requireProjectManager(ctx, actor, projectID); err != nil {
		return domain.Label{}, err
	}
	name, err := domain.NormalizeOrgName(raw)
	if err != nil {
		return domain.Label{}, err
	}
	var id uuid.UUID
	err = s.tx.InTx(ctx, func(st Store) error {
		var err error
		if id, err = st.CreateProject(ctx, projectID, name); err != nil {
			return err
		}
		return logLabel(st, ctx, actor, activity.ActionCreate, id, &projectID, name)
	})
	if err != nil {
		return domain.Label{}, fmt.Errorf("create project label: %w", err)
	}
	return domain.Label{ID: id, Name: name, ProjectID: &projectID}, nil
}

// UpdateForProject đổi tên nhãn riêng của dự án.
func (s *Service) UpdateForProject(ctx context.Context, actor authz.Principal, projectID, id uuid.UUID, raw string) (domain.Label, error) {
	if err := s.requireProjectManager(ctx, actor, projectID); err != nil {
		return domain.Label{}, err
	}
	name, err := domain.NormalizeOrgName(raw)
	if err != nil {
		return domain.Label{}, err
	}
	err = s.tx.InTx(ctx, func(st Store) error {
		if err := st.UpdateProject(ctx, projectID, id, name); err != nil {
			return err
		}
		return logLabel(st, ctx, actor, activity.ActionUpdate, id, &projectID, "tên -> "+name)
	})
	if err != nil {
		return domain.Label{}, fmt.Errorf("update project label: %w", err)
	}
	return domain.Label{ID: id, Name: name, ProjectID: &projectID}, nil
}

// DeleteForProject xóa nhãn riêng không còn gắn vào công việc nào.
func (s *Service) DeleteForProject(ctx context.Context, actor authz.Principal, projectID, id uuid.UUID) error {
	if err := s.requireProjectManager(ctx, actor, projectID); err != nil {
		return err
	}
	err := s.tx.InTx(ctx, func(st Store) error {
		if err := st.DeleteProject(ctx, projectID, id); err != nil {
			return err
		}
		return logLabel(st, ctx, actor, activity.ActionDelete, id, &projectID, "")
	})
	if err != nil {
		return fmt.Errorf("delete project label: %w", err)
	}
	return nil
}
