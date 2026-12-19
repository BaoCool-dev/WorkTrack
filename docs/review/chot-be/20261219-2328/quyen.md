# Miền quyen — xác thực, phân quyền, middleware, giới hạn tần suất (lượt 20261219-2328)

Em chỉ đọc code, chưa chạy lời gọi API nào. Có 4 phát hiện: 0 Nghiêm trọng, 1 Cao, 3 Trung bình. Em không tìm thấy IDOR hay route thiếu kiểm quyền.

| Mã | Mức | Tóm tắt | Bằng chứng file:dòng | Kịch bản tái hiện | Hậu quả | Đề xuất sửa |
|---|---|---|---|---|---|---|
| QUYEN-1 | Cao (thiếu chức năng, cần anh quyết) | Tài khoản đã kích hoạt mà quên mật khẩu thì không có đường nào lấy lại, kể cả Admin, CEO hay script deploy | `backend/internal/transport/httpapi/router.go:122-128` (không có route đổi/đặt lại mật khẩu); `backend/internal/application/account/service.go:342-343` (gửi lại kích hoạt chỉ khi `pending`); `backend/db/queries/app_user.sql` (`ActivateUser`, `SetActivationToken` đều đòi `status = 'pending'`); `deploy/deploy.sh:61-64` (`ON CONFLICT` chỉ ghi token khi `pending`, nhưng dòng 66-67 vẫn in link) | 1) Kích hoạt một Member. 2) Admin gọi `POST /api/v1/users/{id}/activation-email` → lỗi "đã kích hoạt" (`ErrUserAlreadyActive`). 3) Khóa rồi mở khóa: `status` về `active`, mật khẩu cũ giữ nguyên. 4) Tạo lại cùng email → `EMAIL_TAKEN` | Người đó mất hẳn tài khoản, phải sửa bằng SQL trên máy chủ. Mật khẩu bị lộ cũng không đổi được: mở khóa là mật khẩu cũ dùng lại được. `docs/review/13-bang-lech-thiet-ke.md:40` (C2) đã ghi thiếu YCCN-04 "đổi mật khẩu" mức P2, nhưng chưa nêu trường hợp quên mật khẩu | Cho Admin/CEO cấp link đặt lại mật khẩu dùng một lần cho tài khoản active (theo luật vai trò thấp hơn), dùng xong thu hồi mọi refresh token; nếu không làm thì ghi quy trình SQL vào `docs/deploy.md` |
| QUYEN-2 | Trung bình | Cả văn phòng ra Internet bằng một IP công cộng thì dùng chung một hạn mức đăng nhập/kích hoạt và một hạn mức làm mới phiên | `backend/internal/transport/httpapi/ratelimit.go:87, 120-135` (khóa theo IP); `router.go:57-58` (đăng nhập 10 lượt, hồi 1 lượt/6 giây; làm mới 30 lượt, hồi 1 lượt/2 giây); `router.go:123-125` (đăng nhập, kiểm link, đặt mật khẩu chung một bộ đếm); `frontend/src/features/auth/model/session.ts` (`refresh`: mọi lỗi HTTP, kể cả 429, đều gọi `clear()`) | Gửi 11 `POST /auth/login` liên tiếp từ cùng IP bằng 11 email khác nhau → lượt 11 nhận 429. Buổi triển khai: mỗi người tốn 3 lượt (kiểm link, đặt mật khẩu, đăng nhập), nên 30 người cùng kích hoạt cần 90 lượt, tức khoảng 8 phút | Người làm đúng vẫn bị báo "thao tác quá nhanh". Một máy gọi sai liên tục chặn được đăng nhập của cả văn phòng. Nếu 429 rơi vào lượt làm mới phiên, người đang làm việc bị đưa về màn đăng nhập. Chờ thì tự hết. Con số hạn mức đã chốt ở `docs/decisions.md:139`, nhưng dòng đó không xét trường hợp chung IP | Giới hạn chặt theo cặp IP + email cho đăng nhập (theo token cho kích hoạt), và nới hạn mức theo IP |
| QUYEN-3 | Trung bình | Tạo tài khoản gõ nhầm email thì không thu hồi được lời mời khi người nhận chưa kích hoạt | `backend/internal/application/account/service.go:396-398` (chỉ khóa được tài khoản `active`); `router.go:135-147` (không có route xóa/hủy); `docs/decisions.md:159` (email chỉ đọc sau khi tạo) | 1) `POST /users` với email nhầm của người ngoài, vai trò manager. 2) `POST /users/{id}/lock` → 409 `USER_STATUS_TRANSITION`. 3) Người ngoài mở link trong 72 giờ, đặt mật khẩu và đăng nhập được | Người ngoài có thể vào hệ thống với vai trò đã gán; Admin chỉ khóa được sau khi họ đã kích hoạt. Cách giảm thiểu hiện có: hạ vai trò xuống member trong lúc chờ. Tài khoản nhầm nằm lại vĩnh viễn trong danh sách | Cho khóa tài khoản `pending` và xóa token kích hoạt cùng lúc (cần lưu ý lúc mở khóa phải về `pending` vì chưa có mật khẩu) |
| QUYEN-4 | Trung bình | Chuỗi chứa byte NUL (hoặc UTF-8 hỏng trên query) không bị chặn ở đầu vào, PostgreSQL từ chối và API trả 500 | `backend/internal/transport/httpapi/decode.go:21-33` (không kiểm ký tự); `backend/internal/application/task/service.go:119-125` và `backend/internal/application/account/service.go:128-131` (chỉ cắt khoảng trắng, đếm độ dài); `backend/internal/infrastructure/postgres/convert.go` (chỉ dịch lỗi unique, FK, check); `errors.go:203-204` (lỗi lạ → 500) | `GET /api/v1/me/tasks?search=%00` hoặc `?search=%FF`; `POST /api/v1/departments` với `{"name":"a\u0000b"}`. Em suy ra từ code và hành vi của PostgreSQL (SQLSTATE 22021), chưa chạy thử | Người dùng thấy "Đã có lỗi xảy ra" thay vì lỗi nhập liệu, log có thêm dòng ERROR. Không hỏng và không lộ dữ liệu | Ánh xạ SQLSTATE 22021 thành 400 tại `writeError` |

