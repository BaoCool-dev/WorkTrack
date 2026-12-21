// Package sprint: chu kỳ làm việc Scrumban của dự án (CF-13, UC13, YCCN-21).
//   - Xem danh sách: ai xem được dự án (thành viên, Manager phụ trách, CEO). Admin, người ngoài → 404.
//   - Tạo, kích hoạt, kết thúc: chỉ Manager phụ trách dự án.
//   - R07: mỗi dự án tối đa một chu kỳ active — kiểm ở đây và chốt bằng chỉ mục ux_sprint_one_active.
//
// Theo mẫu nhãn riêng theo dự án (application/label).
package sprint

import (
	"context"
	"fmt"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/activity"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// Service xử lý use case chu kỳ.
type Service struct {
	store    Store
	tx       Transactor
	projects Projects
	now      func() time.Time
}

// NewService tạo Service. now cho phép test cố định đồng hồ (activated_at, closed_at).
func NewService(store Store, tx Transactor, projects Projects, now func() time.Time) *Service {
	return &Service{store: store, tx: tx, projects: projects, now: now}
}

// CreateInput là dữ liệu tạo chu kỳ (chưa chuẩn hóa).
type CreateInput struct {
	Name      string
	Goal      *string
	StartDate time.Time
	EndDate   time.Time
}

func logSprint(st Store, ctx context.Context, actor authz.Principal, action activity.Action, s domain.Sprint, detail string) error {
	pid := s.ProjectID
	return st.Log(ctx, activity.Entry{
		ActorID: actor.UserID, Action: action, EntityType: activity.EntitySprint,
		EntityID: s.ID, ProjectID: &pid, Detail: detail,
	})
}

// List trả chu kỳ của dự án cho người xem được dự án.
func (s *Service) List(ctx context.Context, actor authz.Principal, projectID uuid.UUID) ([]domain.Sprint, error) {
	if _, err := s.projects.Get(ctx, actor, projectID); err != nil {
		return nil, err
	}
	xs, err := s.store.ListByProject(ctx, projectID)
	if err != nil {
		return nil, fmt.Errorf("list sprints: %w", err)
	}
	if xs == nil {
		xs = []domain.Sprint{}
	}
	return xs, nil
}

// manage: chỉ Manager phụ trách. requireOpen = true thì chặn khi dự án đã hoàn thành/hủy (H5):
// tạo và kích hoạt chu kỳ là lập kế hoạch cho dự án còn chạy; kết thúc thì vẫn cho để đóng chu kỳ dở.
func (s *Service) manage(ctx context.Context, actor authz.Principal, projectID uuid.UUID, requireOpen bool) error {
	p, err := s.projects.Get(ctx, actor, projectID)
	if err != nil {
		return err
	}
	if err := authz.RequireProjectManager(actor, p.ManagerID); err != nil {
		return err
	}
	if requireOpen {
		return p.Status.EnsureConfigOpen()
	}
	return nil
}

// Create thêm chu kỳ ở trạng thái planned.
func (s *Service) Create(ctx context.Context, actor authz.Principal, projectID uuid.UUID, in CreateInput) (domain.Sprint, error) {
	if err := s.manage(ctx, actor, projectID, true); err != nil {
		return domain.Sprint{}, err
	}
	sp, err := domain.NewSprint(projectID, in.Name, in.Goal, in.StartDate, in.EndDate)
	if err != nil {
		return domain.Sprint{}, err
	}
	var out domain.Sprint
	err = s.tx.InTx(ctx, func(st Store) error {
		var err error
		if out, err = st.Create(ctx, sp); err != nil {
			return err
		}
		return logSprint(st, ctx, actor, activity.ActionCreate, out, out.Name)
	})
	if err != nil {
		return domain.Sprint{}, fmt.Errorf("create sprint: %w", err)
	}
	return out, nil
}

// Activate chuyển chu kỳ planned → active. Dự án đã có chu kỳ active → ErrSprintAlreadyActive (R07).
// Hai lần bấm cùng lúc trên HAI chu kỳ khác nhau (hai tab, hoặc Manager mới vừa nhận dự án) khóa hai dòng
// khác nhau nên đều qua được HasActive; chỉ mục ux_sprint_one_active chặn lần ghi thứ hai (repo trả cùng lỗi).
func (s *Service) Activate(ctx context.Context, actor authz.Principal, projectID, id uuid.UUID) (domain.Sprint, error) {
	if err := s.manage(ctx, actor, projectID, true); err != nil {
		return domain.Sprint{}, err
	}
	return s.transition(ctx, actor, projectID, id, "kích hoạt", func(st Store, sp *domain.Sprint) error {
		if err := sp.Activate(s.now()); err != nil {
			return err
		}
		active, err := st.HasActive(ctx, projectID)
		if err != nil {
			return fmt.Errorf("has active sprint: %w", err)
		}
		if active {
			return domain.ErrSprintAlreadyActive
		}
		return nil
	})
}

// Close chuyển chu kỳ active → closed.
func (s *Service) Close(ctx context.Context, actor authz.Principal, projectID, id uuid.UUID) (domain.Sprint, error) {
	if err := s.manage(ctx, actor, projectID, false); err != nil {
		return domain.Sprint{}, err
	}
	return s.transition(ctx, actor, projectID, id, "kết thúc", func(_ Store, sp *domain.Sprint) error {
		return sp.Close(s.now())
	})
}

// transition khóa dòng chu kỳ, áp quy tắc domain qua apply, ghi trạng thái và nhật ký trong một transaction.
func (s *Service) transition(ctx context.Context, actor authz.Principal, projectID, id uuid.UUID,
	verb string, apply func(Store, *domain.Sprint) error) (domain.Sprint, error) {
	var out domain.Sprint
	err := s.tx.InTx(ctx, func(st Store) error {
		sp, err := st.GetForUpdate(ctx, projectID, id)
		if err != nil {
			return err
		}
		if err := apply(st, &sp); err != nil {
			return err
		}
		if out, err = st.SaveStatus(ctx, sp); err != nil {
			return err
		}
		return logSprint(st, ctx, actor, activity.ActionUpdate, out, verb+": "+out.Name)
	})
	if err != nil {
		return domain.Sprint{}, fmt.Errorf("%s sprint: %w", verb, err)
	}
	return out, nil
}

// Get đọc một chu kỳ của dự án — cho báo cáo CF-10 (report.Sprints). Không kiểm quyền:
// report.Service đã kiểm quyền xem báo cáo dự án trước khi gọi.
func (s *Service) Get(ctx context.Context, projectID, id uuid.UUID) (domain.Sprint, error) {
	sp, err := s.store.Get(ctx, projectID, id)
	if err != nil {
		return domain.Sprint{}, fmt.Errorf("get sprint: %w", err)
	}
	return sp, nil
}
