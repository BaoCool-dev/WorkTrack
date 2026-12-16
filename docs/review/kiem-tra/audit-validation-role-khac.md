# Rà validation và hộp xác nhận — ghi chú cho các vai trò khác (16/12/2026)

Nguyên tắc đã chốt: `nguyen-tac-giao-dien.md`, mục "Validation và hộp xác nhận (chốt 16/12/2026)". Admin làm trên nhánh `fix/validation-admin`. Manager, Member và CEO làm sau, và phải hỏi anh trước.

Vòng R0 (tự chạy, 16/12/2026): chỉ rà, chưa sửa code. Viết tắt đường dẫn:
- `BE/` = `backend/internal/`
- `FE/` = `frontend/src/`
- Tên file đứng một mình (ví dụ `LogTimeDialog.tsx`) là component trong `FE/features/`. Tìm bằng tên file.

Cột "Lệch": V1–V5 theo nguyên tắc 16/12. "—" nghĩa là đạt, ghi lại để khỏi rà lần nữa.

Cột "Vòng":
- r1: Manager backend
- r2: Manager frontend
- r3: Member
- r4: CEO

Cột "Trạng thái" để trống cho vòng sau điền.

## 1. Manager

| Phần | Màn | Thao tác | Hiện có (backend/frontend) | Lệch | Đề xuất | Loại | Vòng | Trạng thái |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| B | Dự án, Cột | Tạo/sửa tên dự án, tên cột | BE: `collapse()` ở `BE/domain/project.go:89` chỉ gộp khoảng trắng, không NFC (NormalizeProjectName 92-97, NormalizeColumnName 157-160). CSDL so trùng theo lower(name): `uq_project_name`, `20261120003549_create_project_tables.sql:23`, `uq_board_column_name` cùng file dòng 58 | V2 | Thêm NFC như `NormalizeOrgName` của Admin. Thêm test "Dự án A" viết dạng tổ hợp và dạng dựng sẵn phải báo trùng | AUTO | r1 | ✅ `collapse()` đưa về NFC (`BE/domain/project.go`); test `project_test.go`, tích hợp `TestProjectRepo_NameNFCDuplicate_CF03` (dự án + cột) |
| B | Công việc | Tạo/sửa tiêu đề việc cha/con | BE: `BE/domain/task.go:77-80` NormalizeTaskTitle không NFC. Giới hạn 200/5000 ở dòng 13-14 | V2 | Dùng chung hàm chuẩn hóa có NFC | AUTO | r1 | ✅ NormalizeTaskTitle dùng chung `collapse()` có NFC; test `BE/domain/task_test.go` (NFD→NFC, 200 ký tự tổ hợp vẫn hợp lệ) |
| A | Chi tiết dự án › Thành viên | Gỡ thành viên | BE chặn gỡ người còn việc qua FK RESTRICT, trả PROJECT_MEMBER_HAS_TASKS (`BE/infrastructure/postgres/project_repo.go:220-230`). `ProjectMember` (`BE/domain/project.go:70`) không có số việc, nên FE không báo trước được | V1 | API danh sách thành viên trả thêm số việc chưa xong của từng người | AUTO | r1 | ✅ `GET /projects/{id}/members` trả `assignedTaskCount` (mọi việc đang giao, kể cả đã xong — đúng tập FK chặn gỡ, FE dùng số này để khóa nút) và `openTaskCount` (chưa ở nhóm Hoàn thành). `db/queries/project.sql` ListProjectMembers, `project_repo.go`, `project_handler.go`; test API + tích hợp `task_assignee_member_integration_test.go`. Kiểu TS + khóa nút ở FE để r2 |
| B | (chung) | Câu lỗi khi dự án đã đóng | `BE/transport/httpapi/errors.go:88` PROJECT_CLOSED: "…không thể thay đổi công việc". Câu chưa nói làm gì tiếp | V3 | Thêm câu: "Nhờ Manager mở lại dự án nếu cần sửa" | AUTO | r1 | ✅ `errors.go` PROJECT_CLOSED (đã kiểm: Manager đổi trạng thái dự án về đang chạy được); test `errors_guidance_test.go` |
| B | Dự án | Tên dự án trùng | `errors.go:90` PROJECT_NAME_TAKEN | V3 | Thêm câu: "Hãy đặt tên khác" và lưu ý dự án đã lưu trữ cũng được tính khi so trùng | AUTO | r1 | ✅ `errors.go` PROJECT_NAME_TAKEN (hệ thống không có trạng thái "lưu trữ"; câu nói "tính cả dự án đã hoàn thành hoặc đã hủy"); test `errors_guidance_test.go` |
| A | Thành viên | Gỡ Manager phụ trách | `errors.go:98` PROJECT_CANNOT_REMOVE_MANAGER | V3 | Thêm hướng dẫn: đổi người phụ trách trước | AUTO | r1 | ✅ `errors.go` PROJECT_CANNOT_REMOVE_MANAGER; test `errors_guidance_test.go` |
| B | Cột | Trùng tên cột | `errors.go:102` COLUMN_NAME_TAKEN | V3 | Thêm câu: "Đặt tên khác (không phân biệt hoa thường)" | AUTO | r1 | ✅ `errors.go` COLUMN_NAME_TAKEN; test `errors_guidance_test.go` (FE `messages.ts` còn câu cũ — r2) |
| A | Cột | Xóa hoặc thêm cột vượt giới hạn số cột | `errors.go:103` COLUMN_COUNT | V3 | Nêu số tối thiểu/tối đa và việc cần làm | AUTO | r1 | ✅ `errors.go` COLUMN_COUNT_INVALID; test `errors_guidance_test.go` |
| A | Cột | Bỏ cột Done | `errors.go:104` BOARD_NEEDS_DONE_COLUMN | V3 | Thêm câu: "Giữ ít nhất một cột thuộc nhóm hoàn thành" | AUTO | r1 | ✅ `errors.go` BOARD_NEEDS_DONE_COLUMN; test `errors_guidance_test.go` |
| A | Cột | Xóa cột còn việc chờ nghiệm thu | `errors.go:108` COLUMN_HAS_REVIEWS | V3 | Thêm câu: "Nghiệm thu hoặc chuyển các việc đó trước" | AUTO | r1 | ✅ `errors.go` COLUMN_HAS_REVIEWS — sửa theo thực tế: lỗi do *lịch sử* nghiệm thu (FK RESTRICT `fk_task_review_*`), cột trống vẫn bị chặn, nên câu hướng dẫn là "giữ cột và đổi tên thay vì xóa" chứ không phải "nghiệm thu trước" (việc còn trong cột đã do COLUMN_HAS_TASKS chặn); test `errors_guidance_test.go` |
| B | Công việc | Đổi Story Point việc đã Done | `errors.go:119` TASK_STORY_POINT_LOCKED. FE đã khóa ô (`TaskFormDialog.tsx:118,179`) | V3 | Thêm câu: "Mở lại việc nếu cần đổi" | AUTO | r1 | ✅ `errors.go` TASK_STORY_POINT_LOCKED; test `errors_guidance_test.go` |
| B | Công việc | Giao cho người ngoài dự án | `errors.go:126` INVALID_ASSIGNEE | V3 | Thêm câu: "Thêm người đó vào dự án trước" | AUTO | r1 | ✅ `errors.go` TASK_ASSIGNEE_INVALID; test `errors_guidance_test.go` |
| A | Kanban | Kéo trái luật chuyển cột | `errors.go:133` TRANSITION_NOT_ALLOWED | V3 | Thêm câu: "Xem luật chuyển cột ở Cấu hình dự án" | AUTO | r1 | ✅ `errors.go` TRANSITION_NOT_ALLOWED; test `errors_guidance_test.go` |
| A | Công việc | Đổi cha/xóa khi đã có giờ | `errors.go:144` TASK_HAS_TIME_LOGS | V3 | Nói rõ vì sao bị chặn (giữ số liệu báo cáo) | AUTO | r1 | ✅ `errors.go` TASK_HAS_TIME_LOGS (vì sao: dữ liệu bảng công + báo cáo; làm gì: giữ việc, hoặc người đã log xóa log nhầm trước); test `errors_guidance_test.go` |
| B | Trợ lý AI | Gợi ý nhân sự khi dự án không có ứng viên | `errors.go:157` AI_NO_CANDIDATES | V3 | Thêm câu: "Thêm thành viên vào dự án rồi thử lại" | AUTO | r1 | ✅ `errors.go` AI_NO_CANDIDATES; test `errors_guidance_test.go` |
| B | Dự án | Ngày kết thúc trước ngày bắt đầu | BE: `BE/domain/project.go:110-114` ValidateProjectDates | — | Đạt | — | r1 | |
| A | Chi tiết dự án › Thành viên | Gỡ thành viên | FE: `MembersPanel.tsx:137-148` mở ConfirmDialog, mô tả là `removeHint` (`FE/shared/lib/messages.ts:490`): "…Công việc và giờ đã ghi vẫn được giữ.". Câu này **sai với backend** vì backend chặn gỡ người còn việc. Nút gỡ không khóa trước | V1, V3 | Sửa câu. Khóa nút gỡ khi người đó còn việc và nêu số việc (dùng trường mới của r1) | AUTO | r2 | ✅ `MembersPanel.tsx` (RemoveAction: còn `assignedTaskCount` > 0 thì khóa nút Bỏ + nêu số việc), `messages.ts` (`removeHint` sửa đúng backend, `removeBlocked`); test `ProjectDetail.test.tsx` |
| A | Kanban, Công việc, Việc con, Thành viên, Cột | Mọi thao tác ghi khi dự án completed/cancelled | FE không đọc trạng thái dự án để khóa. Grep `completed\|cancelled` chỉ ra màu badge ở `status.ts` và `LogTimeDialog.tsx`. BE chặn tạo/sửa/kéo việc bằng `EnsureOpen` (`BE/domain/kanban.go:158-162`; gọi ở `kanban/service.go:176`, `task/service.go:75,275`, `subtask/service.go:225`) | V1 | Khi dự án đã đóng: ẩn hoặc khóa nút tạo việc, kéo thả, sửa việc và nêu lý do "Dự án đã hoàn thành/hủy". Chỉ khóa những thao tác BE đang chặn; phần còn lại chờ H5, H6 | AUTO | r2 | ✅ `projects/model/status.ts` (`isProjectClosed`), `tasks/components/ProjectClosedNote.tsx` (dòng lý do), `KanbanBoard.tsx` (ẩn "+", tắt kéo thả, thay câu vai trò bằng lý do), `ProjectTasksPanel.tsx` (ẩn Tạo việc, Phân rã AI), `TaskDetailDialog.tsx` (ẩn Sửa, Nhận việc, Nghiệm thu, gợi ý AI; vẫn Log giờ), `SubtasksSection.tsx` (ẩn thêm việc con). Không đụng WIP, cột, thành viên, Log giờ (BE không chặn). "Công việc của tôi" chưa khóa vì DTO việc không có trạng thái dự án (BE vẫn chặn) — xem "Cần anh quyết". Test `KanbanBoard.test.tsx`, `ProjectTasksPanel.test.tsx` |
| B | Form dự án, cột | Chuẩn hóa tên | `FE/features/projects/model/schemas.ts:26-30,33-34,49-51` chỉ `.trim()` | V2 | Dùng `normalizeOrgName` (`FE/features/admin/model/schemas.ts:35`) hoặc chuyển hàm đó lên shared | AUTO | r2 | ✅ `shared/lib/normalizeName.ts` (NFC + cắt + gộp khoảng trắng; admin dùng lại), `projects/model/schemas.ts` (`.transform(normalizeName).pipe(...)`: giới hạn độ dài đếm sau chuẩn hóa như BE); test `ProjectList.test.tsx`, `ProjectDetail.test.tsx` |
| B | Form công việc, việc con, nhãn | Chuẩn hóa tiêu đề | `FE/features/tasks/model/schemas.ts:35-43,66-68` chỉ `.trim()` | V2 | Như trên | AUTO | r2 | ✅ `tasks/model/schemas.ts` (tiêu đề việc, tên nhãn), `SubtasksSection.tsx` (tiêu đề việc con) dùng `normalizeName`; test `ProjectTasksPanel.test.tsx`, `ProjectLabelsPanel.test.tsx`, `TaskCollab.test.tsx` |
| A | (chung) | Đóng form đang sửa dở | `useDiscardGuard` và `DiscardButtons` chỉ có trong `FE/features/admin/` | V5 | Chuyển `useDiscardGuard.ts` và `DiscardButtons.tsx` lên `FE/shared/`. Đây là lựa chọn kỹ thuật | AUTO | r2 | ✅ `shared/ui/useDiscardGuard.ts`, `shared/ui/DiscardButtons.tsx`, export ở `shared/ui/index.ts`; `admin/NameDialog.tsx`, `admin/UserFormDialog.tsx` import từ `@/shared/ui`; test admin vẫn xanh. Bản cũ trong `features/admin/` không còn ai dùng nhưng chưa xóa được (lệnh xóa bị chặn) — xem "Cần anh quyết" |
| A | Dự án | Đóng form tạo/sửa dự án | `ProjectFormDialog.tsx` không có useDiscardGuard | V5 | Hỏi "Bỏ thay đổi chưa lưu?" | AUTO | r2 | ✅ `ProjectFormDialog.tsx`; test `ProjectList.test.tsx` |
| A | Cột | Đóng form cột | `ColumnFormDialog.tsx` không có useDiscardGuard | V5 | Như trên | AUTO | r2 | ✅ `ColumnFormDialog.tsx`; câu trùng tên cột `messages.ts` khớp backend; test `ProjectDetail.test.tsx` |
| A | Công việc | Đóng form việc | `TaskFormDialog.tsx` không có useDiscardGuard | V5 | Như trên | AUTO | r2 | ✅ `TaskFormDialog.tsx` (chọn nhãn cũng tính là đã sửa); test `ProjectTasksPanel.test.tsx` |
| A | Thành viên | Đóng hộp thêm thành viên | `AddMemberDialog.tsx` không có useDiscardGuard | V5 | Như trên | AUTO | r2 | ❌ Không làm: mỗi lần bấm "Chọn" là lưu ngay lên server, hộp này không có gì "chưa lưu" ngoài ô tìm kiếm; hỏi "Bỏ thay đổi chưa lưu?" sẽ làm người dùng tưởng người vừa thêm bị hủy. Nguyên tắc 5 không áp dụng |
| A | Nhãn | Đóng hộp tên nhãn | `LabelNameDialog.tsx` (tasks) không có useDiscardGuard | V5 | Như trên | AUTO | r2 | ✅ `LabelNameDialog.tsx`; test `ProjectLabelsPanel.test.tsx` |
| A | Nghiệm thu | Đóng hộp từ chối đang gõ lý do | `RejectReviewDialog.tsx` không có useDiscardGuard (nút có loading ở dòng 109) | V5 | Như trên | AUTO | r2 | ✅ `RejectReviewDialog.tsx` (hỏi khi lý do khác rỗng); test `Review.test.tsx` |
| C5 | Danh sách việc | Hiện "Quá hạn N ngày" | Có ở `TaskCard.tsx:80`. `TaskTable.tsx:66` chỉ hiện ngày | — | Dùng cùng hàm hiển thị như TaskCard ở bảng | AUTO | r2 | ✅ `TaskTable.tsx` (`OverdueNote`: cùng `overdueDays` + câu `kanban.overdue`, bỏ qua việc ở nhóm hoàn thành; áp cho cả "Công việc của tôi"); test `ProjectTasksPanel.test.tsx` |
| A | Dự án | Đổi trạng thái sang hoàn thành/hủy | `ProjectFormDialog.tsx:112-115` là ô chọn tự do, không hỏi lại | V4? | Xem H7 | HOI | r2 | |
| B | Công việc | Đặt hạn chót đã qua | `TaskFormDialog.tsx:182-187` không có `min`. BE không chặn | — | Xem H2 | HOI | r2 | |
| A | Cột | Xóa cột còn việc | `ColumnsPanel.tsx:180-189` khóa nút và nêu số việc. Khóa khi đủ số cột tối thiểu (151-152, 166) | — | Đạt | — | r2 | |
| B | Công việc | SP khóa khi Done; gia hạn cần lý do | `TaskFormDialog.tsx:118-119,179` (SP), `76-83,108,189-211` (lý do gia hạn). Mọi lối sửa đều qua dialog này: `KanbanBoard.tsx:284`, `ProjectTasksPanel.tsx:209`, `TaskDetailDialog.tsx:110` | — | Đạt | — | r2 | |
| B | WIP | Giới hạn WIP | `WipLimitControl.tsx:50-51` (1..20), `63` khóa khi đang gửi | — | Đạt | — | r2 | |
| B | (chung) | Bấm hai lần | `FE/shared/ui/Button.tsx:37`: `loading` tự vô hiệu nút. Các form dùng `loading={isSubmitting}` (ví dụ `ProjectFormDialog.tsx:138`, `ColumnsPanel.tsx:129,137`) | — | Đạt | — | r2 | |
| B | (chung) | Nhập HTML vào tên/mô tả | Code sản phẩm không có `dangerouslySetInnerHTML` (chỉ có trong `AdminOrgView.test.tsx`), nên React hiện HTML dưới dạng chữ | — | Đạt | — | r2 | |

