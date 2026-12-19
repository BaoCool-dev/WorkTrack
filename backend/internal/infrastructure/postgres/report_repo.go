package postgres

import (
	"context"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/report"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/infrastructure/postgres/sqlcgen"
)

// CF-10, CF-11 — repo chỉ đọc cho báo cáo. Không có hàm ghi.

// ReportRepo cài đặt report.Store.
type ReportRepo struct{ q *sqlcgen.Queries }

var _ report.Store = ReportRepo{}

// NewReportRepo tạo repo trên pool.
func NewReportRepo(db sqlcgen.DBTX) ReportRepo { return ReportRepo{q: sqlcgen.New(db)} }

// ProjectTasks trả công việc gốc của dự án.
func (r ReportRepo) ProjectTasks(ctx context.Context, projectID uuid.UUID) ([]domain.ReportTask, error) {
	rows, err := r.q.ListProjectReportTasks(ctx, projectID)
	if err != nil {
		return nil, fmt.Errorf("postgres.ReportRepo project tasks: %w", err)
	}
	out := make([]domain.ReportTask, 0, len(rows))
	for _, x := range rows {
		out = append(out, toReportTask(x))
	}
	return out, nil
}

// CompanyTasks trả công việc gốc của mọi dự án.
func (r ReportRepo) CompanyTasks(ctx context.Context) ([]domain.ReportTask, error) {
	rows, err := r.q.ListCompanyReportTasks(ctx)
	if err != nil {
		return nil, fmt.Errorf("postgres.ReportRepo company tasks: %w", err)
	}
	out := make([]domain.ReportTask, 0, len(rows))
	for _, x := range rows {
		// Hai truy vấn có cùng danh sách cột → struct sinh ra cùng kiểu nền, chuyển trực tiếp được.
		out = append(out, toReportTask(sqlcgen.ListProjectReportTasksRow(x)))
	}
	return out, nil
}

// Projects trả mọi dự án kèm tên Manager.
func (r ReportRepo) Projects(ctx context.Context) ([]domain.ReportProject, error) {
	rows, err := r.q.ListReportProjects(ctx)
	if err != nil {
		return nil, fmt.Errorf("postgres.ReportRepo projects: %w", err)
	}
	out := make([]domain.ReportProject, 0, len(rows))
	for _, x := range rows {
		out = append(out, domain.ReportProject{
			ID: x.ID, Name: x.Name, Status: domain.ProjectStatus(x.Status),
			ManagerName: x.ManagerName, EndDate: datePtr(x.EndDate),
		})
	}
	return out, nil
}

// UserMinutes trả tổng phút người dùng đã ghi trong [from, to] (ngày làm việc).
func (r ReportRepo) UserMinutes(ctx context.Context, userID uuid.UUID, from, to time.Time) (int, error) {
	m, err := r.q.SumUserMinutesBetween(ctx, sqlcgen.SumUserMinutesBetweenParams{
		UserID:   userID,
		FromDate: pgtype.Date{Time: from, Valid: true},
		ToDate:   pgtype.Date{Time: to, Valid: true},
	})
	if err != nil {
		return 0, fmt.Errorf("postgres.ReportRepo user minutes: %w", err)
	}
	return int(m), nil
}

func toReportTask(x sqlcgen.ListProjectReportTasksRow) domain.ReportTask {
	return domain.ReportTask{
		ID: x.ID, ProjectID: x.ProjectID, Title: x.Title,
		AssigneeID: uuidPtr(x.AssigneeID), AssigneeName: x.AssigneeName,
		StatusGroup: domain.StatusGroup(x.StatusGroup),
		StoryPoint:  int2Ptr(x.StoryPoint), EstimatedMinutes: int4Ptr(x.EstimatedMinutes),
		ActualMinutes: int(x.ActualMinutes), DueDate: datePtr(x.DueDate), DoneAt: timePtr(x.DoneAt),
		Reviewed: x.Reviewed, Rejected: x.Rejected,
		OriginalDueDate: datePtr(x.OriginalDueDate), ExtensionCount: int(x.ExtensionCount),
	}
}

// ProjectLogShares trả phút mỗi người đã ghi trên từng việc gốc (đã gộp việc con) — GV7.
func (r ReportRepo) ProjectLogShares(ctx context.Context, projectID uuid.UUID) ([]domain.LogShare, error) {
	rows, err := r.q.ListProjectLogShares(ctx, projectID)
	if err != nil {
		return nil, fmt.Errorf("postgres.ReportRepo log shares: %w", err)
	}
	out := make([]domain.LogShare, len(rows))
	for i, x := range rows {
		out[i] = domain.LogShare{TaskID: x.RootTaskID, UserID: x.UserID, UserName: x.UserName, Minutes: int(x.Minutes)}
	}
	return out, nil
}
