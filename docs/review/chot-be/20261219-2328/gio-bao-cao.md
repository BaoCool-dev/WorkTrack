# Miền gio-bao-cao: log giờ và báo cáo

Em đọc code theo chuỗi handler → service → repo → SQL → migration, chưa chạy test nào. Không có phát hiện mức Nghiêm trọng hay Cao. Đường dẫn tính từ `backend/`.

| Mã | Mức | Tóm tắt | Bằng chứng file:dòng | Kịch bản tái hiện (bước hoặc lời gọi API) | Hậu quả | Đề xuất sửa 1 câu |
|---|---|---|---|---|---|---|
| GIO-1 | Trung bình | Xóa một cột nhóm done đã trống làm ngày Done của việc cũ nhảy sang ngày chuyển giữa hai cột done | `db/queries/report.sql:18-25, 39-46` và `db/queries/time_log.sql:49-59` (JOIN `board_column` hiện tại nên mất dòng vào cột đã xóa, còn cột nguồn đã xóa bị coi là ngoài nhóm done); `internal/domain/project.go:391-420` cho xóa cột trống; `task_move_history` không có FK tới cột (decisions.md:199) | 1) Dự án có hai cột done A và B. 2) Manager kéo thẳng việc hạn 05/12 vào A ngày 04/12 (`POST /tasks/{id}/move`). 3) Ngày 10/12 kéo A → B. 4) `DELETE /projects/{id}/columns/{A}`. 5) `GET /projects/{id}/reports`: việc từ đúng hạn thành trễ, ngày Done là 10/12. Nếu A từng có việc được Duyệt hoặc Từ chối thì FK RESTRICT của `task_review` đã chặn xóa (`db/migrations/20261128102034_restrict_task_review_column_fks.sql:9-10`) | Tỷ lệ đúng hạn và bộ lọc from/to của dự án và công ty sai; cột đã xóa không khôi phục được bằng giao diện. Hiếm vì cần hai cột done và việc không qua nút Duyệt | Lưu nhóm trạng thái của cột nguồn và cột đích vào `task_move_history` lúc chuyển, rồi tính ngày Done từ đó |
| GIO-2 | Trung bình | Chip WIP của tôi và điểm tải khi AI gợi ý nhân sự vẫn đếm việc dở ở dự án đã hủy hoặc hoàn thành | `db/queries/task.sql:49-55` (CountWIP) và `db/queries/ai_usage_log.sql:12-28` không lọc `project.status`; điểm tải ở `internal/domain/ai_rank.go:69`. Trong khi đó `db/queries/app_user.sql:181, 188` (truy vấn có `member_project_count`, `open_task_count`) chỉ đếm dự án `new`, `in_progress`, `paused` | 1) Member có 3 việc đang làm ở dự án X. 2) Manager chuyển X sang `cancelled`. 3) `GET /me/wip` vẫn trả 3. 4) Gợi ý nhân sự ở dự án Y vẫn trừ người này ít nhất 9 điểm tải | Người rảnh bị xếp hạng thấp, chip WIP sai; Member không tự gỡ được vì dự án đã khóa, phải mở lại dự án để dọn. Không chặn nhận việc vì luật chặn đếm theo từng dự án (`db/queries/task.sql:125-131`) | Thêm điều kiện trạng thái dự án như ở `app_user.sql` vào hai truy vấn |
| GIO-3 | Chưa chắc | Dashboard công ty cộng cả việc của dự án đã hủy hoặc hoàn thành vào các số tổng, gồm "Quá hạn" | `db/queries/report.sql:27-48` không lọc trạng thái; `internal/domain/report.go:424-437` tính tổng trên mọi việc; `internal/domain/report.go:73-75` không xét trạng thái dự án | 1) Dự án X có 5 việc chưa xong, hạn 20/12. 2) Ngày 19/12 chuyển X sang `cancelled`. 3) Từ 21/12 CEO gọi `GET /reports/company`: `overdue` tăng 5 và giữ nguyên. Code chắc chắn chạy như vậy; điều chưa chắc là nghiệp vụ. Em không thấy dòng nào trong decisions.md; `docs/review/kiem-tra/tra-loi-nhan-xet-gv.md:167` chỉ nói dự án lưu trữ "vẫn có trong báo cáo". Cần thử: anh chốt luật, rồi viết test `BuildCompanyReport` với một dự án `cancelled` | CEO thấy số việc quá hạn không ai còn xử lý được | Nếu anh đồng ý: không tính "Quá hạn" cho dự án đã đóng, giữ nguyên các số của việc đã Done |

