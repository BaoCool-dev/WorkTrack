package domain

import (
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
)

// CF-06 — công việc cha, nhãn, tham số quy đổi Story Point (B1).
const (
	TaskTitleMaxRunes       = 200
	TaskDescriptionMaxRunes = 5000
	TaskLabelsMax           = 10
	// SettingStoryPointHours là khóa tham số B1: số giờ cho 1 Story Point.
	SettingStoryPointHours = "story_point_hours"
	StoryPointHoursMin     = 1
	StoryPointHoursMax     = 40
)

// storyPoints là thang Fibonacci cho phép (giả định mục C, 2026-11-20).
var storyPoints = map[int]bool{1: true, 2: true, 3: true, 5: true, 8: true, 13: true, 21: true}

// TaskLabel là nhãn gắn trên một công việc.
type TaskLabel struct {
	ID   uuid.UUID
	Name string
}

// Label là một mục trong danh mục nhãn, kèm số công việc đang gắn.
// ProjectID nil = nhãn dùng chung toàn công ty; khác nil = nhãn riêng của dự án đó.
type Label struct {
	ID        uuid.UUID
	Name      string
	ProjectID *uuid.UUID
	TaskCount int
	CreatedAt time.Time // thứ tự tạo quyết định màu nhãn trên giao diện
}

// IsShared cho biết nhãn dùng chung toàn công ty (không thuộc dự án nào).
func (l Label) IsShared() bool { return l.ProjectID == nil }

// Task là công việc (CF-06 chỉ dùng công việc cha: ParentID == nil).
type Task struct {
	ID          uuid.UUID
	ProjectID   uuid.UUID
	ProjectName string
	// ProjectStatus để giao diện báo trước khi dự án đã đóng (K1); backend vẫn tự chặn.
	ProjectStatus    ProjectStatus
	ParentID         *uuid.UUID
	ColumnID         uuid.UUID
	ColumnName       string
	StatusGroup      StatusGroup
	Title            string
	Description      string
	StoryPoint       *int
	EstimatedMinutes *int
	AssigneeID       *uuid.UUID
	AssigneeName     string
	DueDate          *time.Time
	Labels           []TaskLabel
	CreatedBy        uuid.UUID
	CreatedByName    string
	CreatedAt        time.Time
	UpdatedAt        time.Time
	// Position: thứ tự trong cột (0 = trên cùng). Version tăng mỗi lần thay đổi — chống ghi đè (CF-04).
	Position int
	Version  int
	// Giờ thực tế (CF-08), tính sẵn trong task_view:
	// LoggedMinutes là log ghi trực tiếp trên việc này; ActualMinutes = LoggedMinutes + tổng log của các con.
	LoggedMinutes int
	ActualMinutes int
	// SubtaskCount / SubtaskDoneCount: số con và số con ở nhóm done (dòng "2/3 con" trên thẻ).
	SubtaskCount     int
	SubtaskDoneCount int
}

// NormalizeTaskTitle đưa về NFC, gộp khoảng trắng; 1–200 ký tự.
func NormalizeTaskTitle(s string) (string, error) {
	n := collapse(s)
	if n == "" || utf8.RuneCountInString(n) > TaskTitleMaxRunes {
		return "", ErrInvalidTaskTitle
	}
	return n, nil
}

// NormalizeTaskDescription cắt khoảng trắng hai đầu, giữ xuống dòng; được rỗng, tối đa 5000 ký tự.
func NormalizeTaskDescription(s string) (string, error) {
	d := strings.TrimSpace(s)
	if utf8.RuneCountInString(d) > TaskDescriptionMaxRunes {
		return "", ErrInvalidTaskDescription
	}
	return d, nil
}

// ValidateStoryPoint: Story Point phải thuộc thang Fibonacci 1–21.
func ValidateStoryPoint(sp int) error {
	if !storyPoints[sp] {
		return ErrInvalidStoryPoint
	}
	return nil
}

