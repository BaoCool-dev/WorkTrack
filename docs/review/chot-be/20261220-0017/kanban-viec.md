# Miền kanban-viec: kanban, task, subtask, WIP, nghiệm thu (lượt 20261220-0017)

Em chỉ đọc code, chưa chạy test. **Không có phát hiện mới** ở mức Nghiêm trọng, Cao, Trung bình hay Chưa chắc; mã KANBAN-5 chưa dùng tới. Hai bản sửa DUAN-1 và KANBAN-2 đúng theo code, em không thấy lỗi do chúng sinh ra.

| Mã | Mức | Tóm tắt | file:dòng | Kịch bản tái hiện | Hậu quả | Đề xuất |
|---|---|---|---|---|---|---|
| (không có) | | | | | | |

Đường dẫn dưới đây tính từ `backend/`; `app/` là `internal/application/`, `pg/` là `internal/infrastructure/postgres/`.

## Đã kiểm và thấy ổn

### Đồng bộ người nhận việc con
- **Không còn đường nào đổi người nhận của cha mà bỏ sót con.** Chỉ hai câu SQL ghi `assignee_id` của việc cha đã có: `UpdateTask` và `SetTaskAssignee` (`db/queries/task.sql`). Mỗi câu có một nơi gọi trong service, đều kèm `syncSubtasks` cùng transaction: `Update` và `Claim` (`app/task/service.go`). Gỡ thành viên, chuyển người phụ trách, khóa tài khoản, AI đều không ghi cột này.
- **Đua với tạo, chuyển, xóa việc con, ghi giờ, kéo thẻ, nghiệm thu, Claim, gỡ thành viên:** tất cả khóa dòng dự án trước. Tạo việc con đọc lại người nhận của cha sau khi khóa (`app/subtask/service.go:98-113`). Gỡ thành viên cũng khóa dự án (`app/project/service.go:417-435`).
- **Deadlock:** thứ tự luôn là dự án → công việc → việc con, nên hai thao tác cùng dự án không khóa chéo. Bình luận không khóa dự án, nhưng chỉ giữ khóa chia sẻ trên khóa chính của việc, không xung đột với câu đồng bộ.
- **version / updated_at:** câu đồng bộ không tăng `version` của con. API việc con không nhận hay so `version` nên không sinh xung đột giả và không ghi đè. Giữ nguyên `updated_at` là đúng, vì đó là mốc 24 giờ dự phòng (`app/timelog/service.go`, `checkWindows`).
- **Việc con đã Done:** đổi tên người nhận là chủ ý (chú thích ở `SyncSubtaskAssignee`). Báo cáo không lệch: chỉ lấy người nhận của việc gốc, còn phút tính theo người ghi giờ (`db/queries/report.sql`). Cha đã Done vẫn bị khóa đổi người nhận.
- **WIP:** chỉ đếm việc cha (`CountProjectWIP`, `CountWIP`), đồng bộ con không làm tăng.
- **Thông báo và nhật ký:** người mới nhận một thông báo cho việc cha. Nhật ký có một dòng trên việc cha, cùng transaction. `Claim` không tự báo cho mình.
- **Realtime:** `task.updated` phát sau commit. Người vừa sửa thấy danh sách con mới ngay (`frontend/src/features/tasks/api/queries.ts:49`). Người khác đang mở sẵn hộp chi tiết có thể còn thấy tên cũ tới khi tải lại; quyền thật vẫn theo cha nên em không ghi thành lỗi.
- **Migration 20261219170000:** chỉ sửa dòng lệch. Người nhận của cha đã là thành viên dự án nên không vướng khóa ngoại. `deploy.sh:48-49` chạy migration khi API cũ còn sống, nên một lần giao lại đúng lúc đó vẫn có thể lệch; lần lưu việc cha kế tiếp sẽ tự sửa, vì `Update` luôn đồng bộ kể cả khi người nhận không đổi.
- **Test tích hợp** đã có cho giao lại (con thường, có giờ, đã Done), bỏ người nhận rồi Claim, và chạy lại migration: `pg/subtask_assignee_sync_integration_test.go`. Chưa có test chạy song song; phần đua ở trên em kết luận từ thứ tự khóa.

### Kiểm vai trò người phụ trách
- `BoardRole`, `CheckSubtaskActor`, `CheckTimeLogActor`, `CanReview`, `RequireProjectManager` đều xét cả vai trò lẫn người phụ trách.
- Các chỗ còn so riêng với `ManagerID` đều vô hại: quyền xem (`app/project/service.go:173`, người phụ trách luôn là thành viên), chặn chuyển dự án cho chính người đang giữ (`:273`), chặn gỡ người phụ trách (`:421`).
- **Manager hợp lệ không bị chặn nhầm:** vai trò đọc lại từ CSDL ở mỗi request, không lấy từ JWT (`internal/transport/httpapi/auth_middleware.go`, `refreshPrincipal`). Người vừa được nâng lên Manager có quyền ngay.
- Người bị hạ xuống Member vẫn kéo được thẻ, tạo việc con, ghi giờ trên việc giao cho chính mình. Giao diện khớp luật này (`ProjectDetail.tsx:43-45`, `SubtasksSection.tsx:51`).

### Phần còn lại của miền
- Kéo thẻ: kiểm quyền, version, cột đúng dự án, luật chuyển, lý do mở lại và WIP trên dữ liệu đã khóa (`app/kanban/service.go`, `moveLocked`, `checkRules`).
- Nghiệm thu: kiểm lại người phụ trách sau khóa; chuyển cột, lịch sử, nhật ký và thông báo chung một transaction (`app/kanban/review.go`, `decideLocked`).
- Bảng chỉ tải 500 việc cha (`app/kanban/ports.go:17`), nhưng giao diện có báo khi chạm giới hạn (`KanbanBoard.tsx:182`).
- Xóa việc con đã có giờ bị chặn sau khi khóa, có khóa ngoại làm lưới thứ hai. Bình luận vào việc vừa bị xóa trả lỗi "không tìm thấy", không phải 500 (`pg/collab_repo.go`).
- Cấu hình cột và luật chuyển chạy dưới cùng khóa dự án (`app/project/service.go`, `lockedManage`).

## Liên quan lỗi đã biết, không tính mới
- **A5** (`PUT /tasks/{id}` không so `version`): form cũ có thể xóa lượt nhận việc của Member. Sau bản sửa, việc con cũng bị bỏ người nhận theo. Giao lại việc cha là khôi phục được cả hai.
- **DUAN-4**: `CheckSubtaskActor` và `CheckTimeLogActor` vẫn dùng người phụ trách đọc trước transaction.
- **KANBAN-3, KANBAN-4** vẫn còn, đã để sau 31/12.

## Chưa đọc tới
- Phần đăng nhập và đặt lại mật khẩu, deploy, nginx: thuộc miền khác.
- Hub WebSocket (`internal/.../realtime`, `ws_handler.go`): em chỉ đọc chỗ phát sự kiện và chỗ giao diện nhận.
- `internal/domain/project.go` (kiểm luật chuyển cột, xóa cột) và `app/label`: lượt này em chỉ xem chỗ gọi.
- Giao diện: chỉ đọc các đoạn liên quan quyền, việc con và làm mới dữ liệu.
