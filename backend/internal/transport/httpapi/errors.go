package httpapi

import (
	"context"
	"errors"
	"log/slog"
	"net/http"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// errorBody là định dạng lỗi chuẩn: {"error":{"code":"X","message":"..."}}.
type errorBody struct {
	Error errorDetail `json:"error"`
}

type errorDetail struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

// httpError mang sẵn status + mã lỗi + thông điệp tiếng Việt cho người dùng.
type httpError struct {
	status int
	code   string
	msg    string
}

func (e *httpError) Error() string { return e.code + ": " + e.msg }

func errBadRequest(code, msg string) *httpError {
	return &httpError{status: http.StatusBadRequest, code: code, msg: msg}
}

var (
	errDBUnavailable = &httpError{
		status: http.StatusServiceUnavailable,
		code:   "DB_UNAVAILABLE",
		msg:    "Không kết nối được cơ sở dữ liệu",
	}
	errValidation = errBadRequest("VALIDATION_FAILED", "Dữ liệu gửi lên không hợp lệ. Hãy kiểm tra lại các ô đang báo lỗi rồi gửi lại.")
	errBadJSON    = errBadRequest("INVALID_JSON", "Nội dung yêu cầu không đúng định dạng JSON")
)

// forbiddenHint nối vào mọi lỗi 403 về QUYỀN (không phải trạng thái tài khoản) để người dùng biết làm gì tiếp:
// bị chặn vì vai trò/dự án thì chỉ Quản lý dự án hoặc Quản trị viên mới cấp lại được (nhận xét giảng viên 13/12).
const forbiddenHint = " Nếu cần quyền này, hãy liên hệ Quản lý dự án hoặc Quản trị viên."

// domainErrors ánh xạ lỗi nghiệp vụ → HTTP. Thông điệp không lộ email có tồn tại hay không.
var domainErrors = []struct {
	err error
	he  httpError
}{
	{domain.ErrUnauthenticated, httpError{http.StatusUnauthorized, "UNAUTHENTICATED", "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại"}},
	{domain.ErrForbidden, httpError{http.StatusForbidden, "FORBIDDEN", "Bạn không có quyền thực hiện thao tác này." + forbiddenHint}},
	{domain.ErrInvalidCredentials, httpError{http.StatusUnauthorized, "AUTH_INVALID_CREDENTIALS", "Email hoặc mật khẩu không đúng"}},
	{domain.ErrAccountLocked, httpError{http.StatusLocked, "AUTH_ACCOUNT_LOCKED", "Tài khoản tạm khóa 15 phút do nhập sai mật khẩu nhiều lần"}},
	{domain.ErrAccountNotActive, httpError{http.StatusForbidden, "AUTH_ACCOUNT_NOT_ACTIVE", "Tài khoản chưa được kích hoạt, vui lòng kiểm tra email"}},
	{domain.ErrSessionAccountDisabled, httpError{http.StatusUnauthorized, "ACCOUNT_DISABLED", "Tài khoản đã bị khóa, vui lòng liên hệ Quản trị viên"}},
	{domain.ErrAccountDisabled, httpError{http.StatusForbidden, "AUTH_ACCOUNT_DISABLED", "Tài khoản đã bị vô hiệu hóa, vui lòng liên hệ Quản trị viên"}},
	{domain.ErrActivationTokenInvalid, httpError{http.StatusBadRequest, "ACTIVATION_TOKEN_INVALID", "Liên kết không hợp lệ hoặc đã hết hạn"}},
	{domain.ErrPasswordTooWeak, httpError{http.StatusUnprocessableEntity, "PASSWORD_TOO_WEAK", "Mật khẩu cần tối thiểu 8 ký tự, có cả chữ và số"}},
	{domain.ErrEmailTaken, httpError{http.StatusConflict, "USER_EMAIL_TAKEN", "Email này đã có tài khoản. Hãy tìm người đó trong Danh sách nhân sự hoặc dùng email khác."}},
	{domain.ErrInvalidRole, httpError{http.StatusUnprocessableEntity, "USER_ROLE_INVALID", "Vai trò không hợp lệ"}},
	{domain.ErrInvalidFullName, httpError{http.StatusUnprocessableEntity, "USER_FULL_NAME_INVALID", "Họ tên không được để trống và tối đa 100 ký tự"}},
	{domain.ErrUserNotFound, httpError{http.StatusNotFound, "USER_NOT_FOUND", "Không tìm thấy tài khoản"}},
	{domain.ErrUserAlreadyActive, httpError{http.StatusConflict, "USER_ALREADY_ACTIVE", "Tài khoản đã được kích hoạt"}},
	{domain.ErrUserNotActive, httpError{http.StatusConflict, "USER_NOT_ACTIVE", "Chỉ gửi được link đặt lại mật khẩu cho tài khoản đang hoạt động"}},
	{domain.ErrEmailDeliveryFailed, httpError{http.StatusBadGateway, "EMAIL_DELIVERY_FAILED", "Không gửi được email, vui lòng thử lại sau"}},
	// CF-02 — cơ cấu tổ chức.
	{domain.ErrInvalidOrgName, httpError{http.StatusUnprocessableEntity, "ORG_NAME_INVALID", "Tên không được để trống và tối đa 100 ký tự"}},
	{domain.ErrDepartmentNotFound, httpError{http.StatusNotFound, "DEPARTMENT_NOT_FOUND", "Không tìm thấy phòng ban"}},
	{domain.ErrDepartmentNameTaken, httpError{http.StatusConflict, "DEPARTMENT_NAME_TAKEN", "Phòng ban cha này đã có phòng ban cùng tên (không phân biệt hoa thường). Hãy dùng tên khác."}},
	{domain.ErrDepartmentCycle, httpError{http.StatusUnprocessableEntity, "DEPARTMENT_CYCLE", "Không thể chuyển phòng ban vào chính nó hoặc phòng ban con của nó"}},
	{domain.ErrDepartmentHasChildren, httpError{http.StatusConflict, "DEPARTMENT_HAS_CHILDREN", "Phòng ban còn phòng ban con, hãy chuyển hoặc xóa phòng ban con trước"}},
	{domain.ErrDepartmentInUse, httpError{http.StatusConflict, "DEPARTMENT_IN_USE", "Phòng ban còn nhân sự, hãy chuyển nhân sự sang phòng ban khác trước"}},
	{domain.ErrJobTitleNotFound, httpError{http.StatusNotFound, "JOB_TITLE_NOT_FOUND", "Không tìm thấy chức danh"}},
	{domain.ErrJobTitleNameTaken, httpError{http.StatusConflict, "JOB_TITLE_NAME_TAKEN", "Đã có chức danh này (không phân biệt hoa thường). Hãy dùng tên khác."}},
	{domain.ErrJobTitleInUse, httpError{http.StatusConflict, "JOB_TITLE_IN_USE", "Chức danh đang được gán cho nhân sự. Hãy đổi chức danh của những người đó trước rồi xóa."}},
	{domain.ErrSkillNotFound, httpError{http.StatusNotFound, "SKILL_NOT_FOUND", "Không tìm thấy kỹ năng"}},
	{domain.ErrSkillNameTaken, httpError{http.StatusConflict, "SKILL_NAME_TAKEN", "Kỹ năng này đã có trong danh mục (không phân biệt hoa thường). Hãy dùng tên khác."}},
	{domain.ErrSkillInUse, httpError{http.StatusConflict, "SKILL_IN_USE", "Kỹ năng đang có trong hồ sơ nhân sự. Hãy gỡ kỹ năng khỏi hồ sơ của họ trước rồi xóa."}},
	{domain.ErrInvalidSkillLevel, httpError{http.StatusUnprocessableEntity, "SKILL_LEVEL_INVALID", "Cấp độ kỹ năng phải là Beginner, Intermediate hoặc Senior"}},
	{domain.ErrDuplicateSkill, httpError{http.StatusUnprocessableEntity, "SKILL_DUPLICATE", "Một kỹ năng chỉ được chọn một lần"}},
	{domain.ErrTooManySkills, httpError{http.StatusUnprocessableEntity, "SKILL_TOO_MANY", "Hồ sơ tối đa 50 kỹ năng"}},
	{domain.ErrInvalidSearch, httpError{http.StatusBadRequest, "SEARCH_INVALID", "Từ khóa tìm kiếm tối đa 100 ký tự"}},
	{domain.ErrInvalidUserStatus, httpError{http.StatusBadRequest, "USER_STATUS_INVALID", "Trạng thái không hợp lệ"}},
	// CF-03 — dự án và cấu hình Kanban.
	// ErrProjectConfigClosed bọc ErrProjectClosed nên phải đứng TRƯỚC để lấy câu lỗi riêng cho cấu hình (H5).
	{domain.ErrProjectConfigClosed, httpError{http.StatusConflict, "PROJECT_CLOSED", "Dự án đã hoàn thành hoặc đã hủy nên thông tin, cột, thành viên, WIP, luật chuyển cột và nhãn của dự án đã khóa. Chỉ đổi được trạng thái để mở lại dự án, rồi sửa tiếp."}},
	{domain.ErrProjectClosed, httpError{http.StatusConflict, "PROJECT_CLOSED", "Dự án đã hoàn thành hoặc đã hủy nên công việc, log giờ và nghiệm thu đã khóa. Nhờ Quản lý dự án phụ trách mở lại dự án nếu cần sửa."}},
	{domain.ErrProjectNotFound, httpError{http.StatusNotFound, "PROJECT_NOT_FOUND", "Không tìm thấy dự án hoặc bạn không tham gia dự án này"}},
	{domain.ErrProjectNameTaken, httpError{http.StatusConflict, "PROJECT_NAME_TAKEN", "Tên dự án đã được dùng (không phân biệt hoa thường, tính cả dự án đã hoàn thành hoặc đã hủy). Hãy đặt tên khác."}},
	{domain.ErrInvalidProjectName, httpError{http.StatusUnprocessableEntity, "PROJECT_NAME_INVALID", "Tên dự án không được để trống và tối đa 150 ký tự"}},
	{domain.ErrInvalidProjectDescription, httpError{http.StatusUnprocessableEntity, "PROJECT_DESCRIPTION_INVALID", "Mô tả dự án tối đa 2000 ký tự"}},
	{domain.ErrInvalidProjectDates, httpError{http.StatusUnprocessableEntity, "PROJECT_DATES_INVALID", "Ngày kết thúc không được trước ngày bắt đầu"}},
	{domain.ErrInvalidProjectStatus, httpError{http.StatusUnprocessableEntity, "PROJECT_STATUS_INVALID", "Trạng thái dự án không hợp lệ"}},
	{domain.ErrInvalidProjectManager, httpError{http.StatusUnprocessableEntity, "PROJECT_MANAGER_INVALID", "Người nhận phải là Quản lý dự án đang hoạt động. Chọn người khác."}},
	{domain.ErrProjectManagerSame, httpError{http.StatusUnprocessableEntity, "PROJECT_MANAGER_SAME", "Người này đang phụ trách dự án rồi."}},
	{domain.ErrInvalidProjectMember, httpError{http.StatusUnprocessableEntity, "PROJECT_MEMBER_INVALID", "Chỉ thêm được Quản lý dự án hoặc Thành viên chưa bị vô hiệu hóa"}},
	{domain.ErrProjectMemberNotFound, httpError{http.StatusNotFound, "PROJECT_MEMBER_NOT_FOUND", "Người này không phải thành viên dự án"}},
	{domain.ErrCannotRemoveProjectManager, httpError{http.StatusUnprocessableEntity, "PROJECT_CANNOT_REMOVE_MANAGER", "Không thể gỡ Quản lý dự án đang phụ trách khỏi dự án. Hãy đổi người phụ trách trong thông tin dự án trước rồi gỡ."}},
	{domain.ErrProjectMemberHasTasks, httpError{http.StatusConflict, "PROJECT_MEMBER_HAS_TASKS", "Thành viên đang được giao công việc trong dự án, hãy chuyển công việc cho người khác trước khi gỡ"}},
	{domain.ErrInvalidStatusGroup, httpError{http.StatusUnprocessableEntity, "COLUMN_STATUS_GROUP_INVALID", "Nhóm trạng thái phải là Chưa làm, Đang làm hoặc Hoàn thành"}},
	{domain.ErrInvalidColumnName, httpError{http.StatusUnprocessableEntity, "COLUMN_NAME_INVALID", "Tên cột không được để trống và tối đa 50 ký tự"}},
	{domain.ErrColumnNameTaken, httpError{http.StatusConflict, "COLUMN_NAME_TAKEN", "Tên cột đã có trong dự án. Hãy đặt tên khác (không phân biệt hoa thường)."}},
	{domain.ErrColumnCount, httpError{http.StatusUnprocessableEntity, "COLUMN_COUNT_INVALID", "Bảng Kanban phải có từ 2 đến 8 cột. Muốn thêm cột khi đã đủ 8 thì xóa bớt một cột trống; muốn xóa khi chỉ còn 2 thì thêm cột khác trước."}},
	{domain.ErrBoardNeedsDoneColumn, httpError{http.StatusUnprocessableEntity, "BOARD_NEEDS_DONE_COLUMN", "Bảng phải còn ít nhất một cột thuộc nhóm Hoàn thành để ghi nhận việc đã xong. Hãy giữ ít nhất một cột thuộc nhóm Hoàn thành, hoặc đổi nhóm một cột khác sang Hoàn thành trước."}},
	{domain.ErrColumnNotFound, httpError{http.StatusNotFound, "COLUMN_NOT_FOUND", "Không tìm thấy cột"}},
	{domain.ErrColumnHasTasks, httpError{http.StatusConflict, "COLUMN_HAS_TASKS", "Cột còn công việc, hãy chuyển công việc sang cột khác trước khi xóa"}},
	{domain.ErrColumnGroupHasTasks, httpError{http.StatusConflict, "COLUMN_HAS_TASKS", "Cột còn công việc, hãy chuyển công việc sang cột khác trước khi đổi nhóm trạng thái"}},
	{domain.ErrColumnHasReviews, httpError{http.StatusConflict, "COLUMN_HAS_REVIEWS", "Cột đã có lịch sử nghiệm thu nên không xóa được, để giữ số liệu tỷ lệ làm lại. Hãy giữ cột và đổi tên cột thay vì xóa."}},
	{domain.ErrInvalidColumnOrder, httpError{http.StatusUnprocessableEntity, "COLUMN_ORDER_INVALID", "Thứ tự cột phải liệt kê đủ mỗi cột một lần"}},
	{domain.ErrInvalidTransition, httpError{http.StatusUnprocessableEntity, "TRANSITION_INVALID", "Luật chuyển phải nối hai cột khác nhau của bảng"}},
	{domain.ErrInvalidTransitionRole, httpError{http.StatusUnprocessableEntity, "TRANSITION_ROLE_INVALID", "Vai trò của luật chuyển phải là Quản lý dự án hoặc Thành viên"}},
	{domain.ErrMemberTransitionToDone, httpError{http.StatusUnprocessableEntity, "TRANSITION_MEMBER_TO_DONE", "Chỉ Quản lý dự án được chuyển công việc vào hoặc ra khỏi nhóm Hoàn thành"}},
	{domain.ErrDuplicateTransition, httpError{http.StatusUnprocessableEntity, "TRANSITION_DUPLICATE", "Luật chuyển bị lặp"}},
	// CF-06 — công việc cha, nhãn, tham số hệ thống.
	{domain.ErrTaskNotFound, httpError{http.StatusNotFound, "TASK_NOT_FOUND", "Không tìm thấy công việc hoặc bạn không tham gia dự án này"}},
	{domain.ErrInvalidTaskTitle, httpError{http.StatusUnprocessableEntity, "TASK_TITLE_INVALID", "Tiêu đề công việc không được để trống và tối đa 200 ký tự"}},
	{domain.ErrInvalidTaskDescription, httpError{http.StatusUnprocessableEntity, "TASK_DESCRIPTION_INVALID", "Mô tả công việc tối đa 5000 ký tự"}},
	{domain.ErrInvalidStoryPoint, httpError{http.StatusUnprocessableEntity, "TASK_STORY_POINT_INVALID", "Story Point phải là 1, 2, 3, 5, 8, 13 hoặc 21"}},
	{domain.ErrStoryPointLocked, httpError{http.StatusConflict, "TASK_STORY_POINT_LOCKED", "Công việc đã hoàn thành, không thể đổi Story Point. Mở lại công việc (đưa về cột đang làm) nếu cần đổi."}},
	{domain.ErrAssigneeLocked, httpError{http.StatusConflict, "TASK_ASSIGNEE_LOCKED", "Công việc đã hoàn thành nên không đổi được người nhận, vì Story Point đã ghi nhận cho người làm. Mở lại công việc (đưa về cột đang làm) nếu cần giao lại."}},
	{domain.ErrDueDateLocked, httpError{http.StatusConflict, "TASK_DUE_DATE_LOCKED", "Công việc đã hoàn thành nên không đổi được hạn chót, để giữ đúng số liệu đúng hạn/trễ hạn. Mở lại công việc (đưa về cột đang làm) nếu cần đổi hạn."}},
	{domain.ErrDueDateReasonRequired, httpError{http.StatusUnprocessableEntity, "TASK_DUE_DATE_REASON_REQUIRED", "Cần nhập lý do (tối đa 500 ký tự) khi gia hạn hoặc bỏ hạn hoàn thành"}},
	{domain.ErrTooManyLabels, httpError{http.StatusUnprocessableEntity, "TASK_TOO_MANY_LABELS", "Một công việc tối đa 10 nhãn"}},
	{domain.ErrLabelNotFound, httpError{http.StatusNotFound, "LABEL_NOT_FOUND", "Không tìm thấy nhãn"}},
	{domain.ErrLabelNameTaken, httpError{http.StatusConflict, "LABEL_NAME_TAKEN", "Nhãn này đã có trong danh mục (không phân biệt hoa thường). Hãy dùng tên khác."}},
	{domain.ErrLabelInUse, httpError{http.StatusConflict, "LABEL_IN_USE", "Nhãn đang được gắn vào công việc. Hãy gỡ nhãn khỏi các công việc đó trước rồi xóa."}},
	{domain.ErrLabelOtherProject, httpError{http.StatusUnprocessableEntity, "LABEL_OTHER_PROJECT", "Nhãn thuộc dự án khác, không gắn được vào công việc này"}},
	// CF-13, UC13, R07 — chu kỳ làm việc.
	{domain.ErrSprintNotFound, httpError{http.StatusNotFound, "SPRINT_NOT_FOUND", "Không tìm thấy chu kỳ trong dự án này"}},
	{domain.ErrSprintAlreadyActive, httpError{http.StatusConflict, "SPRINT_ALREADY_ACTIVE", "Dự án đang có một chu kỳ đang chạy. Hãy kết thúc chu kỳ đó trước rồi kích hoạt chu kỳ mới."}},
	{domain.ErrSprintInvalidTransition, httpError{http.StatusConflict, "SPRINT_INVALID_TRANSITION", "Chu kỳ chỉ đi theo thứ tự Kế hoạch → Đang chạy → Đã kết thúc. Tải lại trang để xem trạng thái mới nhất."}},
	{domain.ErrSprintNameInvalid, httpError{http.StatusUnprocessableEntity, "SPRINT_NAME_INVALID", "Tên chu kỳ không được để trống và tối đa 100 ký tự"}},
	{domain.ErrSprintGoalTooLong, httpError{http.StatusUnprocessableEntity, "SPRINT_GOAL_TOO_LONG", "Mục tiêu chu kỳ tối đa 500 ký tự"}},
	{domain.ErrSprintDatesInvalid, httpError{http.StatusUnprocessableEntity, "SPRINT_DATES_INVALID", "Ngày kết thúc chu kỳ không được trước ngày bắt đầu"}},
	{domain.ErrInvalidAssignee, httpError{http.StatusUnprocessableEntity, "TASK_ASSIGNEE_INVALID", "Người nhận việc phải là thành viên đang hoạt động của dự án. Thêm người đó vào dự án trước rồi giao việc."}},
	{domain.ErrTaskAlreadyAssigned, httpError{http.StatusConflict, "TASK_ALREADY_ASSIGNED", "Công việc vừa có người khác nhận trước. Tải lại để xem việc khác."}},
	{domain.ErrTaskNotClaimable, httpError{http.StatusConflict, "TASK_NOT_CLAIMABLE", "Việc này không còn ở nhóm Chưa làm (có thể vừa được chuyển cột) nên không nhận được. Tải lại danh sách để xem việc còn nhận được."}},
	{domain.ErrBoardNeedsTodoColumn, httpError{http.StatusConflict, "BOARD_NEEDS_TODO_COLUMN", "Bảng Kanban cần ít nhất một cột nhóm Chưa làm để tạo công việc"}},
	{domain.ErrInvalidSetting, httpError{http.StatusUnprocessableEntity, "SETTING_INVALID", "Số giờ cho 1 Story Point phải từ 1 đến 40"}},
	{domain.ErrSettingProjectsRunning, httpError{http.StatusConflict, "SETTING_PROJECTS_RUNNING", "Đang có dự án chạy dở nên chưa đổi được số giờ cho 1 Story Point. Hãy đổi sau khi các dự án đó đã hoàn thành hoặc hủy."}},
	// CF-04, CF-05 — kéo thả Kanban và giới hạn WIP.
	{domain.ErrTransitionNotAllowed, httpError{http.StatusUnprocessableEntity, "TRANSITION_NOT_ALLOWED", "Luật của bảng không cho phép chuyển công việc giữa hai cột này. Xem luật chuyển cột ở Cấu hình dự án."}},
	{domain.ErrReopenReasonRequired, httpError{http.StatusUnprocessableEntity, "TASK_REOPEN_REASON_REQUIRED", "Cần nhập lý do (tối đa 500 ký tự) khi đưa công việc đã hoàn thành về cột đang làm"}},
	{domain.ErrTaskStoryPointRequired, httpError{http.StatusUnprocessableEntity, "TASK_STORY_POINT_REQUIRED", "Cần nhập Story Point trước khi bắt đầu hoặc hoàn thành"}},
	{domain.ErrTaskHoursRequired, httpError{http.StatusUnprocessableEntity, "TASK_HOURS_REQUIRED", "Công việc chưa có giờ nào. Hãy ghi giờ trước khi hoàn thành."}},
	{domain.ErrTaskNotAssignee, httpError{http.StatusForbidden, "TASK_NOT_ASSIGNEE", "Bạn chỉ được kéo công việc đang giao cho chính mình." + forbiddenHint}},
	{domain.ErrTaskVersionConflict, httpError{http.StatusConflict, "TASK_VERSION_CONFLICT", "Công việc vừa được người khác thay đổi, bảng đã tải lại bản mới nhất"}},
	{domain.ErrWIPLimitReached, httpError{http.StatusConflict, "TASK_WIP_LIMIT", "Người nhận việc đã đủ số việc đang làm theo giới hạn WIP của dự án. Hoàn thành hoặc chuyển bớt việc đang làm trước."}},
	{domain.ErrInvalidWIPLimit, httpError{http.StatusUnprocessableEntity, "WIP_LIMIT_INVALID", "Giới hạn WIP phải từ 1 đến 20"}},
	// CF-07 — việc con, bình luận, thông báo.
	{domain.ErrSubtaskNotAllowed, httpError{http.StatusForbidden, "SUBTASK_NOT_ALLOWED", "Chỉ người nhận công việc cha hoặc Quản lý dự án được thao tác việc con." + forbiddenHint}},
	{domain.ErrSubtaskParentNotRoot, httpError{http.StatusUnprocessableEntity, "SUBTASK_PARENT_NOT_ROOT", "Việc con chỉ có 1 cấp, không tạo việc con cho một việc con"}},
	{domain.ErrInvalidComment, httpError{http.StatusUnprocessableEntity, "COMMENT_INVALID", "Bình luận không được để trống và tối đa 2000 ký tự"}},
	{domain.ErrNotificationNotFound, httpError{http.StatusNotFound, "NOTIFICATION_NOT_FOUND", "Không tìm thấy thông báo"}},
	{domain.ErrTaskHasTimeLogs, httpError{http.StatusConflict, "TASK_HAS_TIME_LOGS", "Việc này đã có giờ log nên không xóa được: giờ đã log là dữ liệu bảng công và báo cáo hiệu suất, xóa việc sẽ làm mất số giờ đó. Hãy giữ lại việc; nếu giờ bị log nhầm, người đã log xóa log đó trước rồi xóa việc."}},
	// CF-08: Log time.
	{domain.ErrInvalidLogMinutes, httpError{http.StatusUnprocessableEntity, "TIME_LOG_MINUTES_INVALID", "Số phút phải từ 1 đến 1440"}},
	{domain.ErrInvalidLogNote, httpError{http.StatusUnprocessableEntity, "TIME_LOG_NOTE_INVALID", "Mô tả công việc đã làm là bắt buộc, tối đa 500 ký tự"}},
	{domain.ErrInvalidLogDate, httpError{http.StatusUnprocessableEntity, "TIME_LOG_DATE_INVALID", "Ngày làm việc phải nằm trong khoảng từ ngày tạo công việc tới hôm nay. Chọn lại ngày trong khoảng đó."}},
	{domain.ErrTimeLogClosed, httpError{http.StatusConflict, "TIME_LOG_CLOSED", "Công việc đã hoàn thành quá 24 giờ, không thể log thêm hoặc xóa giờ. Nhờ Quản lý dự án mở lại việc nếu cần ghi bổ sung."}},
	{domain.ErrLastTimeLogOnDone, httpError{http.StatusConflict, "TIME_LOG_LAST_ON_DONE", "Công việc đã hoàn thành phải còn ít nhất một dòng giờ. Hãy ghi giờ đúng trước rồi xóa dòng này."}},
	{domain.ErrDailyLogLimit, httpError{http.StatusConflict, "TIME_LOG_DAILY_LIMIT", "Tổng giờ bạn đã log trong ngày này sẽ vượt 24 giờ. Xem lại các log của ngày đó, giảm số phút hoặc chọn đúng ngày làm việc."}},
	{domain.ErrTimeLogNotAllowed, httpError{http.StatusForbidden, "TIME_LOG_NOT_ALLOWED", "Bạn không có quyền log giờ hoặc xóa log này." + forbiddenHint}},
	{domain.ErrTimeLogNotFound, httpError{http.StatusNotFound, "TIME_LOG_NOT_FOUND", "Không tìm thấy log giờ"}},
	// CF-09: nghiệm thu.
	{domain.ErrTaskNotInReview, httpError{http.StatusConflict, "TASK_NOT_IN_REVIEW", "Công việc không ở bước chờ nghiệm thu, bảng đã tải lại bản mới nhất"}},
	{domain.ErrInvalidReviewReason, httpError{http.StatusUnprocessableEntity, "REVIEW_REASON_INVALID", "Lý do từ chối là bắt buộc, tối đa 500 ký tự"}},
	// CF-12: Trợ lý AI. Lỗi phía AI dùng 502/503/504 để giao diện hiện "thử lại", không phải lỗi người dùng.
	{domain.ErrInvalidAIRequirement, httpError{http.StatusUnprocessableEntity, "AI_REQUIREMENT_INVALID", "Mô tả yêu cầu cần từ 10 đến 5000 ký tự"}},
	{domain.ErrAINoCandidates, httpError{http.StatusConflict, "AI_NO_CANDIDATES", "Dự án chưa có thành viên nào để gợi ý. Thêm thành viên vào dự án rồi thử lại."}},
	{domain.ErrAISuggestRootOnly, httpError{http.StatusUnprocessableEntity, "AI_SUGGEST_ROOT_ONLY", "Chỉ gợi ý người nhận cho công việc cha, không áp dụng cho việc con"}},
	{domain.ErrAITimeout, httpError{http.StatusGatewayTimeout, "AI_TIMEOUT", "Trợ lý AI phản hồi quá lâu, vui lòng thử lại"}},
	{domain.ErrAIUnavailable, httpError{http.StatusServiceUnavailable, "AI_UNAVAILABLE", "Trợ lý AI tạm thời không khả dụng, vui lòng thử lại sau"}},
	{domain.ErrAIBadOutput, httpError{http.StatusBadGateway, "AI_BAD_OUTPUT", "Trợ lý AI trả kết quả không hợp lệ, vui lòng thử lại"}},
	{domain.ErrAIDisabled, httpError{http.StatusConflict, "AI_DISABLED", "Trợ lý AI đang tắt. Liên hệ Quản trị viên để bật lại."}},
	{domain.ErrInvalidAIModel, httpError{http.StatusUnprocessableEntity, "AI_MODEL_INVALID", "Mô hình AI không nằm trong danh sách được hỗ trợ"}},
	{domain.ErrInvalidAITimeout, httpError{http.StatusUnprocessableEntity, "AI_TIMEOUT_INVALID", "Thời gian chờ phản hồi AI phải là số nguyên từ 5 đến 29 giây"}},
	{domain.ErrCannotChangeOwnRole, httpError{http.StatusUnprocessableEntity, "USER_CANNOT_CHANGE_OWN_ROLE", "Bạn không thể tự đổi vai trò của chính mình"}},
	{domain.ErrCannotLockSelf, httpError{http.StatusUnprocessableEntity, "USER_CANNOT_LOCK_SELF", "Bạn không thể tự khóa tài khoản của chính mình"}},
	{domain.ErrLastActiveAdmin, httpError{http.StatusConflict, "USER_LAST_ACTIVE_ADMIN", "Không thể khóa hoặc hạ vai trò Quản trị viên cuối cùng đang hoạt động"}},
	{domain.ErrUserStatusTransition, httpError{http.StatusConflict, "USER_STATUS_TRANSITION", "Chỉ khóa được tài khoản đang hoạt động và mở được tài khoản đang bị khóa"}},
}

// statusClientClosedRequest: client đóng kết nối trước khi có phản hồi (không có trong net/http).
const statusClientClosedRequest = 499

// writeError là nơi DUY NHẤT ánh xạ lỗi → HTTP status + mã lỗi.
func writeError(w http.ResponseWriter, r *http.Request, err error) {
	var he *httpError
	if errors.As(err, &he) {
		writeJSON(w, he.status, errorBody{Error: errorDetail{Code: he.code, Message: he.msg}})
		return
	}
	for _, m := range domainErrors {
		if errors.Is(err, m.err) {
			writeJSON(w, m.he.status, errorBody{Error: errorDetail{Code: m.he.code, Message: m.he.msg}})
			return
		}
	}
	// Người dùng đóng tab / bấm "Dừng" khi đang chờ (vd. gọi AI): không phải lỗi máy chủ,
	// ghi INFO để log ERROR không bị nhiễu. Mã 499 (quy ước nginx) — client đã đi nên không ai đọc body.
	if errors.Is(err, context.Canceled) {
		slog.InfoContext(r.Context(), "client canceled request", "path", r.URL.Path)
		writeJSON(w, statusClientClosedRequest, errorBody{Error: errorDetail{
			Code:    "REQUEST_CANCELED",
			Message: "Yêu cầu đã bị hủy",
		}})
		return
	}
	slog.ErrorContext(r.Context(), "unhandled error", "err", err)
	writeJSON(w, http.StatusInternalServerError, errorBody{Error: errorDetail{
		Code:    "INTERNAL",
		Message: "Đã có lỗi xảy ra, vui lòng thử lại sau",
	}})
}