## 2. Member

| Phần | Màn | Thao tác | Hiện có (backend/frontend) | Lệch | Đề xuất | Loại | Vòng | Trạng thái |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| B | Log time | Chọn ngày trước ngày tạo việc | BE chặn ở `BE/domain/timelog.go:64-76` (dòng 72). FE: `LogTimeDialog.tsx:103` chỉ có `max={today}`, thiếu `min`. Task có `createdAt` (`FE/features/tasks/model/types.ts:52`) | V1 | Thêm `min` = ngày tạo việc. Hiện gợi ý dưới ô ngày | AUTO | r3 | ✅ `LogTimeDialog.tsx` (min + gợi ý theo ngày tạo của việc đang chọn), `timeLogForm.ts` (`createdDayValue`, chặn ngày trước), `messages.ts`; test `timeLogForm.test.ts`, `TimeLog.test.tsx` |
| B | Log time | Log hoặc xóa log vào việc Done quá 24 giờ | BE kiểm ở `BE/application/timelog/service.go:188-203`. FE chỉ biết sau khi gửi (`LogTimeDialog.tsx:40,62`: `setClosed(true)` trong catch) | V1 | BE trả `doneAt` (hoặc cờ `timeLogClosed`) trong chi tiết việc. FE khóa nút log/xóa và nêu lý do | AUTO | r3 | ✅ BE thêm `GET /api/v1/tasks/{id}/time-log-window` → `{closed}` (`timelog/service.go` `WindowClosed`, `timelog_handler.go`, `router.go`); FE `queries.ts` `useTimeLogWindow`, `TimeLogSection.tsx` vô hiệu Log giờ/Xóa + lý do, `LogTimeDialog.tsx`; test `service_test.go`, `timelog_api_test.go`, `TimeLog.test.tsx` |
| A | Log time | Đóng hộp log giờ đang nhập | `LogTimeDialog.tsx` không có useDiscardGuard | V5 | Dùng hook đã chuyển lên shared ở r2 | AUTO | r3 | ✅ `LogTimeDialog.tsx` (`useDiscardGuard` + `DiscardButtons`); test `TimeLog.test.tsx` |
| A | Kanban | Đóng hộp lý do mở lại | `ReopenReasonDialog.tsx` không có useDiscardGuard | V5 | Như trên | AUTO | r3 | ✅ `ReopenReasonDialog.tsx`; test `ReopenReasonDialog.test.tsx` |
| B | Log time | Câu lỗi ngày không hợp lệ | `errors.go:148` TIME_LOG_DATE_INVALID | V3 | Nêu khoảng ngày được phép (từ ngày tạo việc tới hôm nay) | AUTO | r3 | ✅ `errors.go`; test `errors_guidance_test.go` |
| B | Log time | Câu lỗi đã khóa log | `errors.go:149` TIME_LOG_CLOSED | V3 | Thêm câu: "Nhờ Manager mở lại việc nếu cần ghi bổ sung" | AUTO | r3 | ✅ `errors.go`; test `errors_guidance_test.go` |
| A | Kanban | Vượt WIP | `errors.go:137` TASK_WIP_LIMIT | V3 | Thêm câu: "Hoàn thành hoặc chuyển bớt việc đang làm trước" | AUTO | r3 | ✅ `errors.go`; test `errors_guidance_test.go` |
| A | Việc chưa giao | Nhận việc không nhận được | `errors.go:128` TASK_NOT_CLAIMABLE | V3 | Nói vì sao và gợi ý tải lại danh sách | AUTO | r3 | ✅ `errors.go`; test `errors_guidance_test.go` |
| A | Việc chưa giao | Nhận việc người khác vừa nhận (dữ liệu cũ) | `errors.go:127` TASK_ALREADY_ASSIGNED | V3 | Thêm câu: "Tải lại để xem việc khác" | AUTO | r3 | ✅ `errors.go`; test `errors_guidance_test.go` |
| B | Log time | Số phút, ghi chú | `timeLogForm.ts`: 1..1440 phút, ghi chú 500, khớp `BE/domain/timelog.go:13-14` | — | Đạt | — | r3 | |
| A | Log time | Xóa log | `TimeLogSection.tsx:159-170` có xác nhận tại chỗ, chỉ hiện với log của mình (130). BE: `timelog.go:101-105` chỉ người ghi mới xóa được | — | Đạt | — | r3 | |
| A | Việc con | Xóa, đổi cột việc con | `SubtasksSection.tsx:285-298` xóa có xác nhận. Ô chọn cột ở 222, không cần lý do, đúng R4 | — | Đạt | — | r3 | |
| A | Bình luận | Gửi bình luận | `CommentsSection.tsx:154` có loading. Không có route sửa/xóa bình luận | — | Đạt (xem H8) | — | r3 | |
| B | Log time | Tổng log một ngày quá 24 giờ | BE không kiểm (`BE/domain/timelog.go` chỉ giới hạn từng lần 1440 phút ở dòng 13) | — | Xem H1 | HOI | r3 | |
| A | Log time, nghiệm thu, bình luận | Thao tác trên dự án đã đóng | `timelog/service.go:208-212` lockTask gọi `LockProject` nhưng không gọi `EnsureOpen`. Comment và review cũng không gọi | — | Xem H6 | HOI | r3 | |

