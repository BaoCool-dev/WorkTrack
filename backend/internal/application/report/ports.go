// Package report: báo cáo hiệu suất và Dashboard (CF-10, CF-11). CHỈ ĐỌC — package này
// không có hàm ghi nào; Dashboard CEO là màn chỉ xem (CLAUDE.md §5.2).
// Công thức nằm ở domain/report.go; ở đây chỉ kiểm quyền và lấy dữ liệu.
package report

import (
	"context"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// Store là port đọc dữ liệu báo cáo. Mọi danh sách công việc CHỈ gồm công việc gốc.
type Store interface {
	// ProjectTasks: công việc gốc của một dự án, giờ thực tế đã cộng giờ việc con.
	ProjectTasks(ctx context.Context, projectID uuid.UUID) ([]domain.ReportTask, error)
	// CompanyTasks: công việc gốc của mọi dự án.
	CompanyTasks(ctx context.Context) ([]domain.ReportTask, error)
	// Projects: mọi dự án kèm tên Manager phụ trách.
	Projects(ctx context.Context) ([]domain.ReportProject, error)
	// UserMinutes: tổng phút người dùng đã ghi với ngày làm việc trong [from, to].
	UserMinutes(ctx context.Context, userID uuid.UUID, from, to time.Time) (int, error)
	// ProjectLogShares: tổng phút mỗi người đã ghi trên từng việc gốc (gộp việc con) của dự án (GV7).
	ProjectLogShares(ctx context.Context, projectID uuid.UUID) ([]domain.LogShare, error)
}

// Period là khoảng lọc theo ngày Done (GV5). Đầu nào nil thì không giới hạn đầu đó;
// cả hai nil là không lọc (hành vi cũ).
// SprintID (CF-13): có giá trị thì From/To lấy từ khoảng ngày của chu kỳ (handler không cho dùng cùng from/to).
type Period struct {
	From, To *time.Time
	SprintID *uuid.UUID
}

// Sprints đọc chu kỳ của dự án (sprint.Service cài đặt). Khác dự án → ErrSprintNotFound.
type Sprints interface {
	Get(ctx context.Context, projectID, id uuid.UUID) (domain.Sprint, error)
}

// Projects kiểm quyền xem dự án (ErrProjectNotFound nếu không xem được).
type Projects interface {
	Get(ctx context.Context, actor authz.Principal, id uuid.UUID) (domain.Project, error)
}

// Week là khối "Giờ của tôi tuần này".
type Week struct {
	From, To      time.Time
	LoggedMinutes int
	TargetMinutes int
}
