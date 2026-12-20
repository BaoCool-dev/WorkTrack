# Rà miền dự án – tổ chức, lượt 20261220-0017 (commit d2fa508)

Em chỉ đọc code, chưa chạy test nào. Không có phát hiện mức Nghiêm trọng, Cao hay Chưa chắc.
Đường dẫn rút gọn: `app/` = `backend/internal/application/`, `pg/` = `backend/internal/infrastructure/postgres/`, `http/` = `backend/internal/transport/httpapi/`, `sql/` = `backend/db/queries/`, `mig/` = `backend/db/migrations/`.

| Mã | Mức | Tóm tắt | file:dòng | Kịch bản tái hiện | Hậu quả | Đề xuất |
|---|---|---|---|---|---|---|
| DUAN-5 | Trung bình | Admin chuyển người phụ trách đúng lúc tài khoản người nhận đang bị sửa hoặc khóa thì hai giao dịch chờ khóa lẫn nhau (deadlock) | Chuyển giao giữ FOR SHARE trên người nhận M: `app/project/service.go` `TransferManager`, `sql/project.sql` `GetMemberCandidateForShare`; cuối giao dịch ghi `activity_log`, FK `fk_activity_log_actor` (`mig/20261212050957_activity_log.sql`) cần khóa KEY SHARE trên Admin A. Sửa/khóa tài khoản làm ngược lại: FOR UPDATE mọi Admin active rồi mới khóa M (`app/account/service.go` `lockTarget`, `sql/app_user.sql` `CountActiveAdminsForUpdate`). Không có chỗ bắt lỗi `40P01`, nên rơi vào nhánh 500 của `http/errors.go` `writeError` | 1) Admin A gọi `PUT /projects/{id}/manager` cho M. 2) Cùng lúc Admin khác (hoặc A ở tab thứ hai) gọi `PUT /users/{M}` hay khóa M, chen vào giữa bước khóa M và bước ghi nhật ký | PostgreSQL hủy một bên, bên đó nhận 500. Giao dịch hoàn tác trọn vẹn, không hỏng dữ liệu; bấm lại là được. CEO chuyển giao thì không dính, vì hàng CEO không nằm trong tập Admin bị khóa | Trong `TransferManager`, khóa hàng người thao tác (FOR KEY SHARE) trước khi khóa người nhận |
| DUAN-6 | Trung bình | Phòng ban, chức danh, kỹ năng, kỹ năng của nhân sự và số giờ/Story Point thay đổi mà không có dòng nhật ký nào | `app/org/service.go` và `app/setting/service.go` `Update` không gọi `Log`; `app/account/service.go` `SetUserSkills` cũng không. Bốn hằng `EntityDepartment/JobTitle/Skill/SystemSetting` đã khai báo ở `app/activity/ports.go:43-45, 55` nhưng không nơi nào dùng. `docs/decisions.md:56` chốt "ghi mọi thao tác chính", danh sách ngoại lệ ở đó không có các mục này | Admin đổi tên hoặc xóa một phòng ban, rồi tìm trong `activity_log`: không có dòng nào | Không truy được ai đã đổi danh mục. Riêng số giờ/SP còn `updated_by` và `updated_at` của lần sửa cuối (`sql/system_setting.sql`), nhưng mất giá trị cũ | Ghi nhật ký trong cùng transaction như `app/label/service.go`, hoặc ghi vào hạn chế. CHECK ở CSDL đã cho phép sẵn bốn loại này |

Số phát hiện: Nghiêm trọng 0, Cao 0, Trung bình 2, Chưa chắc 0.

## Trả lời bốn câu cần soát kỹ

**1. Sau bản sửa DUAN-1, gỡ người cũ có được trong mọi trường hợp không?** Không phải mọi trường hợp; phần còn kẹt là DUAN-2 và luật dự án đã đóng, cả hai đã được anh quyết.

| Trường hợp | Gỡ được không | Căn cứ |
|---|---|---|
| Người cũ đã ghi giờ trên việc cha hoặc con | Được | `time_log` chỉ có FK tới `app_user`, không tới `project_member`. Giờ vẫn đứng tên người cũ. Test có sẵn: `pg/subtask_assignee_sync_integration_test.go` |
| Con đã Done, cha chưa Done | Được | `SyncSubtaskAssignee` không lọc theo cột, `sql/task.sql:96-100`. Test có sẵn, cùng file |
| Bỏ người nhận việc cha | Được | Con cũng về trống; người tự nhận sau đó nhận cả con: `app/task/service.go` `Update`, `Claim` |
| Cha đã Done, người cũ vẫn là người nhận | Không, 409 | Đúng DUAN-2, anh đã quyết giữ nguyên (`docs/decisions.md`, dòng 19/12) |
| Dự án đã hoàn thành hoặc hủy | Không, cho tới khi mở lại | Quyết định H5, `lockOpen` ở `app/project/service.go` |

