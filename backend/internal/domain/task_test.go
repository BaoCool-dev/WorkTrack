package domain_test

import (
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

func TestNormalizeTaskTitle_CF06(t *testing.T) {
	tests := []struct {
		name, in, want string
		err            error
	}{
		{"hợp lệ", "Thiết kế màn hình đăng nhập", "Thiết kế màn hình đăng nhập", nil},
		{"gộp khoảng trắng", "  API   danh sách\tviệc ", "API danh sách việc", nil},
		{"dấu tổ hợp NFD về NFC", "Thiết kế", "Thiết kế", nil},
		{"200 ký tự NFD đếm sau khi về NFC", strings.Repeat("ộ", 200), strings.Repeat("ộ", 200), nil},
		{"rỗng", "", "", domain.ErrInvalidTaskTitle},
		{"chỉ khoảng trắng", " \t ", "", domain.ErrInvalidTaskTitle},
		{"đúng 200 rune", strings.Repeat("ộ", 200), strings.Repeat("ộ", 200), nil},
		{"201 rune", strings.Repeat("a", 201), "", domain.ErrInvalidTaskTitle},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := domain.NormalizeTaskTitle(tt.in)
			if !errors.Is(err, tt.err) || got != tt.want {
				t.Fatalf("NormalizeTaskTitle(%q) = %q, %v; want %q, %v", tt.in, got, err, tt.want, tt.err)
			}
		})
	}
}

func TestNormalizeTaskDescription_CF06(t *testing.T) {
	if got, err := domain.NormalizeTaskDescription("  mô tả\n  dòng 2  "); err != nil || got != "mô tả\n  dòng 2" {
		t.Fatalf("got %q, %v", got, err)
	}
	if got, err := domain.NormalizeTaskDescription(""); err != nil || got != "" {
		t.Fatalf("rỗng phải hợp lệ, got %q, %v", got, err)
	}
	if _, err := domain.NormalizeTaskDescription(strings.Repeat("ạ", 5000)); err != nil {
		t.Fatalf("5000 rune phải hợp lệ: %v", err)
	}
	if _, err := domain.NormalizeTaskDescription(strings.Repeat("a", 5001)); !errors.Is(err, domain.ErrInvalidTaskDescription) {
		t.Fatalf("5001 rune phải lỗi, got %v", err)
	}
}

func TestValidateStoryPoint_CF06(t *testing.T) {
	for _, sp := range []int{1, 2, 3, 5, 8, 13, 21} {
		if err := domain.ValidateStoryPoint(sp); err != nil {
			t.Fatalf("SP %d phải hợp lệ: %v", sp, err)
		}
	}
	for _, sp := range []int{-1, 0, 4, 6, 20, 34, 100} {
		if err := domain.ValidateStoryPoint(sp); !errors.Is(err, domain.ErrInvalidStoryPoint) {
			t.Fatalf("SP %d phải lỗi, got %v", sp, err)
		}
	}
}

func TestEstimateMinutes_CF06_B1(t *testing.T) {
	tests := []struct {
		sp, hours, want int
	}{
		{1, 4, 240}, // B1 mặc định: 1 SP = 4 giờ
		{3, 4, 720}, // 12 giờ
		{21, 4, 5040},
		{5, 1, 300},
		{8, 40, 19200},
	}
	for _, tt := range tests {
		if got := domain.EstimateMinutes(tt.sp, tt.hours); got != tt.want {
			t.Fatalf("EstimateMinutes(%d, %d) = %d; want %d", tt.sp, tt.hours, got, tt.want)
		}
	}
}

func TestValidateStoryPointHours_CF06_B1(t *testing.T) {
	for _, h := range []int{1, 4, 40} {
		if err := domain.ValidateStoryPointHours(h); err != nil {
			t.Fatalf("%d giờ phải hợp lệ: %v", h, err)
		}
	}
	for _, h := range []int{-4, 0, 41} {
		if err := domain.ValidateStoryPointHours(h); !errors.Is(err, domain.ErrInvalidSetting) {
			t.Fatalf("%d giờ phải lỗi, got %v", h, err)
		}
	}
}

