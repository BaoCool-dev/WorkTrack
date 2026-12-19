# Thông báo, bình luận, nhật ký, realtime, AI, email — lượt 20261219-2328

Em chỉ đọc code trên `release/v1` (`09a2472`), không chạy test. Đường dẫn tính từ `backend/` trừ khi ghi khác.

Có **1** phát hiện: 0 Nghiêm trọng, 1 Cao, 0 Trung bình, 0 Chưa chắc.

| Mã | Mức | Tóm tắt | Bằng chứng file:dòng | Kịch bản tái hiện | Hậu quả | Đề xuất sửa |
|---|---|---|---|---|---|---|
| TBAI-1 | Cao | Người tạo công việc đã bị gỡ khỏi dự án vẫn nhận thông báo **mới**, kèm trích đoạn bình luận và lý do từ chối nghiệm thu | Chọn người nhận gồm `CreatedBy`, không kiểm còn là thành viên: `internal/application/comment/service.go:92`, `internal/application/kanban/review.go:203`. `internal/domain/collab.go:117` chỉ bỏ nil, bỏ trùng, bỏ người gây ra. Câu INSERT (`db/queries/notification.sql:3-6`) và câu đọc chuông (`db/queries/notification.sql:8-16`) đều không lọc theo `project_member`. FK `fk_task_assignee_member` (`db/migrations/20261211201219_task_assignee_must_be_member.sql:53-56`) chỉ ràng người **nhận** việc, không ràng người **tạo**. Nội dung hiện ở chuông: `frontend/src/features/notifications/components/NotificationBell.tsx:152-153` | 1. Manager A phụ trách dự án P, tạo việc T giao cho C.<br>2. Admin gọi `PUT /api/v1/projects/{P}/manager` chuyển cho Manager B (A vẫn là thành viên, `internal/application/project/service.go:259`).<br>3. B gỡ A khỏi P (A không còn nhận việc nào nên không bị chặn).<br>4. C bình luận vào T, hoặc B từ chối nghiệm thu T.<br>5. A gọi `GET /api/v1/me/notifications` | A không còn mở được dự án (404) nhưng vẫn đọc tối đa 200 ký tự của mỗi bình luận mới và mỗi lý do từ chối ở các việc A từng tạo, kèm tên việc và tên dự án. Không có nút nào trên giao diện để dừng | Khi ghi thông báo, chỉ giữ người nhận còn xem được dự án (lọc theo `project_member` ngay trong câu INSERT) |

Ghi chú cho TBAI-1:
- `docs/decisions.md:215` chốt gửi cho "người nhận + người tạo" nhưng không nói tới người tạo đã rời dự án. `docs/decisions.md:219` chỉ chấp nhận chuông còn hiện thông báo **cũ**. Vì vậy em coi thông báo mới là lỗi, không phải chủ ý.
- Em xếp Cao vì đây là việc lẽ ra bị chặn. Điều kiện xảy ra hẹp (phải chuyển người phụ trách rồi gỡ người cũ), người xem là nhân viên nội bộ; nếu anh coi là hiếm thì hạ xuống Trung bình cũng hợp lý.
- Cùng nguyên nhân: Manager được đổi vai trò sang Admin không xem được dự án (`internal/application/project/service.go:170-172`) nhưng vẫn là người tạo nên vẫn nhận.
- Test đỏ gợi ý: trong `internal/application/comment/service_test.go`, đặt `CreatedBy` là `f.outsider`, cho `f.other` bình luận, đòi `f.outsider` không có trong `UserIDs`. Nếu sửa bằng SQL thì cần test tích hợp thay cho test này.

## Đã kiểm và thấy ổn