**2. Migration 20261219170000 trên dữ liệu thật:** em không thấy ràng buộc hay trigger nào bị vi phạm.
- `fk_task_assignee_member`: người nhận của cha đã là thành viên dự án, và con buộc cùng dự án với cha (`fk_task_parent`, FK ghép `(project_id, parent_task_id)`). Cha để trống thì FK không kiểm.
- `trg_task_one_level` chỉ chạy khi cập nhật `parent_task_id`, migration không đụng cột đó. Không có trigger nào khác trên `task`.
- Khi deploy, API cũ còn chạy trong lúc migrate (`deploy/deploy.sh`, lệnh `up`). Giao lại việc cha trong khoảng này vẫn có thể tạo con lệch mới. Sau khi API mới chạy, Manager mở việc cha và bấm Lưu là con được đồng bộ lại, kể cả khi người nhận không đổi, nên em không ghi thành lỗi.

**3. Đua giữa gỡ thành viên và giao việc/đồng bộ con:** không chen được. Gỡ thành viên, tạo, sửa, tự nhận việc và tạo việc con đều khóa dòng dự án trước, rồi mới kiểm người nhận trong transaction. FK là lớp chặn thứ hai. `SyncSubtaskAssignee` không ánh xạ lỗi FK, nhưng câu cập nhật việc cha chạy trước với cùng người nhận nên lỗi đã được trả ở đó.

**4. Người phụ trách bị hạ vai trò:** dự án tạm thời không còn ai quản lý, nhưng dữ liệu không kẹt.
- Người bị hạ xuống Member vẫn xem được dự án và làm việc của mình; mọi thao tác quản lý và nghiệm thu bị từ chối (`authz.RequireProjectManager`, `domain.BoardRole`). Việc ở "Chờ nghiệm thu" phải đợi người phụ trách mới.
- Admin/CEO chuyển giao được cả khi người cũ đã bị hạ vai trò hoặc khóa, và cả khi dự án đã đóng: `TransferManager` không kiểm vai trò người cũ.
- Cho hạ vai trò mà chỉ cảnh báo là chủ ý (`docs/decisions.md:86`). `GET /users/{id}/impact` trả mọi dự án người đó phụ trách.
- Sau khi chuyển giao, người mới giao lại việc rồi gỡ được người cũ, trừ trường hợp DUAN-2.

## Đã kiểm và thấy ổn

- Không nơi nào khác trong code chạy thật đổi người nhận mà quên đồng bộ con: chỉ `UpdateTask` và `SetTaskAssignee` (`sql/task.sql:80-94`), gọi từ `Update` và `Claim`, cả hai đều gọi `syncSubtasks`.
- Đồng bộ con không đổi `updated_at`, nên không mở lại cửa sổ 24 giờ của Log time: `sql/task.sql:96-100`, `app/timelog/service.go` `checkWindows`.
- Quyền trên việc con và Log time lấy theo người nhận việc cha, nên người cũ mất quyền ngay khi cha được giao lại: `app/subtask/service.go` `lockChildAndCheck`, `app/timelog/service.go` `checkActor`.
- Báo cáo chỉ lấy việc gốc, giờ chia theo người đã ghi (`sql/report.sql`), nên đồng bộ con không chuyển công sang người khác.
- Chuyển giao không đua được với hạ vai trò: `FOR SHARE` đọc lại vai trò mới nhất, `sql/project.sql` `GetMemberCandidateForShare`.
- Cấu hình cột và luật chuyển: kiểm lại người phụ trách và trạng thái sau khi khóa (`lockOpen`); Member không được cấp luật vào/ra nhóm Done, kể cả sau khi đổi nhóm cột: `backend/internal/domain/project.go` `ValidateTransitions`, `PruneTransitions`.
- Nhãn riêng: sửa/xóa có lọc `project_id` (`sql/label.sql`), chỉ Manager phụ trách được làm. Số việc của nhãn chung chỉ đếm dự án người xem được vào.
- Phòng ban, chức danh, kỹ năng: mọi thao tác kiểm quyền `ManageOrg`; trùng tên và đang dùng đều ánh xạ lỗi nghiệp vụ ở `pg/org_repo.go`.
- Thay hồ sơ kỹ năng là một câu lệnh nguyên tử: `sql/user_skill.sql`.
- Đổi giờ/Story Point bị chặn khi còn dự án chạy dở: `app/setting/service.go` `Update`.

## Chưa đọc tới

- Cấu hình Trợ lý AI (`app/setting/ai.go`) và kênh WebSocket (`http/ws_handler.go`, `realtime/hub.go`): em để cho miền thong-bao-ai và quyen.
- Giao diện (form chuyển giao, danh sách thành viên): chỉ tìm tên file, không đọc nội dung.
- Handler dự án chỉ đọc phần thành viên và chuyển giao; handler phòng ban, nhãn, cài đặt chưa đọc.
- Chưa chạy migration trên dữ liệu thật; kết luận câu 2 suy từ ràng buộc trong migration và test tích hợp có sẵn.