func TestNormalizeLabelIDs_CF06(t *testing.T) {
	a, b := uuid.New(), uuid.New()
	got, err := domain.NormalizeLabelIDs([]uuid.UUID{a, b, a})
	if err != nil || len(got) != 2 || got[0] != a || got[1] != b {
		t.Fatalf("bỏ trùng giữ thứ tự: got %v, %v", got, err)
	}
	if got, err := domain.NormalizeLabelIDs(nil); err != nil || len(got) != 0 || got == nil {
		t.Fatalf("nil → slice rỗng khác nil: got %#v, %v", got, err)
	}
	many := make([]uuid.UUID, domain.TaskLabelsMax+1)
	for i := range many {
		many[i] = uuid.New()
	}
	if _, err := domain.NormalizeLabelIDs(many[:domain.TaskLabelsMax]); err != nil {
		t.Fatalf("đúng %d nhãn phải hợp lệ: %v", domain.TaskLabelsMax, err)
	}
	if _, err := domain.NormalizeLabelIDs(many); !errors.Is(err, domain.ErrTooManyLabels) {
		t.Fatalf("quá %d nhãn phải lỗi, got %v", domain.TaskLabelsMax, err)
	}
	if _, err := domain.NormalizeLabelIDs([]uuid.UUID{uuid.Nil}); !errors.Is(err, domain.ErrLabelNotFound) {
		t.Fatalf("uuid rỗng phải lỗi, got %v", err)
	}
}

func TestCanBeAssigned_CF06(t *testing.T) {
	tests := []struct {
		role   domain.Role
		status domain.UserStatus
		want   bool
	}{
		{domain.RoleMember, domain.UserStatusActive, true},
		{domain.RoleManager, domain.UserStatusActive, true},
		{domain.RoleMember, domain.UserStatusPending, true},
		{domain.RoleMember, domain.UserStatusDisabled, false},
		{domain.RoleCEO, domain.UserStatusActive, false},
		{domain.RoleAdmin, domain.UserStatusActive, false},
	}
	for _, tt := range tests {
		if got := domain.CanBeAssigned(tt.role, tt.status); got != tt.want {
			t.Fatalf("CanBeAssigned(%s, %s) = %v; want %v", tt.role, tt.status, got, tt.want)
		}
	}
}

func TestCheckStoryPointChange_CF06(t *testing.T) {
	three, five := 3, 5
	tests := []struct {
		name      string
		group     domain.StatusGroup
		old, next *int
		want      error
	}{
		{"todo đổi SP", domain.GroupTodo, &three, &five, nil},
		{"in_progress đổi SP", domain.GroupInProgress, &three, &five, nil},
		{"done giữ nguyên SP", domain.GroupDone, &three, &three, nil},
		{"done cả hai rỗng", domain.GroupDone, nil, nil, nil},
		{"done đổi SP", domain.GroupDone, &three, &five, domain.ErrStoryPointLocked},
		{"done bỏ SP", domain.GroupDone, &three, nil, domain.ErrStoryPointLocked},
		{"done thêm SP", domain.GroupDone, nil, &five, domain.ErrStoryPointLocked},
	}
	for _, tt := range tests {
		if got := domain.CheckStoryPointChange(tt.group, tt.old, tt.next); !errors.Is(got, tt.want) {
			t.Errorf("%s: got %v, want %v", tt.name, got, tt.want)
		}
	}
}