## 3. CEO

| Phần | Màn | Thao tác | Hiện có (backend/frontend) | Lệch | Đề xuất | Loại | Vòng | Trạng thái |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | Nhân sự | Khóa tài khoản | BE: `BE/application/account/service.go:381-409` (không tự khóa mình 385-386; Admin active cuối cùng 399-400); `requireLockableRole` 443-451 (CEO khóa được mọi vai trò). FE khớp: `FE/features/admin/model/lockRules.ts:6-7`, `UsersPanel.tsx:167-172` | — | Đạt | — | r4 | Không có việc AUTO. r4 kiểm lại: `requireLockableRole` vẫn ở `account/service.go:443`, gọi ở 393 |
| A | Nhân sự | Gán vai trò CEO | BE: `account/service.go:199-203` cần quyền AssignCEORole (`BE/application/authz/authz.go:35-36,52`). FE: `UserFormDialog.tsx:118` | — | Đạt | — | r4 | Không có việc AUTO. r4 kiểm lại: `AssignCEORole` ở `authz.go:36,52`; service kiểm ở 77, 200, 292, 338 |
| A | Nhân sự | Đổi vai trò của chính mình | `account/service.go:238-252` checkRoleChange chặn | — | Đạt | — | r4 | Không có việc AUTO. r4 kiểm lại: `checkRoleChange` ở `account/service.go:238`, gọi ở 215 |
| A | Log time | CEO ghi giờ | `BE/domain/timelog.go:88-98` trả ErrForbidden cho CEO/Admin | — | Đạt | — | r4 | Không có việc AUTO. r4 kiểm lại: `CheckTimeLogActor` (`domain/timelog.go:88-91`) chỉ nhận Manager, Member |
| B | (chung) | Câu lỗi 403 | `errors.go:45-47` forbiddenHint nối vào mọi 403 về quyền (55, 135, 140, 150) | — | Đạt | — | r4 | Không có việc AUTO. r4 kiểm lại: `forbiddenHint` ở `transport/httpapi/errors.go:47`, dùng ở 55, 135, 140, 150 |

