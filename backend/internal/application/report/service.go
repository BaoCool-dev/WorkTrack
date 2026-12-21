package report

import (
	"context"
	"fmt"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// Service xử lý use case báo cáo.
type Service struct {
	store    Store
	projects Projects
	sprints  Sprints
	now      func() time.Time
}

// NewService tạo Service. now cho phép test cố định đồng hồ (quá hạn, tuần hiện tại).
func NewService(store Store, projects Projects, sprints Sprints, now func() time.Time) *Service {
	return &Service{store: store, projects: projects, sprints: sprints, now: now}
}

// ProjectReport trả báo cáo một dự án (CF-10) cho Dashboard dự án (CF-11).
// Quyền (giả định mục C): Manager phụ trách dự án hoặc CEO. Thứ tự kiểm:
//  1. không xem được dự án (Admin, người ngoài) → 404, không lộ dự án tồn tại;
//  2. xem được nhưng không phải Manager phụ trách và không phải CEO (Member) → 403 —
//     báo cáo theo từng người là thông tin đánh giá, Member không xem hiệu suất đồng nghiệp.
//
// period (GV5): lọc theo ngày Done; để trống cả hai đầu thì giữ hành vi cũ (mọi công việc gốc).
// period.SprintID (CF-13): lọc theo khoảng ngày của chu kỳ (Sprint.ReportPeriod) — cùng FilterDoneBetween,
// công thức không đổi. Kiểm quyền xem báo cáo TRƯỚC khi đọc chu kỳ để không lộ chu kỳ tồn tại.
// SP được ghi nhận (GV7) chia theo toàn bộ phút đã ghi trên việc gốc và việc con của nó.
func (s *Service) ProjectReport(ctx context.Context, actor authz.Principal, projectID uuid.UUID, period Period) (domain.ProjectReport, error) {
	p, err := s.projects.Get(ctx, actor, projectID)
	if err != nil {
		return domain.ProjectReport{}, err
	}
	if !authz.Can(actor.Role, authz.ViewCompanyDashboard) {
		if err := authz.RequireProjectManager(actor, p.ManagerID); err != nil {
			return domain.ProjectReport{}, err
		}
	}
	if period.SprintID != nil {
		sp, err := s.sprints.Get(ctx, projectID, *period.SprintID)
		if err != nil {
			return domain.ProjectReport{}, err
		}
		from, to := sp.ReportPeriod(s.now())
		period.From, period.To = &from, &to
	}
	tasks, err := s.store.ProjectTasks(ctx, projectID)
	if err != nil {
		return domain.ProjectReport{}, fmt.Errorf("project report tasks: %w", err)
	}
	shares, err := s.store.ProjectLogShares(ctx, projectID)
	if err != nil {
		return domain.ProjectReport{}, fmt.Errorf("project report log shares: %w", err)
	}
	tasks = domain.FilterDoneBetween(tasks, period.From, period.To)
	return domain.BuildProjectReport(tasks, shares, s.now()), nil
}

// CompanyReport trả Dashboard toàn công ty — chỉ CEO (quyền ViewCompanyDashboard), chỉ đọc.
// period (GV5): như ProjectReport.
func (s *Service) CompanyReport(ctx context.Context, actor authz.Principal, period Period) (domain.CompanyReport, error) {
	if err := authz.Require(actor, authz.ViewCompanyDashboard); err != nil {
		return domain.CompanyReport{}, err
	}
	projects, err := s.store.Projects(ctx)
	if err != nil {
		return domain.CompanyReport{}, fmt.Errorf("company report projects: %w", err)
	}
	tasks, err := s.store.CompanyTasks(ctx)
	if err != nil {
		return domain.CompanyReport{}, fmt.Errorf("company report tasks: %w", err)
	}
	tasks = domain.FilterDoneBetween(tasks, period.From, period.To)
	return domain.BuildCompanyReport(projects, tasks, s.now()), nil
}

// MyWeek trả số giờ chính người gọi đã ghi trong tuần hiện tại (thứ Hai–Chủ nhật, giờ VN).
// Ai đăng nhập cũng xem được — chỉ dữ liệu của chính mình.
func (s *Service) MyWeek(ctx context.Context, actor authz.Principal) (Week, error) {
	from, to := domain.WeekRange(s.now())
	m, err := s.store.UserMinutes(ctx, actor.UserID, from, to)
	if err != nil {
		return Week{}, fmt.Errorf("my week minutes: %w", err)
	}
	return Week{From: from, To: to, LoggedMinutes: m, TargetMinutes: domain.WeeklyTargetMinutes}, nil
}
