package domain_test

import (
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

func day(y int, m time.Month, d int) time.Time { return time.Date(y, m, d, 0, 0, 0, 0, time.UTC) }

func TestNewSprint_Validation_CF13(t *testing.T) {
	pid := uuid.New()
	start := day(2026, 12, 1)
	goal := "  Hoàn thành đăng nhập  "
	blank := "   "
	long := strings.Repeat("a", domain.SprintGoalMaxRunes+1)
	cases := []struct {
		name       string
		inName     string
		goal       *string
		start, end time.Time
		want       error
	}{
		{"hợp lệ, mục tiêu được cắt khoảng trắng", "  Chu   kỳ 1 ", &goal, start, day(2026, 12, 14), nil},
		{"end = start hợp lệ (biên)", "Chu kỳ 1", nil, start, start, nil},
		{"tên rỗng", "", nil, start, day(2026, 12, 14), domain.ErrSprintNameInvalid},
		{"tên chỉ khoảng trắng", "   ", nil, start, day(2026, 12, 14), domain.ErrSprintNameInvalid},
		{"tên 101 ký tự", strings.Repeat("x", 101), nil, start, day(2026, 12, 14), domain.ErrSprintNameInvalid},
		{"ngày kết thúc trước ngày bắt đầu", "Chu kỳ 1", nil, start, day(2026, 11, 30), domain.ErrSprintDatesInvalid},
		{"mục tiêu quá dài", "Chu kỳ 1", &long, start, start, domain.ErrSprintGoalTooLong},
		{"mục tiêu rỗng = không có", "Chu kỳ 1", &blank, start, start, nil},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			s, err := domain.NewSprint(pid, tc.inName, tc.goal, tc.start, tc.end)
			if !errors.Is(err, tc.want) {
				t.Fatalf("err = %v, want %v", err, tc.want)
			}
			if err != nil {
				return
			}
			if s.Status != domain.SprintPlanned || s.ProjectID != pid {
				t.Fatalf("status/project sai: %+v", s)
			}
			if strings.Contains(s.Name, "  ") || strings.HasPrefix(s.Name, " ") {
				t.Fatalf("tên chưa chuẩn hóa: %q", s.Name)
			}
		})
	}
	s, _ := domain.NewSprint(pid, "x", &goal, start, start)
	if s.Goal == nil || *s.Goal != "Hoàn thành đăng nhập" {
		t.Fatalf("goal = %v", s.Goal)
	}
	s, _ = domain.NewSprint(pid, "x", &blank, start, start)
	if s.Goal != nil {
		t.Fatalf("goal rỗng phải thành nil, got %q", *s.Goal)
	}
}

func TestSprint_Transitions_CF13(t *testing.T) {
	now := time.Date(2026, 12, 21, 3, 0, 0, 0, time.UTC)
	type op func(*domain.Sprint, time.Time) error
	activate := op((*domain.Sprint).Activate)
	closeOp := op((*domain.Sprint).Close)
	cases := []struct {
		name string
		from domain.SprintStatus
		do   op
		to   domain.SprintStatus
		err  error
	}{
		{"planned → active", domain.SprintPlanned, activate, domain.SprintActive, nil},
		{"active → closed", domain.SprintActive, closeOp, domain.SprintClosed, nil},
		{"planned → closed bị chặn", domain.SprintPlanned, closeOp, domain.SprintPlanned, domain.ErrSprintInvalidTransition},
		{"active → active bị chặn", domain.SprintActive, activate, domain.SprintActive, domain.ErrSprintInvalidTransition},
		{"closed → active bị chặn", domain.SprintClosed, activate, domain.SprintClosed, domain.ErrSprintInvalidTransition},
		{"closed → closed bị chặn", domain.SprintClosed, closeOp, domain.SprintClosed, domain.ErrSprintInvalidTransition},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			s := domain.Sprint{Status: tc.from}
			err := tc.do(&s, now)
			if !errors.Is(err, tc.err) {
				t.Fatalf("err = %v, want %v", err, tc.err)
			}
			if s.Status != tc.to {
				t.Fatalf("status = %s, want %s", s.Status, tc.to)
			}
		})
	}
	s := domain.Sprint{Status: domain.SprintPlanned}
	_ = s.Activate(now)
	_ = s.Close(now.Add(time.Hour))
	if s.ActivatedAt == nil || !s.ActivatedAt.Equal(now) || s.ClosedAt == nil || !s.ClosedAt.Equal(now.Add(time.Hour)) {
		t.Fatalf("mốc thời gian sai: %+v", s)
	}
}

func TestSprint_ReportPeriod_CF13(t *testing.T) {
	start, end := day(2026, 12, 7), day(2026, 12, 20)
	// 21/12 17:30 UTC = 22/12 00:30 giờ VN → "hôm nay" là 22/12.
	cases := []struct {
		name     string
		status   domain.SprintStatus
		now      time.Time
		from, to time.Time
	}{
		{"đã đóng, không rõ closed_at: trọn khoảng", domain.SprintClosed, day(2027, 1, 5), start, end},
		{"kế hoạch: trọn khoảng", domain.SprintPlanned, day(2026, 12, 1), start, end},
		{"đang chạy, giữa kỳ: đến hôm nay", domain.SprintActive, time.Date(2026, 12, 10, 5, 0, 0, 0, time.UTC), start, day(2026, 12, 10)},
		{"đang chạy, ngày VN khác ngày UTC", domain.SprintActive, time.Date(2026, 12, 9, 17, 30, 0, 0, time.UTC), start, day(2026, 12, 10)},
		{"đang chạy, quá hạn: đến end_date", domain.SprintActive, day(2026, 12, 25), start, end},
		{"đang chạy, trước ngày bắt đầu: to = from", domain.SprintActive, day(2026, 12, 1), start, start},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			s := domain.Sprint{StartDate: start, EndDate: end, Status: tc.status}
			from, to := s.ReportPeriod(tc.now)
			if !from.Equal(tc.from) || !to.Equal(tc.to) {
				t.Fatalf("got [%s, %s], want [%s, %s]", from, to, tc.from, tc.to)
			}
		})
	}

	// Chu kỳ đã đóng: đầu cuối = min(EndDate, ngày đóng theo giờ VN); now không ảnh hưởng.
	at := func(m time.Month, d, h, mi int) *time.Time {
		x := time.Date(2026, m, d, h, mi, 0, 0, time.UTC)
		return &x
	}
	closedCases := []struct {
		name     string
		closedAt *time.Time
		to       time.Time
	}{
		{"đóng sớm 12/12", at(12, 12, 3, 0), day(2026, 12, 12)},
		{"đóng 11/12 17:30 UTC = 12/12 00:30 giờ VN", at(12, 11, 17, 30), day(2026, 12, 12)},
		{"đóng đúng ngày cuối", at(12, 20, 3, 0), end},
		{"đóng muộn sau end_date: giữ end_date", at(12, 23, 3, 0), end},
		{"đóng trước ngày bắt đầu: to = from", at(12, 5, 3, 0), start},
	}
	for _, tc := range closedCases {
		t.Run(tc.name, func(t *testing.T) {
			s := domain.Sprint{StartDate: start, EndDate: end, Status: domain.SprintClosed, ClosedAt: tc.closedAt}
			from, to := s.ReportPeriod(day(2027, 1, 5))
			if !from.Equal(start) || !to.Equal(tc.to) {
				t.Fatalf("got [%s, %s], want [%s, %s]", from, to, start, tc.to)
			}
		})
	}
}