## Cần anh quyết

| Mã | Vai trò | Màn | Tình huống | Các lựa chọn | Đề xuất |
| --- | --- | --- | --- | --- | --- |
| — | Admin | Cấu hình › Story Point | Câu giới thiệu của trang ghi "đổi hệ số chỉ áp dụng cho công việc đặt Story Point sau đó". Câu trong hộp xác nhận (theo yêu cầu C2) lại ghi "Giờ ước tính của mọi công việc và báo cáo sẽ tính lại theo số mới". Backend lưu số phút ước tính trên từng công việc, nên đổi hệ số không tự tính lại việc cũ. Hai câu đang nói ngược nhau | (a) Giữ nghĩa "chỉ áp dụng cho việc đặt SP sau đó", sửa câu hộp xác nhận; (b) Giữ câu hộp xác nhận, thêm bước tính lại giờ ước tính cho việc cũ ở backend | (a): khớp với code hiện có và không đụng dữ liệu cũ. Hiện code đang giữ cả hai câu, chờ anh chốt |
| — | Admin | Nhân sự › Sửa nhân sự | Khi đổi vai trò, cần biết lúc nào là "hạ quyền" để tô nút xác nhận màu đỏ. Code tạm xếp Admin 3 > Manager 2 > Member 1 = CEO 1, nên Manager sang CEO được tính là hạ quyền | (a) Giữ thứ bậc này; (b) Tách CEO thành bậc riêng, không tô đỏ khi đổi sang hoặc từ CEO; (c) Bỏ tô màu, mọi lần đổi vai trò đều dùng nút thường | (a): CEO chỉ được xem, không có quyền ghi, nên đổi Manager sang CEO là mất quyền tạo dự án và giao việc |
| H1 | Member | Log time | Tổng giờ log của một người trong một ngày vượt 24 giờ. **Hiện cho phép**: BE chỉ giới hạn từng lần ≤ 1440 phút (`BE/domain/timelog.go:13`) | (a) Giữ nguyên; (b) BE chặn khi tổng trong ngày > 24 giờ; (c) Chỉ cảnh báo ở FE | (b): đây là số liệu vô lý chắc chắn sai. Kiểm trong cùng transaction lúc ghi |
| H2 | Manager | Form công việc | Đặt hạn chót đã qua. **Hiện cho phép** (`TaskFormDialog.tsx:182-187` không có `min`; BE không kiểm) | (a) Giữ nguyên; (b) Chặn ở BE và FE khi tạo mới, cho phép giữ hạn cũ khi sửa; (c) Chỉ cảnh báo | (c): Manager có thể nhập lại việc đã trễ để theo dõi. Cảnh báo là đủ |
| H3 | Manager, Member | Việc con / công việc | Hạn việc con sau hạn việc cha, hoặc hạn việc sau ngày kết thúc dự án. **Hiện cho phép** (`BE/domain/task.go:120-135` không so với cha hay dự án) | (a) Giữ nguyên; (b) Chặn ở BE; (c) Cảnh báo ở FE | (c): chặn cứng sẽ vướng khi dự án gia hạn. Cảnh báo kèm ngày giới hạn |
| H4 | Manager | Dự án | Luật đổi trạng thái dự án, ví dụ completed/cancelled quay về in_progress. **Hiện tự do** (`BE/application/project/service.go:59-77`) | (a) Giữ tự do; (b) Cho mở lại nhưng phải hỏi lại; (c) Cancelled là trạng thái cuối | (b): mở lại là thao tác hiếm nhưng cần, nên hỏi lại theo V4 |
| H5 | Manager | Cấu hình dự án | Sửa thông tin, cột, thành viên, WIP, luật chuyển cột khi dự án đã đóng. **Hiện cho phép** (`project/service.go:187-196, 239-259` không gọi `EnsureOpen`) | (a) Giữ nguyên; (b) Chặn mọi sửa trừ đổi trạng thái (để mở lại) | (b): đồng bộ với việc đã chặn sửa công việc |
| H6 | Member, Manager | Log time, bình luận, nghiệm thu | Ghi/xóa log, bình luận, nghiệm thu khi dự án đã đóng. **Hiện cho phép** (`BE/application/timelog/service.go:208-212` bỏ qua kết quả `LockProject`, không gọi `EnsureOpen`; comment, review cũng không) | (a) Giữ nguyên; (b) Chặn log và nghiệm thu, vẫn cho bình luận; (c) Chặn tất cả | (b): giờ và nghiệm thu ảnh hưởng báo cáo đã chốt. Bình luận không ảnh hưởng số liệu |
| H7 | Manager | Form dự án | Đổi trạng thái sang hoàn thành/hủy không hỏi lại (`ProjectFormDialog.tsx:112-115`) | (a) Giữ; (b) Hỏi lại, nêu hệ quả (khóa sửa việc) | (b): theo V4, đây là đổi cấu hình dùng chung cho cả nhóm |
| H8 | Member | Bình luận, Log time | Không có route sửa/xóa bình luận và không có route sửa log giờ (chỉ xóa rồi ghi lại) | (a) Giữ nguyên; (b) Thêm chức năng | (a): ngoài phạm vi Lõi CF-01..CF-12 |
| — | (kỹ thuật) | — | r2 đã chuyển `useDiscardGuard`, `DiscardButtons` lên `FE/shared/ui/`. Bản cũ `FE/features/admin/hooks/useDiscardGuard.ts` và `FE/features/admin/components/DiscardButtons.tsx` không còn ai import nhưng phiên tự chạy không xóa được (lệnh xóa bị chặn) | (a) Anh xóa hai file đó; (b) Giữ | (a): tránh hai bản trùng nhau |
| — | Manager, Member | Công việc của tôi › Chi tiết việc | Ở r2, chi tiết việc mở từ dự án/Kanban đã khóa Sửa, Nhận việc, Nghiệm thu khi dự án đã đóng. Mở từ "Công việc của tôi" thì chưa khóa vì DTO công việc không có trạng thái dự án (BE vẫn chặn, người dùng chỉ thấy lỗi sau khi bấm) | (a) Thêm `projectStatus` vào DTO công việc (BE) rồi FE truyền vào `TaskDetailDialog`; (b) Giữ, chỉ BE chặn | (a): cùng một hộp chi tiết nên báo trước giống nhau ở mọi màn |