## Lỗi đã biết còn tồn tại

- A6: CEO có toàn bộ quyền Admin, khác quyển — `backend/internal/application/authz/authz.go:49-54`. Code khớp `docs/decisions.md` B2.
- A11: khóa do sai mật khẩu trả 423 nên đoán được email có tồn tại — `backend/internal/application/auth/service.go` (`Login`, nhánh `IsLocked`).
- A10 có vẻ đã xử lý: có route khóa/mở ở `router.go:145-146`. Bảng trong `docs/review/17-checklist-ra-soat.md` chưa cập nhật.
- Đã chấp nhận trong `docs/decisions.md:154-155`: thu hồi token cũ và chèn token mới không chung transaction; hai tab làm mới cùng lúc thì thu hồi cả phiên. Hậu quả là phải đăng nhập lại, không thêm quyền cho ai.

## Đã kiểm và thấy ổn

### Route × quyền (đã theo tới service)

Mọi route dưới đây, trừ nhóm công khai và WebSocket, đi qua `requireAuth` (`router.go:132`). "Xem được dự án" = CEO, Manager phụ trách hoặc thành viên; người khác nhận 404 (`project/service.go:162-184`).

| Route | Ai được | Chỗ kiểm |
|---|---|---|
| `/healthz`, `/readyz`, `/auth/login`, `/auth/activation*`, `/auth/refresh`, `/auth/logout` | Công khai; login, activation, refresh có giới hạn tần suất | `router.go:122-128` |
| `GET /auth/me`, `/me/notifications*`, `/me/week-hours` | Chính mình, lọc theo `actor.UserID` | `notification.sql:16-33`, `report/service.go:76-83` |
| `GET /me/tasks`, `/me/wip` | Manager, Member; chỉ việc của mình | `task/service.go:171-193`, `task.sql:32-35` |
| `/users*` | Admin, CEO; sửa tài khoản CEO chỉ CEO | `router.go:136`, `account/service.go:290-295` |
| `POST /users/{id}/lock`, `/unlock` | Admin (chỉ với Manager/Member), CEO | `account/service.go:381-398, 455-466` |
| `/departments*`, `/job-titles*`, `/skills*` | Admin, CEO | `router.go:151`, `org/service.go:21-205` |
| `GET /projects` | CEO: tất cả; Manager/Member: dự án của mình; Admin: 403 | `project/service.go:120-128` |
| `POST /projects` | Manager | `project/service.go:83` |
| `PUT /projects/{id}/manager` | Admin, CEO | `project/service.go:261` |
| `GET` dự án, `/members`, `/board`, `/board/tasks`, `/tasks`, `/labels` | Xem được dự án | `project/service.go:307, 357, 452`; `kanban/service.go:38`; `task/service.go:141`; `label/service.go:161-163` |
| Ghi dự án, thành viên, cột, thứ tự cột, luật chuyển, WIP; `GET /member-candidates` | Manager phụ trách; thao tác ghi kiểm lại sau khi khóa dòng | `project/service.go:187-229, 235, 312-331, 372, 391, 417` |
| Ghi nhãn dự án | Manager phụ trách; SQL ghép thêm `project_id` | `label/service.go:178-238`, `label.sql:46-50` |
| `GET /projects/{id}/reports` | CEO, Manager phụ trách | `report/service.go:34-42` |
| `GET /projects/{id}/activity` | CEO, Manager phụ trách (Manager khác 404) | `activity/service.go:46-63` |
| `POST /projects/{id}/ai/decompose`, `/tasks/{id}/ai/suggest-assignees` | Manager phụ trách | `ai/service.go:65, 105` |
| `GET /tasks/{id}`, `/subtasks`, `/comments`, `/time-logs`, `/time-log-window`, `/reviews` | Xem được dự án chứa việc | `view` trong `task/service.go:98`, `subtask/service.go:34`, `comment/service.go:28`, `timelog/service.go:31`, `kanban/service.go:88` |
| `POST /projects/{id}/tasks`, `PUT /tasks/{id}` | Manager phụ trách; người nhận phải là thành viên | `task/service.go:227-239, 256, 324` |
| `POST /tasks/{id}/claim` | Member thuộc dự án | `task/service.go:404-432` |
| `POST /tasks/{id}/move` | Manager phụ trách hoặc người nhận, tính lại trong transaction; cột phải thuộc đúng dự án | `kanban/service.go:187-210` |
| `POST /tasks/{id}/review/*` | Manager phụ trách | `kanban/review.go:86-95`, `domain/review.go:91-96` |
| Ghi việc con, ghi giờ | Manager phụ trách hoặc người nhận việc cha | `domain/collab.go:24-35`, `domain/timelog.go:101-112` |
| `DELETE /time-logs/{id}` | Chính người ghi, và còn xem được dự án | `timelog/service.go:149-163` |
| `POST /tasks/{id}/comments` | Xem được dự án và vai trò được bình luận | `comment/service.go:59-66` |
| `GET /reports/company` | CEO | `report/service.go:59` |
| `GET /labels`, `GET /settings` | Mọi vai trò; số việc của nhãn chỉ đếm trong dự án xem được | `label/service.go:77-88`, `setting/service.go:48-51` |
| Ghi `/labels`, `PUT /settings`, `/settings/ai` | Admin, CEO | `label/service.go:99, 145`, `setting/service.go:66`, `setting/ai.go:89, 104` |
| `GET /projects/{id}/ws` | Token hợp lệ, tài khoản active, xem được dự án; kiểm Origin; tự đóng khi token hết hạn | `ws_handler.go:56-102` |

