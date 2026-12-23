// Package activity khai báo cổng ghi nhật ký thao tác (YCPCN-15).
//
// Quyết định người dùng chốt 2026-12-12 (docs/decisions.md): mọi thao tác ghi
// dữ liệu chính phải có log để truy vết. Log được ghi trong CÙNG transaction
// với thao tác chính, nên use case lấy Logger từ chính transaction đang chạy
// (adapter tạo trên pgx.Tx), không mở kết nối riêng: thao tác rollback thì
// log cũng mất, thao tác commit thì chắc chắn có log.
package activity

import (
	"context"

	"github.com/google/uuid"
)

// Action là loại thao tác. Danh sách khớp CHECK ck_activity_log_action ở CSDL.
type Action string

// Các thao tác được ghi log.
const (
	ActionCreate       Action = "create"
	ActionUpdate       Action = "update"
	ActionDelete       Action = "delete"
	ActionMove         Action = "move"
	ActionAssign       Action = "assign"
	ActionApprove      Action = "approve"
	ActionReject       Action = "reject"
	ActionAddMember    Action = "add_member"
	ActionRemoveMember Action = "remove_member"
	ActionLock         Action = "lock"
	ActionUnlock       Action = "unlock"
	ActionAttach       Action = "attach"  // gắn nhãn vào việc
	ActionDetach       Action = "detach"  // gỡ nhãn khỏi việc
	ActionReorder      Action = "reorder" // sắp xếp lại thứ tự cột
)

// EntityType là loại đối tượng bị tác động. Khớp CHECK ck_activity_log_entity_type.
type EntityType string

// Các loại đối tượng được ghi log.
const (
	EntityUser               EntityType = "user"
	EntityDepartment         EntityType = "department"
	EntityJobTitle           EntityType = "job_title"
	EntitySkill              EntityType = "skill"
	EntityProject            EntityType = "project"
	EntityProjectMember      EntityType = "project_member"
	EntityBoardColumn        EntityType = "board_column"
	EntityWorkflowTransition EntityType = "workflow_transition"
	EntityTask               EntityType = "task"
	EntityTaskComment        EntityType = "task_comment"
	EntityLabel              EntityType = "label"
	EntityTimeLog            EntityType = "time_log"
	EntityTaskReview         EntityType = "task_review"
	EntitySystemSetting      EntityType = "system_setting"
	EntitySprint             EntityType = "sprint" // CF-13
)

// Entry là một dòng nhật ký. ProjectID nil khi thao tác không thuộc dự án nào
// (ví dụ quản lý người dùng, phòng ban).
type Entry struct {
	ActorID    uuid.UUID
	Action     Action
	EntityType EntityType
	EntityID   uuid.UUID
	ProjectID  *uuid.UUID
	Detail     string
}

// Logger ghi một dòng nhật ký. Chỉ có thao tác thêm: nhật ký không sửa, không xóa.
type Logger interface {
	Log(ctx context.Context, e Entry) error
}