## Phần C — kiểm lại 7 mục giảng viên yêu cầu

Nguồn: `docs/ai-log/entries/2026-12-13-03-nhan-xet-gv.md:25-64`.

| # | Mục | Kết luận | Chứng cứ |
| --- | --- | --- | --- |
| 1 | Mở lại việc Done phải có lý do | Đạt. Lối duy nhất mở lại việc cha là kéo thả. Việc con không theo luật chuyển cột (R4) | `useBoardDrag.ts:53,193-197`; `KanbanBoard.tsx:264-267`; `BE/domain/kanban.go:83,89-92` |
| 2 | SP khóa khi Done | Đạt | `TaskFormDialog.tsx:118,179`; `BE/domain/task.go:105-113` |
| 3 | Tên cột trùng | Đạt (không phân biệt hoa thường). Còn thiếu NFC, ghi ở r1 | `20261120003549_create_project_tables.sql:58` |
| 4 | Câu lỗi 403 có hướng dẫn | Đạt | `errors.go:45-47` |
| 5 | Quá hạn N ngày + gia hạn có lý do | Đạt một phần. Bảng danh sách chưa hiện N ngày (r2) | `TaskCard.tsx:80`; `TaskTable.tsx:66`; `TaskFormDialog.tsx:76-83,189-211` |
| 6 | Checklist việc con | Đạt | `SubtasksSection.tsx` (xem entry 2026-12-13-03) |
| 7 | Lưu trữ dự án | Đạt | `ProjectList.tsx:28,52,194-208`; `projectsApi.ts:29-30` |

## Kiểm tra tay tối nay

1. Sidebar sau khi bỏ tiêu đề nhóm (`FE/app/layout/menu.ts:32` MENU, `123` MENU_PAGES). Đăng nhập lần lượt bằng Manager, Member, CEO và kiểm:
   - đủ mục, đúng thứ tự;
   - mục đang mở được tô nổi bật;
   - không còn khoảng trống thừa chỗ tiêu đề cũ;
   - CEO không thấy mục ghi.
2. Bề rộng 1024px (`FE/app/layout/AppLayout.tsx:9`, `min-w-[1024px]`, Vòng 7b đổi từ 1195). Thu cửa sổ về 1024px, mở Kanban và chi tiết dự án, rồi kiểm:
   - cột Kanban cuộn ngang, không đè nhau;
   - thẻ việc không tràn chữ;
   - các tab chi tiết dự án (Thành viên, Cột, Cấu hình) không vỡ bảng;
   - hộp thoại không vượt màn hình.