**WebSocket và hub**
- Bắt tay kiểm token, trạng thái tài khoản, vai trò từ CSDL và quyền xem dự án trước khi nâng cấp kết nối; chỉ nhận origin của frontend: `internal/transport/httpapi/ws_handler.go:57-80`.
- Khóa tài khoản thì ngắt mọi kết nối: `internal/application/account/service.go:415`. Gỡ thành viên thì ngắt phòng của dự án đó: `internal/application/project/service.go:439`. Cả hai chạy sau commit.
- Token hết hạn thì đóng kết nối: `internal/transport/httpapi/ws_handler.go:92-96`, `:127-128`. Client nối lại bằng token mới và tải lại bảng: `frontend/src/features/kanban/hooks/useProjectSocket.ts:71-90`.
- Còn một khe rất ngắn: bị gỡ đúng lúc giữa kiểm quyền và `Join` thì kết nối sống tới khi token hết hạn. Sự kiện chỉ mang id và vị trí, tải dữ liệu vẫn qua API có kiểm quyền, nên em không tính là lỗi.
- Gửi và đóng kênh đều làm khi giữ `h.mu`, đã bỏ khỏi phòng thì không đóng lần hai, nên không gửi vào kênh đã đóng: `internal/infrastructure/realtime/hub.go:152-163`, `:190-199`.
- Client chậm bị ngắt, không chặn `Publish`: `internal/infrastructure/realtime/hub.go:191-198`. Ghi và ping có timeout 5 giây: `internal/transport/httpapi/ws_handler.go:129-144`.
- `leave()` và hẹn giờ đều được `defer`, em không thấy rò goroutine: `internal/transport/httpapi/ws_handler.go:86-93`.
- Log request chỉ ghi `URL.Path`, không ghi query nên không lộ `access_token`: `internal/transport/httpapi/middleware.go:30`. `deploy/Caddyfile` không bật access log.

**Bình luận, thông báo, nhật ký**
- Đọc và viết bình luận đều kiểm quyền xem dự án, không có quyền thì 404; CEO và Admin không viết được: `internal/application/comment/service.go:28-40`, `:60-66`.
- API trả nguyên văn bình luận nhưng frontend không dùng `dangerouslySetInnerHTML` ở đâu trong `frontend/src`, nên React tự escape.
- Bình luận, nhật ký và thông báo chung một transaction: `internal/application/comment/service.go:72-100`.
- Đọc, đếm, đánh dấu thông báo đều lọc theo `user_id` của người gọi; thông báo của người khác trả 404: `db/queries/notification.sql:16-33`, `internal/application/notification/service.go:42-51`.
- Nhật ký dự án chỉ CEO và Manager phụ trách xem được: `internal/application/activity/service.go`, hàm `ListProject`.
- Phân trang có trần, không tràn `int32`: `internal/domain/page.go:18-32`.

**AI**
- Chỉ Manager phụ trách gọi được; kiểm quyền trước khi xét AI bật hay tắt: `internal/application/ai/service.go:61-71`, `:97-111`.
- Timeout tổng cho cả hai lần thử: `internal/application/ai/service.go:229-230`. Giá trị bị giới hạn 5–29 giây: `internal/domain/ai.go:35-36`, `cmd/api/config.go:95-101`.
- Phản hồi rỗng hoặc bị chặn, JSON sai, thiếu trường đều thành `ErrAIBadOutput`, không panic: `internal/infrastructure/gemini/client.go:96-99`, `:176-219`. `Text()` của SDK tự kiểm khi không có candidate hay content.
- Kết quả phân rã được kiểm lại tiêu đề, mô tả, Story Point: `internal/domain/ai.go:110-131`.
- AI bịa mã người thì bị bỏ: `internal/domain/ai.go:135-155`. Ứng viên chỉ lấy từ thành viên dự án chưa bị khóa: `db/queries/ai_usage_log.sql`, truy vấn `ListAssigneeCandidates`.
- Mỗi lần gọi đều ghi `ai_usage_log`, kể cả lỗi, hết giờ hoặc người dùng hủy: `internal/application/ai/service.go:233-243`.
- API key đi bằng header, không nằm trong URL; lỗi HTTP từ Gemini chỉ ghi mã và trạng thái: `internal/infrastructure/gemini/client.go:105-117`. Client chỉ nhận `apiKeyConfigured`: `internal/transport/httpapi/ai_setting_handler.go:40`.

**Email**
- Gửi đồng bộ nhưng sau commit và có hạn 10 giây cho cả kết nối: `internal/infrastructure/email/smtp.go:25`, `:125-135`.
- Gửi lỗi thì tài khoản vẫn được tạo, API báo `EmailSent = false` và gửi lại được: `internal/application/account/service.go:114-119`, `:329`.
- Header có ký tự xuống dòng bị từ chối: `internal/infrastructure/email/smtp.go:100-103`.
