package domain

import (
	"strings"
	"unicode/utf8"

	"github.com/google/uuid"
)

// CF-04 (kéo thả Kanban) và CF-05 (giới hạn WIP) — quy tắc thuần, không I/O.
// Tầng application nạp dữ liệu (nhóm cột, luật, số WIP) rồi hỏi các hàm dưới đây.

const (
	WIPLimitDefault = 5 // BRD: mặc định 5 việc cha đang làm mỗi người
	WIPLimitMin     = 1
	WIPLimitMax     = 20
)

// ValidateWIPLimit: giới hạn WIP của dự án từ 1 đến 20 (khớp CHECK ck_project_wip_limit).
func ValidateWIPLimit(n int) error {
	if n < WIPLimitMin || n > WIPLimitMax {
		return ErrInvalidWIPLimit
	}
	return nil
}

// BoardRole quyết định người kéo thẻ dùng bộ luật nào trong workflow_transition.
//
// Vì sao không dùng thẳng vai trò hệ thống: "manager" trong bảng luật nghĩa là Manager PHỤ TRÁCH dự án.
// Một Manager khác chỉ là thành viên dự án thì không có quyền quản lý bảng → dùng luật "member".
//   - Manager phụ trách: luật manager, kéo được mọi thẻ.
//   - Thành viên (Manager/Member): luật member, chỉ kéo thẻ đang giao cho chính mình
//     (Member không giao việc cho người khác — CLAUDE.md §5.3, nên cũng không đẩy việc của người khác).
//   - CEO chỉ xem (§5.2), Admin không tham gia dự án → cấm.
//
// Việc kiểm "có là thành viên dự án không" làm trước đó ở application (canView).
func BoardRole(actorID uuid.UUID, role Role, managerID uuid.UUID, assigneeID *uuid.UUID) (TransitionRole, error) {
	if role != RoleManager && role != RoleMember {
		return "", ErrForbidden
	}
	// Xét cả vai trò: người đã bị hạ xuống Member vẫn có thể còn đứng tên phụ trách (khớp authz.RequireProjectManager).
	if role == RoleManager && actorID == managerID {
		return TransitionManager, nil
	}
	if assigneeID == nil || *assigneeID != actorID {
		return "", ErrTaskNotAssignee
	}
	return TransitionMember, nil
}

// Move mô tả một lần kéo thẻ đã nạp đủ dữ liệu để kiểm luật.
type Move struct {
	Role       TransitionRole
	From, To   StatusGroup
	SameColumn bool   // thả lại trong cùng cột = chỉ đổi thứ tự
	Allowed    bool   // có dòng (from, to, role) trong workflow_transition
	Reason     string // lý do mở lại khi kéo việc ra khỏi nhóm done
}

// ReopenReasonMaxLen giới hạn độ dài lý do mở lại việc đã xong (đếm theo ký tự, không theo byte).
const ReopenReasonMaxLen = 500

// IsReopen: kéo việc TỪ nhóm done sang nhóm khác = mở lại việc đã nghiệm thu.
func IsReopen(from, to StatusGroup) bool {
	return from == GroupDone && to != GroupDone
}

// CheckMove áp dụng luật chuyển cột (CLAUDE.md §5.5).
// Thứ tự kiểm có chủ ý: lỗi "Member vào/ra nhóm done" báo trước lỗi "không có luật" để thông điệp
// nói đúng lý do nghiệp vụ, kể cả khi luật trong CSDL đã bị sửa tay.
func CheckMove(m Move) error {
	if m.SameColumn {
		return nil // đổi thứ tự trong cột không đổi trạng thái → không qua luật
	}
	if m.Role != TransitionManager && (m.From == GroupDone || m.To == GroupDone) {
		return ErrMemberTransitionToDone
	}
	if !m.Allowed {
		return ErrTransitionNotAllowed
	}
	// Mở lại việc đã Done làm thay đổi số liệu báo cáo (việc từng tính là xong) nên bắt buộc
	// ghi lý do để người khác truy vết được trong activity_log.
	if IsReopen(m.From, m.To) {
		return ValidateReopenReason(m.Reason)
	}
	return nil
}

// ValidateReopenReason: lý do mở lại không được trống và tối đa ReopenReasonMaxLen ký tự.
func ValidateReopenReason(reason string) error {
	r := strings.TrimSpace(reason)
	if r == "" || utf8.RuneCountInString(r) > ReopenReasonMaxLen {
		return ErrReopenReasonRequired
	}
	return nil
}