### Các điểm khác

- Khóa hoặc hạ vai trò có hiệu lực ngay: mỗi request đọc lại trạng thái và vai trò từ CSDL — `auth_middleware.go:31-44`. Khóa còn thu hồi refresh token và ngắt WebSocket — `account/service.go:405-415`. Refresh cũng kiểm trạng thái — `auth/service.go` (`Refresh`).
- Token kích hoạt: 256 bit ngẫu nhiên, CSDL chỉ giữ hash, hạn 72 giờ, dùng một lần nhờ `UPDATE` có điều kiện token + `pending` + hạn — `app_user.sql` (`ActivateUser`).
- Refresh token: thu hồi bằng `UPDATE ... revoked_at IS NULL` nên hai request song song chỉ một bên thắng; dùng lại token cũ thì thu hồi cả họ — `refresh_token.sql`, `auth/service.go` (`Refresh`).
- Cookie refresh có `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/api/v1/auth` — `auth_handler.go` (`writeSession`, `clearRefreshCookie`).
- JWT chỉ nhận HS256, bắt buộc hạn và issuer — `security/jwt.go:61-69`. `JWT_SECRET` thiếu hoặc dưới 32 byte thì không khởi động — `cmd/api/config.go:75-76`.
- Bộ đếm sai mật khẩu tăng nguyên tử trong SQL — `app_user.sql` (`RegisterLoginFailure`).
- `X-Forwarded-For`: bản production bật `TRUST_PROXY_HEADERS`, lấy phần tử cuối do proxy đặt; compose production không mở cổng của `api` ra ngoài, nên client không gửi header thẳng tới API được và người dùng ở các IP khác nhau không khóa lẫn nhau — `ratelimit.go:115-135`, `deploy/docker-compose.prod.yml`.
- Body tối đa 1 MiB, từ chối trường lạ — `decode.go:13-33`. UUID trên đường dẫn đều parse, sai trả 400. Số trang có trần để offset không tràn int32 — `domain/page.go:7-32`.
- Mật khẩu kiểm theo byte (tối đa 72) trước khi băm nên bcrypt không lỗi với tiếng Việt có dấu — `domain/user.go:73-76`.
- Lỗi miền đều có ánh xạ HTTP, trừ `ErrRefreshTokenNotFound` được xử lý ngay trong `auth/service.go`.
- Không thấy secret viết cứng trong file theo dõi bởi git ở `backend/`, `deploy/`, `.github/`, `scripts/`; `.env.example` chỉ có giá trị mẫu. Seed từ chối chạy ở production — `cmd/seed/main.go:85`.
