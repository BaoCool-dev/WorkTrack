# Miền quyen — xác thực, phân quyền, middleware, giới hạn tần suất (lượt 20261220-0017)

Em chỉ đọc code ở commit d2fa508, chưa chạy test hay lời gọi API nào. Có 2 phát hiện mới, đều Trung bình; không có Nghiêm trọng, Cao hay Chưa chắc. Em không tìm thấy lỗi nào do bản sửa đặt lại mật khẩu (QUYEN-1) sinh ra; cả hai dòng dưới là chỗ có từ trước mà lượt trước chưa ghi.

| Mã | Mức | Tóm tắt | file:dòng | Kịch bản tái hiện | Hậu quả | Đề xuất |
|---|---|---|---|---|---|---|
| QUYEN-5 | Trung bình | `deploy.sh admin` chạy lại cho email đang `pending` thì bỏ qua vai trò và họ tên mới, nhưng vẫn in link như thành công | `deploy/deploy.sh:73-78` (`DO UPDATE` chỉ ghi token và hạn, không ghi `role_id`, `full_name`) | 1) `./deploy/deploy.sh admin ceo@x.vn "Tên"`, quên chữ `ceo` nên vai trò là admin. 2) Chạy lại có `ceo` ở cuối: lệnh in link mới. 3) Mở link, đặt mật khẩu: tài khoản vẫn là Admin. Tương tự nếu email đó đã được tạo trên giao diện với vai trò Member | Tưởng đã có CEO nhưng chưa có. Admin không tự gán được vai trò CEO. Cách gỡ: chạy lại lệnh với email khác, hoặc sửa bằng `deploy.sh psql` | Cập nhật thêm `role_id`, `full_name` khi `pending`; in vai trò thật sau khi ghi, và báo lỗi nếu không có dòng nào được ghi |
| QUYEN-6 | Trung bình | Hai CEO khóa (hoặc hạ vai trò) lẫn nhau cùng lúc thì hệ thống còn 0 CEO hoạt động | `backend/internal/application/account/service.go:427-446` (chỉ chặn tự khóa và Admin active cuối cùng; không có phép kiểm tương ứng cho CEO), `:238-249` (đổi vai trò cũng vậy); người thao tác chỉ được kiểm ở `auth_middleware.go` trước transaction, không kiểm lại bên trong | Có đúng hai CEO A và B. A gọi `POST /users/{B}/lock`, B gọi `POST /users/{A}/lock` cùng lúc, cả hai đã qua middleware. Hai transaction lần lượt thành công vì mỗi bên chỉ xét tài khoản đích. Nếu thao tác lần lượt thì không xảy ra: người bị khóa trước nhận 401 | Không còn CEO; Admin không mở khóa được CEO (`requireLockableRole`, `:489`) và không gán được vai trò CEO. Cách gỡ: `deploy.sh admin <email mới> "<Tên>" ceo`, rồi CEO mới mở khóa. Rất hiếm vì cần đúng hai CEO bấm cùng lúc | Trong transaction, khóa tập CEO active rồi đếm, và kiểm lại người thao tác còn active |

## Đã kiểm và thấy ổn

### Đặt lại mật khẩu (QUYEN-1)