## Lỗi đã biết còn tồn tại

- A2: việc Done không hạn vẫn nằm trong mẫu số tỷ lệ tuân thủ, `internal/domain/report.go:185-187`. Đã ghi là chủ ý ở decisions.md:238.
- A3: tỷ lệ làm lại đếm theo công việc, không theo biên bản, `internal/domain/report.go:217-222`. Đã ghi là chủ ý ở decisions.md:240.
- A4: kéo việc cha thiếu Story Point vào nhóm đang làm vẫn không bị chặn, `internal/application/kanban/service.go:187-210`; việc Done khi đó có ước tính 0 giờ và màu đỏ nếu có log, `internal/domain/report.go:77-82, 98-109`.
- Đổi nhóm của một cột trống từng có việc đi qua cũng làm lệch mốc Done. Hạn chế này đã ghi ở decisions.md:228, cùng gốc với GIO-1.
- A1 và A9 trong bảng đã được sửa: `db/migrations/20261211205650_time_log_task_restrict.sql:12-16` (RESTRICT) và `internal/domain/timelog.go:36-48` (tổng 24 giờ mỗi ngày).

## Đã kiểm và thấy ổn

- Múi giờ: ngày log mặc định, ngày tương lai, quá hạn, đúng hạn và tuần này đều quy về UTC+7 cố định, không cần tzdata: `internal/domain/timelog.go:19-21, 79-95`; `internal/domain/report.go:59-75, 441-446`.
- `Dockerfile` không cài tzdata và không đặt TZ, nhưng chỗ duy nhất gọi `LoadLocation` có dự phòng UTC+7: `internal/infrastructure/email/smtp.go:51-54`.
- Truy vấn log giờ và báo cáo không dùng `CURRENT_DATE` hay ép timestamptz sang date; `work_date` là `date`, mốc thời gian là `timestamptz`: `db/migrations/20261127114535_add_time_log.sql:10-11`.
- Log âm, 0 phút, hoặc trên 1440 phút bị chặn ở domain và CHECK: `internal/domain/timelog.go:52-54`; `db/migrations/20261127114535_add_time_log.sql:17`.
- Tổng 24 giờ mỗi người mỗi ngày: cộng sau khóa tư vấn trong giao dịch nên ghi song song không lọt: `internal/application/timelog/service.go:116-124`; `internal/infrastructure/postgres/timelog_repo.go:55-67`.
- Ngày log tương lai hoặc trước ngày tạo việc trả lỗi: `internal/domain/timelog.go:84-87`.
- Done quá 24 giờ: xét cả việc con và việc cha, áp cho cả ghi lẫn xóa, kiểm sau khi khóa dự án và công việc: `internal/application/timelog/service.go:113-115, 173-175, 215-238`.
- Dự án đã đóng không ghi hay xóa log được: `internal/application/timelog/service.go:243-250`.
- Chỉ tác giả xóa được log của mình; request không có userId nên không log hộ được: `internal/domain/timelog.go:115-120`; `internal/transport/httpapi/timelog_handler.go:39-45`.
- Quyền ghi giờ kiểm hai lần, theo người nhận của việc gốc: `internal/application/timelog/service.go:94, 109`; `internal/domain/timelog.go:101-112`.
- Giờ việc con cộng lên cha đúng một lần, không nhân dòng vì dùng LATERAL và subquery: `db/migrations/20261216212923_add_project_status_to_task_view.sql:22-33`.
- Báo cáo chỉ lấy công việc gốc: `db/queries/report.sql:26, 47`.
- Dashboard công ty và báo cáo dự án dùng chung công thức, hai truy vấn cùng cột: `internal/domain/report.go:172-235, 424-437`; `internal/infrastructure/postgres/report_repo.go:46-49`.
- Không có NaN hay Inf ra JSON: mẫu số 0 trả `null`, chia SP bỏ qua tổng 0 phút: `internal/domain/report.go:112-118, 283-290`.
- Story Point, người nhận và hạn bị khóa khi việc đã Done: `internal/application/task/service.go:336-345`.
- Đổi hệ số SP không sửa ước tính của việc cũ: `internal/application/task/service.go:352-360`.
- Quyền báo cáo: Dashboard công ty chỉ CEO; báo cáo dự án chỉ Manager phụ trách và CEO; `week-hours` chỉ trả số của chính người gọi: `internal/application/report/service.go:33-43, 59-61, 76-83`.
- Khoảng ngày from lớn hơn to trả 400: `internal/transport/httpapi/report_handler.go:39-41`.
