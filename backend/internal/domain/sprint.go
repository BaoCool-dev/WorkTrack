package domain

import (
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"golang.org/x/text/unicode/norm"
)

// SprintStatus là trạng thái chu kỳ làm việc (CF-13, UC13). Chỉ đi một chiều planned → active → closed.
type SprintStatus string

// Các trạng thái chu kỳ — khớp CHECK ck_sprint_status.
const (
	SprintPlanned SprintStatus = "planned"
	SprintActive  SprintStatus = "active"
	SprintClosed  SprintStatus = "closed"
)

// SprintGoalMaxRunes giới hạn độ dài mục tiêu chu kỳ (tên dùng OrgNameMaxRunes như nhãn, phòng ban).
const SprintGoalMaxRunes = 500

// Sprint là một chu kỳ làm việc của dự án (Scrumban). StartDate, EndDate là ngày lịch (UTC 00:00).
type Sprint struct {
	ID          uuid.UUID
	ProjectID   uuid.UUID
	Name        string
	Goal        *string
	StartDate   time.Time
	EndDate     time.Time
	Status      SprintStatus
	CreatedAt   time.Time
	UpdatedAt   time.Time
	ActivatedAt *time.Time
	ClosedAt    *time.Time
}

// NewSprint kiểm và chuẩn hóa dữ liệu tạo chu kỳ: tên 1..100 ký tự (NFC, gộp khoảng trắng),
// mục tiêu tùy chọn (rỗng = không có), ngày kết thúc không trước ngày bắt đầu. Trạng thái ban đầu planned.
func NewSprint(projectID uuid.UUID, name string, goal *string, start, end time.Time) (Sprint, error) {
	n := strings.Join(strings.Fields(norm.NFC.String(name)), " ")
	if n == "" || utf8.RuneCountInString(n) > OrgNameMaxRunes {
		return Sprint{}, ErrSprintNameInvalid
	}
	var g *string
	if goal != nil {
		if v := strings.TrimSpace(norm.NFC.String(*goal)); v != "" {
			if utf8.RuneCountInString(v) > SprintGoalMaxRunes {
				return Sprint{}, ErrSprintGoalTooLong
			}
			g = &v
		}
	}
	s, e := dateOnly(start), dateOnly(end)
	if e.Before(s) {
		return Sprint{}, ErrSprintDatesInvalid
	}
	return Sprint{ProjectID: projectID, Name: n, Goal: g, StartDate: s, EndDate: e, Status: SprintPlanned}, nil
}

// Activate chuyển planned → active. Mọi trạng thái khác → ErrSprintInvalidTransition.
// R07 (tối đa một chu kỳ active mỗi dự án) cần dữ liệu cả dự án nên kiểm ở tầng application + chỉ mục.
func (s *Sprint) Activate(now time.Time) error {
	if s.Status != SprintPlanned {
		return ErrSprintInvalidTransition
	}
	s.Status = SprintActive
	s.ActivatedAt = &now
	return nil
}

// Close chuyển active → closed. Không cho đóng chu kỳ chưa từng chạy hoặc đã đóng.
func (s *Sprint) Close(now time.Time) error {
	if s.Status != SprintActive {
		return ErrSprintInvalidTransition
	}
	s.Status = SprintClosed
	s.ClosedAt = &now
	return nil
}

// ReportPeriod trả khoảng ngày để lọc báo cáo CF-10 theo chu kỳ: [StartDate, EndDate], trong đó
//   - chu kỳ đang chạy: đầu cuối là hôm nay (giờ VN) nếu hôm nay sớm hơn EndDate;
//   - chu kỳ đã đóng: đầu cuối là ngày đóng thật (ClosedAt, giờ VN) nếu đóng sớm — việc Done sau khi
//     đóng thuộc chu kỳ sau, không bị đếm ở cả hai.
//
// Đầu cuối rơi trước StartDate (chưa tới ngày bắt đầu đã đóng/đang chạy) thì giữ to = from.
func (s Sprint) ReportPeriod(now time.Time) (from, to time.Time) {
	from, to = s.StartDate, s.EndDate
	var cut *time.Time
	switch {
	case s.Status == SprintActive:
		cut = &now
	case s.Status == SprintClosed && s.ClosedAt != nil:
		cut = s.ClosedAt
	}
	if cut == nil {
		return from, to
	}
	if d := vnDate(*cut); d.Before(to) {
		to = d
	}
	if to.Before(from) {
		to = from
	}
	return from, to
}