- **Ai gửi được cho ai**: Admin chỉ gửi cho Manager và Member; Admin gửi cho Admin khác, CEO hoặc chính mình đều bị 403. CEO gửi được cho mọi vai trò, kể cả chính mình. Vai trò và trạng thái đích đọc lại sau khi khóa hàng — `account/service.go:363-391, 489`. Khớp `docs/decisions.md:114`.
- **Không chiếm được tài khoản**: Admin không nhận được token hay link. Link chỉ gửi tới email đã lưu, và email không sửa được sau khi tạo — `user_handler.go` (`updateUserRequest`), `UpdateUserProfile`. Response là 204 không có body.
- **Đua gửi link và đặt lại**: gửi link mới thay hash cũ. Câu đặt lại đòi đúng hash, `status = 'active'` và còn hạn, nên chỉ một bên thắng — `app_user.sql:68, 97`.
- **Đua khóa tài khoản và đặt lại**: khóa xóa hash và đổi trạng thái trong cùng câu lệnh. Đặt lại đến sau nhận "link không hợp lệ"; khóa đến sau thì thu hồi phiên như thường — `app_user.sql:238`, `account/service.go:427`. Mở khóa cũng xóa hash, nên link cũ không sống lại.
- **Đua gửi link và đổi vai trò**: cả hai khóa hàng tài khoản đích nên chạy lần lượt. Link đã gửi vẫn dùng được sau khi người đó được nâng vai trò; link nằm trong hộp thư của chính họ nên không thêm quyền cho ai.
- **Đặt mật khẩu và thu hồi phiên** nằm trong một câu SQL, không thể xong một nửa; đồng thời xóa khóa 15 phút — `app_user.sql:68-88`.
- **Kích hoạt và đặt lại không lẫn nhau**: `ActivateUser` đòi `pending`, `ResetUserPassword` đòi `active`, `SetActivationToken` đòi `pending` — `app_user.sql:55, 68, 90`. Trạng thái đổi giữa lúc kiểm và lúc ghi thì 0 dòng, trả lỗi link không hợp lệ.
- **Gửi email lỗi**: trả 502 sau khi đã lưu token; link cũ hết hiệu lực nhưng mật khẩu cũ vẫn dùng được, Admin gửi lại được — `account/service.go:392-398`. SMTP có hạn 10 giây, và gửi sau khi commit nên không giữ khóa hàng.
- **Nơi khác ghi cột token**: `UpsertSeedUser` xóa token (`app_user.sql:127`); seed từ chối chạy ở production (`cmd/seed/main.go`). `deploy.sh admin` chỉ ghi khi `pending`, cách băm khớp `securetoken.Hash`. Với tài khoản active, lệnh này vẫn in link không dùng được: đã biết từ QUYEN-1 của lượt trước.
- **Lộ token**:
  - Log API chỉ ghi `URL.Path`; token gửi trong body của POST.
  - Activity log chỉ ghi "yêu cầu đặt lại mật khẩu".
  - nginx bỏ phần query và Referer; Caddy lọc URI và Referer trong log lỗi.
  - Trang đặt mật khẩu xóa token khỏi thanh địa chỉ — `ActivateView.tsx`.
- **Giới hạn tần suất**: kiểm link và đặt mật khẩu vẫn dùng chung hạn mức với đăng nhập — `router.go`. Hệ quả khi chung IP đã ghi ở QUYEN-2.

### Phần còn lại của miền

- Route mới `POST /users/{id}/password-reset-email` nằm sau `requireAuth` và `ManageUsers` — `router.go:144`. Không route nào khác đổi quyền.
- Gộp `setLocked` thành `runOnUser` không đổi hành vi của khóa, mở khóa, gửi lại kích hoạt — `user_handler.go`.
- Bản sửa KANBAN-2 nhất quán: các chỗ kiểm quyền ghi theo người phụ trách đều xét thêm vai trò Manager — `domain/kanban.go:42`, `domain/collab.go:28`, `domain/timelog.go:105`, `domain/review.go:92`, `authz.go:85`. `project/service.go:173` không xét vai trò Manager nhưng chỉ cho quyền xem.
- JWT, refresh xoay vòng, đọc lại trạng thái và vai trò ở mỗi request, WebSocket: đọc lại, không thấy lỗi mới.

## Chưa đọc tới

- Nội dung các file test, kể cả `password_reset_integration_test.go`: em chỉ xem tên test. Sổ này không khẳng định test đã phủ các tình huống đua ở trên.
- Bộ lọc log của Caddy và nginx: chỉ đọc cấu hình, chưa chạy thử với một request lỗi thật.
- Ma trận route × quyền ở tầng service của task, kanban, report, label, comment, AI: không rà lại từng route, dựa vào bảng của lượt trước và phần diff của các hàm kiểm quyền.
- `scripts/seed-demo.sql`: chỉ thấy nó chèn thẳng `app_user`, chưa đọc cả file.
