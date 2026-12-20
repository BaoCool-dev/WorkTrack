# Thông báo, bình luận, nhật ký, realtime, AI, email — lượt 20261220-0017

Em chỉ đọc code trên `release/v1` (`d2fa508`), không chạy test. Đường dẫn tính từ `backend/` trừ khi ghi khác.

Có **1** phát hiện mới: 0 Nghiêm trọng, 0 Cao, 1 Trung bình, 0 Chưa chắc.

| Mã | Mức | Tóm tắt | file:dòng | Kịch bản tái hiện | Hậu quả | Đề xuất |
|---|---|---|---|---|---|---|
| TBAI-2 | Trung bình | Bản sửa DUAN-1 mở rộng TBAI-1 sang **Member thường**: Member đã tạo việc con rồi bị gỡ khỏi dự án vẫn nhận thông báo mới khi có bình luận trên việc con đó | Người nhận gồm `CreatedBy`, không kiểm còn là thành viên: `internal/application/comment/service.go:92` trở đi. `created_by` của việc con là người tạo, tức có thể là Member: `internal/application/subtask/service.go` (`Create`), `db/queries/subtask.sql:11-13`. `SyncSubtaskAssignee` chỉ đổi `assignee_id`: `db/queries/task.sql:96-100`. INSERT và câu đọc chuông không lọc theo `project_member`: `db/queries/notification.sql:3-16` | 1. Member M nhận việc cha T và tạo việc con C.<br>2. Manager giao T cho N; C tự chuyển sang N.<br>3. Manager gỡ M khỏi dự án. Trước bản sửa, bước này bị khóa ngoại chặn vì C còn đứng tên M.<br>4. N gọi `POST /api/v1/tasks/{C}/comments`.<br>5. M gọi `GET /api/v1/me/notifications` | M không còn mở được dự án (404) nhưng đọc được tối đa 200 ký tự của mỗi bình luận mới trên việc con M từng tạo, kèm tên việc và tên dự án | Sửa chung với TBAI-1: lọc người nhận theo `project_member` ngay trong câu INSERT |

Ghi chú cho TBAI-2:
- Em xếp Trung bình vì giao diện hiện **không có chỗ mở chi tiết việc con** để bình luận: danh sách con không có nút mở (`frontend/src/features/tasks/components/SubtasksSection.tsx:225-280`), bảng Kanban và "Công việc của tôi" chỉ liệt kê việc cha (`db/queries/task.sql:33-34`, `:142`). Phải gọi API trực tiếp mới xảy ra.
- Lượt trước hạ TBAI-1 xuống Trung bình với lý do "chỉ xảy ra với Manager cũ". Lý do đó nay không còn đúng hẳn, nhưng mức vẫn giữ được nhờ điều kiện ở dòng trên. Nếu sau này cho bình luận việc con trên giao diện thì phải sửa TBAI-1 và TBAI-2 trước.
- `docs/decisions.md:225` chỉ chấp nhận chuông còn hiện thông báo **cũ**, không nói tới thông báo mới.

## Đã kiểm và thấy ổn

**Email đặt lại mật khẩu**
- Log khi gửi lỗi chỉ có `user_id` và lỗi SMTP; code không đưa link, token hay nội dung thư vào lỗi: `internal/application/account/service.go` (`SendPasswordReset`), `internal/infrastructure/email/smtp.go` (`sendRaw`). Lỗi có kèm câu trả lời của máy chủ thư, có thể chứa địa chỉ email người nhận.
- Không chèn được header: địa chỉ qua `mail.ParseAddress`, tiêu đề cố định, mọi header có ký tự xuống dòng bị từ chối. Họ tên chỉ nằm trong thân thư và đã gộp khoảng trắng khi lưu (`normalizeFullName`).
- Hạn 10 giây cho cả kết nối, ngắn hơn `WriteTimeout` 35 giây (`cmd/api/main.go:85`). Gửi sau commit nên không giữ khóa hàng.
- Gửi lỗi thì trả 502; mật khẩu cũ vẫn dùng được và gửi lại được. Link cũ mất hiệu lực ngay khi yêu cầu link mới, kể cả khi thư mới không tới; đúng quyết định ở `docs/decisions.md:114`.
- Kiểm token và đặt mật khẩu là POST, log request chỉ ghi đường dẫn: `internal/transport/httpapi/router.go:124-125`, `middleware.go`.
- Log web bỏ phần sau dấu `?` và Referer: `frontend/nginx.conf:1-10`, `deploy/Caddyfile:1-13`. Em mới đọc cấu hình, chưa chạy thử.