// CheckStoryPointChange: Manager đổi Story Point được ở mọi cột TRƯỚC nhóm done.
// Vì sao khóa ở done: năng suất và tỷ lệ tuân thủ tính trên SP của việc đã xong (skill worktrack-domain);
// đổi SP sau khi nghiệm thu sẽ làm báo cáo đã chốt thay đổi ngầm. Muốn sửa thì mở lại việc trước (có lý do).
func CheckStoryPointChange(group StatusGroup, old, next *int) error {
	if group != GroupDone {
		return nil
	}
	if (old == nil) != (next == nil) || (old != nil && *old != *next) {
		return ErrStoryPointLocked
	}
	return nil
}

// CheckAssigneeChange (GV7-d): việc ở nhóm done thì không đổi người nhận.
// Vì sao: Story Point của việc đã xong được tính cho người làm; đổi người nhận sau đó làm báo cáo
// năng suất chuyển công sang người khác. Muốn giao lại thì mở lại việc trước.
func CheckAssigneeChange(group StatusGroup, old, next *uuid.UUID) error {
	if group != GroupDone {
		return nil
	}
	if (old == nil) != (next == nil) || (old != nil && *old != *next) {
		return ErrAssigneeLocked
	}
	return nil
}

// CheckDueDateLocked (GV8-d): việc ở nhóm done thì không đổi hạn chót.
// Vì sao: tỷ lệ đúng hạn so ngày hoàn thành với hạn; đổi hạn sau khi xong sẽ biến việc trễ thành đúng hạn.
func CheckDueDateLocked(group StatusGroup, old, next *time.Time) error {
	if group != GroupDone {
		return nil
	}
	if (old == nil) != (next == nil) || (old != nil && !old.Equal(*next)) {
		return ErrDueDateLocked
	}
	return nil
}

// DueDateReasonMaxLen giới hạn lý do gia hạn (đếm theo ký tự, không theo byte).
const DueDateReasonMaxLen = 500

// IsDeadlineExtension: hạn mới muộn hơn hạn cũ, hoặc bỏ hạn đang có.
// Đặt hạn lần đầu hay kéo hạn sớm lên không phải gia hạn nên không cần lý do.
func IsDeadlineExtension(old, next *time.Time) bool {
	if old == nil {
		return false
	}
	return next == nil || next.After(*old)
}

// CheckDueDateChange: gia hạn bắt buộc có lý do 1–DueDateReasonMaxLen ký tự sau khi cắt khoảng trắng.
// Vì sao: hạn bị lùi làm tỷ lệ tuân thủ đẹp hơn thực tế, nên cần biết lý do trong nhật ký hoạt động.
func CheckDueDateChange(old, next *time.Time, reason string) error {
	if !IsDeadlineExtension(old, next) {
		return nil
	}
	r := strings.TrimSpace(reason)
	if r == "" || utf8.RuneCountInString(r) > DueDateReasonMaxLen {
		return ErrDueDateReasonRequired
	}
	return nil
}

// EstimateMinutes quy đổi Story Point sang phút ước tính theo hệ số B1 (giờ / SP).
func EstimateMinutes(storyPoint, hoursPerPoint int) int { return storyPoint * hoursPerPoint * 60 }

// ValidateStoryPointHours: hệ số B1 trong khoảng 1–40 giờ.
func ValidateStoryPointHours(h int) error {
	if h < StoryPointHoursMin || h > StoryPointHoursMax {
		return ErrInvalidSetting
	}
	return nil
}

// NormalizeLabelIDs bỏ trùng (giữ thứ tự), tối đa 10 nhãn; luôn trả slice khác nil.
func NormalizeLabelIDs(ids []uuid.UUID) ([]uuid.UUID, error) {
	out := make([]uuid.UUID, 0, len(ids))
	seen := make(map[uuid.UUID]bool, len(ids))
	for _, id := range ids {
		if id == uuid.Nil {
			return nil, ErrLabelNotFound
		}
		if !seen[id] {
			seen[id] = true
			out = append(out, id)
		}
	}
	if len(out) > TaskLabelsMax {
		return nil, ErrTooManyLabels
	}
	return out, nil
}

// CanBeAssigned: chỉ Manager/Member chưa bị khóa được nhận công việc (cùng điều kiện làm thành viên dự án).
func CanBeAssigned(role Role, status UserStatus) bool {
	return (role == RoleManager || role == RoleMember) && status != UserStatusDisabled
}