// EntersWIP: việc chỉ làm tăng WIP khi đi TỪ ngoài nhóm in_progress VÀO nhóm in_progress.
// In Progress → Chờ nghiệm thu (cùng nhóm) vẫn là một việc đang làm, không đếm thêm.
func EntersWIP(from, to StatusGroup) bool {
	return to == GroupInProgress && from != GroupInProgress
}

// CheckStoryPointToStart (R02, D18): công việc cha phải có Story Point trước khi rời nhóm todo,
// sang in_progress hay thẳng sang done. Thiếu SP thì giờ dự kiến bằng 0 và báo cáo luôn hiện
// "vượt giờ"; đã Done thì không nhập SP bù được nữa.
// Công việc con không có SP (CLAUDE.md §5.4) nên không áp dụng. Mở lại việc Done không bị chặn:
// việc Done không đổi được SP, chặn ở đây sẽ làm việc thiếu SP cũ kẹt vĩnh viễn ở nhóm done.
func CheckStoryPointToStart(from, to StatusGroup, isParent bool, storyPoint *int) error {
	if !isParent || from != GroupTodo || to == GroupTodo {
		return nil
	}
	if storyPoint == nil {
		return ErrTaskStoryPointRequired
	}
	return nil
}

// CheckHoursToFinish (KPI-02): công việc gốc chỉ vào nhóm done khi đã có giờ thực tế,
// tính cả giờ của các việc con (actualMinutes = Task.ActualMinutes). Áp dụng cho mọi vai trò.
// Chỉ kiểm khi đi TỪ ngoài VÀO nhóm done: việc đã hoàn thành từ trước giữ nguyên, vẫn đổi thứ tự được.
func CheckHoursToFinish(from, to StatusGroup, isParent bool, actualMinutes int) error {
	if !isParent || from == GroupDone || to != GroupDone {
		return nil
	}
	if actualMinutes <= 0 {
		return ErrTaskHoursRequired
	}
	return nil
}

// CheckWIP chặn khi người nhận đã có đủ (hoặc vượt, nếu Manager vừa giảm giới hạn) số việc đang làm.
func CheckWIP(current, limit int) error {
	if current >= limit {
		return ErrWIPLimitReached
	}
	return nil
}

// InsertAt trả thứ tự mới của một cột sau khi đặt id vào vị trí pos (0 = đầu cột).
// id có sẵn trong ids (đổi thứ tự cùng cột) sẽ được bỏ khỏi chỗ cũ trước; pos ngoài khoảng bị kẹp lại.
func InsertAt(ids []uuid.UUID, id uuid.UUID, pos int) []uuid.UUID {
	out := make([]uuid.UUID, 0, len(ids)+1)
	for _, v := range ids {
		if v != id {
			out = append(out, v)
		}
	}
	pos = max(0, min(pos, len(out)))
	out = append(out, uuid.Nil)
	copy(out[pos+1:], out[pos:])
	out[pos] = id
	return out
}

// Loại sự kiện realtime trên bảng Kanban của một dự án.
const (
	EventTaskCreated = "task.created"
	EventTaskUpdated = "task.updated"
	EventTaskMoved   = "task.moved"
	EventPresence    = "presence"
)

// BoardEvent là một thay đổi trên bảng cần báo cho các client đang mở bảng của dự án.
// Application phát sau khi transaction commit; tầng realtime tự đổi sang định dạng gửi qua WebSocket.
// FromColumnID/ToColumnID/Position chỉ có ở task.moved.
type BoardEvent struct {
	Type         string
	ProjectID    uuid.UUID
	TaskID       uuid.UUID
	ActorID      uuid.UUID
	FromColumnID uuid.UUID
	ToColumnID   uuid.UUID
	Position     int
	Version      int
}

// LockedProject là phần cấu hình dự án đọc lại SAU khi khóa dòng dự án trong transaction.
// Vì sao không dùng bản domain.Project đã đọc trước đó: giữa lúc đọc và lúc khóa, Manager có thể vừa
// đổi giới hạn WIP (hoặc dự án đổi người phụ trách) — kiểm luật trên số cũ sẽ cho lọt hoặc chặn nhầm.
type LockedProject struct {
	ManagerID uuid.UUID
	WIPLimit  int
	Status    ProjectStatus
}

// EnsureOpen chặn mọi thao tác ghi lên công việc khi dự án đã kết thúc (#6).
// Vì sao kiểm trên bản đã khóa: Manager có thể vừa đóng dự án ngay trước lúc kéo thả.
func (lp LockedProject) EnsureOpen() error {
	if lp.Status.Closed() {
		return ErrProjectClosed
	}
	return nil
}