// GV7-d: bảng quyết định nhóm cột × thay đổi người nhận.
func TestCheckAssigneeChange_GV7(t *testing.T) {
	a, b := uuid.New(), uuid.New()
	a2 := a // cùng giá trị, khác con trỏ
	tests := []struct {
		name      string
		group     domain.StatusGroup
		old, next *uuid.UUID
		want      error
	}{
		{"todo đổi người", domain.GroupTodo, &a, &b, nil},
		{"in_progress đổi người", domain.GroupInProgress, &a, &b, nil},
		{"done giữ nguyên", domain.GroupDone, &a, &a2, nil},
		{"done cả hai rỗng", domain.GroupDone, nil, nil, nil},
		{"done đổi người", domain.GroupDone, &a, &b, domain.ErrAssigneeLocked},
		{"done bỏ giao", domain.GroupDone, &a, nil, domain.ErrAssigneeLocked},
		{"done giao mới", domain.GroupDone, nil, &b, domain.ErrAssigneeLocked},
	}
	for _, tt := range tests {
		if got := domain.CheckAssigneeChange(tt.group, tt.old, tt.next); !errors.Is(got, tt.want) {
			t.Errorf("%s: got %v, want %v", tt.name, got, tt.want)
		}
	}
}

// GV8-d: bảng quyết định nhóm cột × thay đổi hạn chót.
func TestCheckDueDateLocked_GV8(t *testing.T) {
	d := func(day int) *time.Time { v := time.Date(2026, 12, day, 0, 0, 0, 0, time.UTC); return &v }
	sameInstantOtherZone := d(20).In(time.FixedZone("ICT", 7*3600))
	tests := []struct {
		name      string
		group     domain.StatusGroup
		old, next *time.Time
		want      error
	}{
		{"todo đổi hạn", domain.GroupTodo, d(20), d(25), nil},
		{"in_progress bỏ hạn", domain.GroupInProgress, d(20), nil, nil},
		{"done giữ nguyên", domain.GroupDone, d(20), d(20), nil},
		{"done cùng thời điểm khác múi giờ", domain.GroupDone, d(20), &sameInstantOtherZone, nil},
		{"done cả hai rỗng", domain.GroupDone, nil, nil, nil},
		{"done lùi hạn", domain.GroupDone, d(20), d(25), domain.ErrDueDateLocked},
		{"done kéo hạn sớm", domain.GroupDone, d(20), d(19), domain.ErrDueDateLocked},
		{"done bỏ hạn", domain.GroupDone, d(20), nil, domain.ErrDueDateLocked},
		{"done đặt hạn mới", domain.GroupDone, nil, d(20), domain.ErrDueDateLocked},
	}
	for _, tt := range tests {
		if got := domain.CheckDueDateLocked(tt.group, tt.old, tt.next); !errors.Is(got, tt.want) {
			t.Errorf("%s: got %v, want %v", tt.name, got, tt.want)
		}
	}
}

func TestCheckDueDateChange_CF06(t *testing.T) {
	d := func(day int) *time.Time { v := time.Date(2026, 12, day, 0, 0, 0, 0, time.UTC); return &v }
	long := strings.Repeat("ạ", domain.DueDateReasonMaxLen+1)
	cases := []struct {
		name      string
		old, next *time.Time
		reason    string
		want      error
	}{
		{"đặt hạn lần đầu", nil, d(20), "", nil},
		{"kéo hạn sớm lên", d(20), d(15), "", nil},
		{"giữ nguyên hạn", d(20), d(20), "", nil},
		{"gia hạn không lý do", d(20), d(25), "", domain.ErrDueDateReasonRequired},
		{"gia hạn lý do toàn khoảng trắng", d(20), d(25), "   ", domain.ErrDueDateReasonRequired},
		{"gia hạn lý do quá dài", d(20), d(25), long, domain.ErrDueDateReasonRequired},
		{"gia hạn có lý do", d(20), d(25), "Khách đổi yêu cầu", nil},
		{"bỏ hạn không lý do", d(20), nil, "", domain.ErrDueDateReasonRequired},
		{"lý do đúng 500 ký tự", d(20), d(25), long[:len(long)-len("ạ")], nil},
	}
	for _, c := range cases {
		if err := domain.CheckDueDateChange(c.old, c.next, c.reason); !errors.Is(err, c.want) {
			t.Errorf("%s: got %v want %v", c.name, err, c.want)
		}
	}
}
