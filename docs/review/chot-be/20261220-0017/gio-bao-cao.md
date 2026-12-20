# Miền gio-bao-cao: ghi giờ và báo cáo (lượt 20261220-0017, commit d2fa508)

Em chỉ đọc code, không chạy test. Đường dẫn tính từ `backend/`. Không có phát hiện mức Nghiêm trọng, Cao hay Chưa chắc. Có 1 mục Trung bình.

| Mã | Mức | Tóm tắt | file:dòng | Kịch bản tái hiện | Hậu quả | Đề xuất |
|---|---|---|---|---|---|---|
| GIO-4 | Trung bình | Người đã bị gỡ khỏi dự án không xóa được dòng giờ mình ghi nhầm ở đó, và không ai khác xóa được. Luật này có từ trước; bản sửa DUAN-1 làm nó dễ gặp hơn vì nay gỡ được người cũ sau khi giao lại việc | `internal/application/timelog/service.go:154-159` (không xem được dự án thì trả 404); `internal/application/project/service.go:176-181` (không là thành viên thì không xem được); `internal/domain/timelog.go:115-120` (chỉ người ghi được xóa); `db/queries/time_log.sql:14-18` (tổng phút trong ngày tính trên mọi dự án) | 1) Member M ghi nhầm 1440 phút thay vì 144 vào việc của dự án X. 2) Manager giao lại việc cha cho N; việc con theo N. 3) Manager gỡ M khỏi X, nay thành công. 4) M gọi `DELETE /time-logs/{id}`: 404 `TIME_LOG_NOT_FOUND`. 5) Cùng ngày đó, M ghi giờ ở dự án Y: bị chặn vì đã đủ 1440 phút | Giờ thực tế và "SP được ghi nhận" của dự án X sai; M không ghi được giờ ngày đó ở dự án khác. Cách gỡ: Manager thêm M lại vào dự án, M xóa dòng sai, rồi gỡ M. Việc đã Done quá 24 giờ thì còn phải mở lại việc | Cho người ghi xóa dòng của chính mình dù đã rời dự án, giữ nguyên luật 24 giờ và dự án đã đóng. decisions.md:235 chốt "chỉ người ghi tự xóa" nhưng chưa nói tới người đã rời dự án, nên cần anh quyết. Để sau 31/12 được |

## Bản sửa 1: việc con đổi người nhận theo việc cha

- Giờ đã ghi giữ nguyên người ghi: `SyncSubtaskAssignee` chỉ sửa `task.assignee_id`, không đụng `time_log` (`db/queries/task.sql:96-100`). Test tích hợp có kiểm điều này (`internal/infrastructure/postgres/subtask_assignee_sync_integration_test.go`).
- Người cũ còn trong dự án thì vẫn xóa được giờ của mình, vì lúc xóa chỉ xét người ghi (`internal/application/timelog/service.go:149-162`). Không có chức năng sửa giờ (decisions.md:235).
- Người cũ không ghi thêm được giờ: quyền ghi luôn xét người nhận của việc cha, trước và sau bản sửa (`internal/application/timelog/service.go:192-201`).
- Tổng giờ theo việc không đổi: view cộng theo quan hệ cha con, không theo người nhận (`db/migrations/20261216212923_add_project_status_to_task_view.sql`).
- Giờ theo người ("SP được ghi nhận", giờ tuần này) tính theo `time_log.user_id` (`db/queries/report.sql:50-59, 68-72`). Người đã bị gỡ vẫn có dòng trong báo cáo nếu có SP được ghi nhận (`internal/domain/report.go:377-382`).
- Năng suất và tuân thủ chỉ lấy việc gốc (`db/queries/report.sql:26, 47`), nên người nhận của việc con không ảnh hưởng.
- Mốc Done dự phòng không bị dịch: cả câu đồng bộ lẫn migration 20261219170000 đều không ghi `updated_at`. Ngoài ra, chuyển cột việc con có ghi lịch sử (`internal/application/subtask/service.go`, hàm `Move`), nên mốc dự phòng chỉ dùng cho dữ liệu cũ.
- Việc cha đã Done thì không đổi được người nhận (`internal/application/task/service.go:340`), nên số liệu đã chốt không bị chuyển sang người khác.
- Chạy song song: giao lại việc, nhận việc, tạo/chuyển việc con và ghi giờ đều khóa dòng dự án trước (`FOR UPDATE`, `db/queries/project.sql:48-52`), nên chúng xếp hàng, không deadlock và không tạo việc con theo người cũ.
- Migration không vi phạm FK thành viên: người nhận của cha đã là thành viên cùng dự án. Cha không có người nhận thì con để trống.

## Bản sửa 2: `CheckTimeLogActor` xét vai trò

- Người còn đứng tên phụ trách nhưng đã bị hạ xuống Member chỉ ghi được giờ khi là người nhận việc cha (`internal/domain/timelog.go:101-112`).
- Vai trò đọc lại từ CSDL ở mỗi request, nên việc hạ vai trò có hiệu lực ngay (`internal/transport/httpapi/auth_middleware.go`, hàm `refreshPrincipal`).
- Người phụ trách đúng vai trò Manager vẫn ghi được như cũ. Admin và CEO bị từ chối.
- Người bị hạ vai trò vẫn xóa được giờ mình đã ghi, vì vẫn xem được dự án (`internal/application/project/service.go:173-175`).

## Đã kiểm và thấy ổn (phần còn lại)

- Công thức khớp skill `worktrack-domain`: tuân thủ = đúng hạn ÷ tổng Done; độ lệch = thực tế − ước tính; màu đỏ từ 20%; làm lại = bị từ chối ÷ đã nghiệm thu (`internal/domain/report.go:98-118, 185-235`).
- Luật 24 giờ xét cả việc con và việc cha, kiểm sau khi khóa, áp cho cả ghi và xóa (`internal/application/timelog/service.go:217-238`).
- Tổng 24 giờ mỗi ngày kiểm sau khóa theo người và ngày (`internal/application/timelog/service.go`, hàm `Create`; `db/queries/time_log.sql:8-18`).
- Ngày ghi giờ, hạn, quá hạn và tuần đều theo giờ Việt Nam (`internal/domain/timelog.go:79-95`; `internal/domain/report.go:59-75, 441-446`).
- Lọc from/to theo ngày Done tính cả hai đầu; from lớn hơn to trả 400 (`internal/domain/report.go:307-325`; `internal/transport/httpapi/report_handler.go`, hàm `parsePeriod`).
- Cột còn việc thì không đổi được nhóm trạng thái (`internal/domain/project.go:383-388`).
- Quyền: báo cáo dự án cho Manager phụ trách và CEO, Member nhận 403, người ngoài nhận 404; Dashboard công ty chỉ CEO; không có endpoint ghi (`internal/application/report/service.go`; `internal/transport/httpapi/router.go:197, 236-237`).

## Chưa đọc tới hoặc không kiểm được

- `docs/requirements/` chỉ có `README.md`; các file UC, YCCN, quy tắc R và bản cam kết không có trong repo. Em chỉ đối chiếu được công thức với skill `worktrack-domain` và `docs/decisions.md`.
- Xuất dữ liệu: tìm `export`, `csv`, `xlsx` trong code Go và `frontend/src` đều không có kết quả. Vì vậy không có chức năng xuất để rà.
- Chưa đo tốc độ truy vấn báo cáo, chưa rà giao diện và nội dung các test báo cáo.
