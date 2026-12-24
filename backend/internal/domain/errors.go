package domain

import (
	"errors"
	"fmt"
)

// Lỗi nghiệp vụ dùng chung. Ánh xạ sang HTTP ở transport/httpapi/errors.go.
var (
	ErrForbidden       = errors.New("forbidden")
	ErrUnauthenticated = errors.New("unauthenticated")
	ErrInvalidRole     = errors.New("invalid role")

	// CF-01 — tài khoản và đăng nhập.
	ErrUserNotFound       = errors.New("user not found")
	ErrEmailTaken         = errors.New("email already taken")
	ErrPasswordTooWeak    = errors.New("password does not meet policy")
	ErrInvalidCredentials = errors.New("invalid email or password")
	ErrAccountLocked      = errors.New("account temporarily locked")
	ErrAccountNotActive   = errors.New("account not activated")
	ErrAccountDisabled    = errors.New("account disabled")
	// ErrSessionAccountDisabled: token còn hạn nhưng tài khoản đã bị khóa → phiên mất hiệu lực ngay.
	ErrSessionAccountDisabled = errors.New("session account disabled")
	ErrActivationTokenInvalid = errors.New("activation token invalid or expired")
	ErrUserAlreadyActive      = errors.New("user already active")
	ErrUserNotActive          = errors.New("user is not active")
	ErrRefreshTokenNotFound   = errors.New("refresh token not found")
	ErrEmailDeliveryFailed    = errors.New("email delivery failed")
	ErrInvalidFullName        = errors.New("full name is empty or too long")

	// CF-02 — cơ cấu tổ chức.
	ErrInvalidOrgName        = errors.New("org name is empty or too long")
	ErrDepartmentNotFound    = errors.New("department not found")
	ErrDepartmentNameTaken   = errors.New("department name already used under the same parent")
	ErrDepartmentCycle       = errors.New("department parent would create a cycle")
	ErrDepartmentHasChildren = errors.New("department has sub-departments")
	ErrDepartmentInUse       = errors.New("department has members")
	ErrJobTitleNotFound      = errors.New("job title not found")
	ErrJobTitleNameTaken     = errors.New("job title name already used")
	ErrJobTitleInUse         = errors.New("job title is assigned to users")
	ErrSkillNotFound         = errors.New("skill not found")
	ErrSkillNameTaken        = errors.New("skill name already used")
	ErrSkillInUse            = errors.New("skill is used in user profiles")
	ErrInvalidSkillLevel     = errors.New("invalid skill level")
	ErrDuplicateSkill        = errors.New("duplicate skill in profile")
	ErrTooManySkills         = errors.New("too many skills in profile")
	ErrInvalidSearch         = errors.New("search keyword too long")
	ErrInvalidUserStatus     = errors.New("invalid user status")
	ErrCannotChangeOwnRole   = errors.New("cannot change own role")
	// Khóa/mở tài khoản (CF-01): chỉ active <-> disabled, không tự khóa, giữ ít nhất 1 Admin active.
	ErrCannotLockSelf       = errors.New("cannot lock own account")
	ErrLastActiveAdmin      = errors.New("cannot lock or demote the last active admin")
	ErrUserStatusTransition = errors.New("user status does not allow this lock/unlock")

	// CF-03 — dự án và cấu hình Kanban.
	ErrProjectNotFound = errors.New("project not found")
	ErrProjectClosed   = errors.New("project is completed or cancelled")
	// ErrProjectConfigClosed bọc ErrProjectClosed (cùng mã PROJECT_CLOSED) nhưng có câu lỗi riêng
	// cho sửa cấu hình dự án (H5).
	ErrProjectConfigClosed        = fmt.Errorf("%w: project configuration is locked", ErrProjectClosed)
	ErrProjectNameTaken           = errors.New("project name already used")
	ErrInvalidProjectName         = errors.New("project name is empty or too long")
	ErrInvalidProjectDescription  = errors.New("project description too long")
	ErrInvalidProjectDates        = errors.New("project end date before start date")
	ErrInvalidProjectStatus       = errors.New("invalid project status")
	ErrInvalidProjectManager      = errors.New("project manager must be an active manager")
	ErrProjectManagerSame         = errors.New("project already managed by this user")
	ErrInvalidProjectMember       = errors.New("user cannot be added to project")
	ErrProjectMemberNotFound      = errors.New("project member not found")
	ErrCannotRemoveProjectManager = errors.New("cannot remove project manager")
	// ErrProjectMemberHasTasks: còn công việc giao cho thành viên này (FK fk_task_assignee_member, RESTRICT).
	ErrProjectMemberHasTasks  = errors.New("project member still assigned to tasks")
	ErrInvalidStatusGroup     = errors.New("invalid status group")
	ErrInvalidColumnName      = errors.New("column name is empty or too long")
	ErrColumnNameTaken        = errors.New("column name already used in board")
	ErrColumnCount            = errors.New("board must have 2 to 8 columns")
	ErrBoardNeedsDoneColumn   = errors.New("board needs at least one done column")
	ErrColumnNotFound         = errors.New("column not found")
	ErrColumnHasTasks         = errors.New("column still has tasks")
	ErrColumnGroupHasTasks    = errors.New("cannot change status group of a column that still has tasks")
	ErrColumnHasReviews       = errors.New("column is referenced by review history")
	ErrInvalidColumnOrder     = errors.New("column order must list every column once")
	ErrInvalidTransition      = errors.New("transition must connect two different columns")
	ErrInvalidTransitionRole  = errors.New("invalid transition role")
	ErrMemberTransitionToDone = errors.New("member cannot move tasks into done group")
	ErrDuplicateTransition    = errors.New("duplicate transition")

	// CF-06 — công việc cha, nhãn, tham số hệ thống.
	ErrTaskNotFound           = errors.New("task not found")
	ErrInvalidTaskTitle       = errors.New("task title is empty or too long")
	ErrInvalidTaskDescription = errors.New("task description too long")
	ErrInvalidStoryPoint      = errors.New("story point must be one of 1, 2, 3, 5, 8, 13, 21")
	ErrStoryPointLocked       = errors.New("story point cannot change once the task is done")
	// GV7 (d), GV8 (d): việc đã ở nhóm done thì khóa người nhận và hạn chót như khóa Story Point,
	// để SP đã chốt không chuyển sang người khác và dấu vết trễ hạn không bị xóa.
	ErrAssigneeLocked         = errors.New("assignee cannot change once the task is done")
	ErrDueDateLocked          = errors.New("due date cannot change once the task is done")
	ErrDueDateReasonRequired  = errors.New("due date extension reason required")
	ErrTooManyLabels          = errors.New("too many labels on task")
	ErrLabelNotFound          = errors.New("label not found")
	ErrLabelNameTaken         = errors.New("label name already used")
	ErrLabelInUse             = errors.New("label is attached to tasks")
	ErrLabelOtherProject      = errors.New("label belongs to another project")
	ErrInvalidAssignee        = errors.New("assignee must be an active manager or member of the project")
	ErrTaskAlreadyAssigned    = errors.New("task already has an assignee")
	ErrTaskNotClaimable       = errors.New("only unassigned tasks in a todo column can be claimed")
	ErrBoardNeedsTodoColumn   = errors.New("board needs a todo column to create tasks")
	ErrInvalidSetting         = errors.New("invalid setting value")
	ErrSettingProjectsRunning = errors.New("setting is locked while projects are running")

	// CF-04, CF-05 — kéo thả Kanban, giới hạn WIP.
	ErrTransitionNotAllowed   = errors.New("transition not allowed for this role")
	ErrReopenReasonRequired   = errors.New("reopen reason required")
	ErrTaskStoryPointRequired = errors.New("parent task needs a story point before it can start") // R02
	ErrTaskHoursRequired      = errors.New("root task needs logged time before it can finish")    // KPI-02
	ErrTaskNotAssignee        = errors.New("only the assignee or project manager can move this task")
	ErrTaskVersionConflict    = errors.New("task was changed by someone else")
	ErrWIPLimitReached        = errors.New("assignee reached the project WIP limit")
	ErrInvalidWIPLimit        = errors.New("WIP limit must be between 1 and 20")

	// CF-07 — công việc con, bình luận, thông báo.
	ErrSubtaskNotAllowed    = errors.New("only the project manager or the assignee can change subtasks")
	ErrSubtaskParentNotRoot = errors.New("subtask parent must be a root task")
	ErrInvalidComment       = errors.New("comment is empty or too long")
	ErrNotificationNotFound = errors.New("notification not found")
	// Lỗi A8: xóa việc đã có giờ log làm mất dữ liệu bảng công nên bị chặn.
	ErrTaskHasTimeLogs = errors.New("task has logged time and cannot be deleted")

	// CF-08 — Log time.
	ErrInvalidLogMinutes = errors.New("logged minutes must be between 1 and 1440")
	ErrInvalidLogNote    = errors.New("time log note is empty or too long")
	ErrInvalidLogDate    = errors.New("work date must not be in the future or before the task was created")
	ErrTimeLogClosed     = errors.New("task has been done for more than 24 hours")
	// KPI-02: xóa dòng giờ cuối của việc gốc đã hoàn thành sẽ đưa tổng về 0.
	ErrLastTimeLogOnDone = errors.New("done root task must keep at least one time log")
	// H1: tổng phút một người log trong một ngày vượt 1440.
	ErrDailyLogLimit     = errors.New("total logged minutes of a user in one day exceed 1440")
	ErrTimeLogNotAllowed = errors.New("only the project manager or the assignee can log time")
	ErrTimeLogNotFound   = errors.New("time log not found")

	// CF-09 — nghiệm thu.
	ErrTaskNotInReview     = errors.New("task is not waiting for review")
	ErrInvalidReviewReason = errors.New("reject reason is empty or too long")

	// CF-12 — Trợ lý AI.
	ErrInvalidAIRequirement = errors.New("ai requirement is too short or too long")
	ErrAITimeout            = errors.New("ai assistant timed out")
	ErrAIUnavailable        = errors.New("ai assistant is unavailable")
	ErrAIBadOutput          = errors.New("ai assistant returned invalid output")
	ErrAINoCandidates       = errors.New("project has no member to suggest")
	ErrAISuggestRootOnly    = errors.New("ai assignee suggestion only for root tasks")
	ErrAIDisabled           = errors.New("ai assistant is disabled")
	ErrInvalidAIModel       = errors.New("ai model is not in the allowed list")
	ErrInvalidAITimeout     = errors.New("ai timeout must be between 5 and 29 seconds")

	// CF-13, UC13, R07 — chu kỳ làm việc.
	ErrSprintNotFound          = errors.New("sprint not found")
	ErrSprintAlreadyActive     = errors.New("project already has an active sprint")
	ErrSprintInvalidTransition = errors.New("sprint status can only go planned -> active -> closed")
	ErrSprintNameInvalid       = errors.New("sprint name must have 1..100 characters")
	ErrSprintGoalTooLong       = errors.New("sprint goal is too long")
	ErrSprintDatesInvalid      = errors.New("sprint end date must not be before start date")
)