**Nhật ký hoạt động**
- "yêu cầu đặt lại mật khẩu" dùng `update` + `user`, có sẵn trong CHECK nên không làm hỏng INSERT: `db/migrations/20261212050957_activity_log.sql`. Không chứa token.
- Dòng này không gắn dự án nên không lẫn vào nhật ký dự án; hiện không có API nào đọc nó, chỉ xem được trong CSDL: `db/queries/activity_log.sql:15-23`.
- Việc con đổi người ghi một dòng `assign` trên việc cha, cùng transaction, không ghi khi không có con nào đổi: `internal/application/task/activity.go:37-47`. Chỉ CEO và Manager phụ trách đọc được: `internal/application/activity/service.go`. Frontend chưa có màn nhật ký nên không có phần hiển thị hay bộ lọc bị ảnh hưởng.

**Giao lại việc cha kèm việc con**
- Người mới nhận đúng một thông báo cho việc cha, cùng transaction; không báo riêng từng con theo quyết định 27/11 (feature/subtasks). Tự nhận việc không tự báo cho mình: `internal/domain/collab.go` (`AssignmentRecipient`).
- Tạo việc con đúng lúc cha được giao lại: cả hai khóa dự án trước, và tạo con đọc người nhận từ bản cha đã khóa: `internal/application/subtask/service.go` (`Create`, `lockTask`).
- Sự kiện `task.updated` phát sau commit, client đang mở bảng tải lại bảng: `internal/application/task/service.go:384`, `frontend/src/features/kanban/hooks/useProjectSocket.ts:45-46`.
- Người thao tác thấy danh sách con mới ngay: `frontend/src/features/tasks/api/queries.ts:49`. **Người khác đang mở sẵn** hộp chi tiết vẫn thấy tên cũ tới khi mở lại sau 30 giây, vì sự kiện không làm mới hộp chi tiết. Đây là chủ ý "con không phát sự kiện realtime"; người cũ bấm chuyển hoặc xóa con thì server chặn 403 theo người nhận hiện tại của cha.
- Bình luận trên việc con báo cho người nhận hiện tại của cha: `internal/application/comment/service.go` (`currentAssignee`).

**WebSocket và AI (rà lại, không đổi từ lượt trước)**
- Hub, bắt tay, hết hạn token, ngắt người bị khóa hoặc bị gỡ: em đọc lại `internal/infrastructure/realtime/hub.go` và `internal/transport/httpapi/ws_handler.go`, không thấy lỗi mới.
- AI: quyền, timeout chung cho hai lần thử, ghi `ai_usage_log` mỗi lần gọi kể cả lỗi và hủy, xếp hạng dự phòng khi AI lỗi, che email và số điện thoại trong yêu cầu, tiêu đề, mô tả trước khi gửi: `internal/application/ai/service.go`, `internal/infrastructure/gemini/client.go`. Cấu hình AI chỉ Admin và CEO sửa: `internal/application/setting/ai.go`.
- Handler AI, cấu hình AI, nhật ký, bình luận, thông báo: lấy người gọi từ phiên, không nhận `userId` từ client; API key không có trong phản hồi: `internal/transport/httpapi/ai_handler.go`, `ai_setting_handler.go`, `activity_handler.go` và file chứa `collabHandler`.
- Prompt chỉ dùng mã ẩn danh U1..Un, có câu chống chèn lệnh; AI trả mã lạ hoặc trùng thì bị bỏ: `internal/infrastructure/gemini/prompt.go`, `internal/domain/ai.go` (`ResolveAISuggestions`). Xếp hạng dự phòng: `internal/domain/ai_rank.go`.

## Quan sát mức thấp, không tính là phát hiện

- `sameUser(nil, nil)` trả `false` nên sửa hoặc tạo việc chưa có người nhận vẫn ghi dòng nhật ký thừa "người nhận: chưa có -> chưa có": `internal/application/task/activity.go:30`, `internal/application/task/service.go:412`. Có từ trước đợt sửa này.
- Máy chủ thư đã nhận thư nhưng lệnh `QUIT` lỗi thì API vẫn báo gửi thất bại: cuối hàm `sendRaw` trong `internal/infrastructure/email/smtp.go`.

## Chưa đọc tới

- `internal/infrastructure/gemini/fake.go` (bộ giả lập).
- Các file test của miền; em chỉ xem một phần `internal/application/task/activity_test.go`.
- Chưa gửi thư thật qua Gmail và chưa thử realtime bằng hai trình duyệt.
