# 01 — Xác thực, kích hoạt tài khoản, phân quyền (CF-01)

## 1. Truy vết

| Cam kết | Use case | Yêu cầu | Quyết định |
|---|---|---|---|
| CF-01: cấp tài khoản, kích hoạt qua email, JWT + Refresh Token, RBAC 4 vai trò | UC11 (đăng nhập, quản lý phiên), UC01 bước 6 (thư kích hoạt) | YCCN-01..04, 07; YCPCN-05, 06, 10 | B4 (JWT), B7 (kích hoạt 72 giờ), B8 (mật khẩu, khóa 15 phút), B2 (quyền CEO) |

## 2. Bản đồ code

| Tầng | File | Vai trò |
|---|---|---|
| Domain | `internal/domain/user.go` | `Role`, `UserStatus` (pending/active/disabled), `ValidatePassword`, `IsLocked`, `CheckCanLogin`, `MaxFailedLogins = 5`, `LoginLockDuration = 15 phút` |
| Domain | `internal/domain/refresh_token.go` | `AccessTokenTTL = 15 phút`, `RefreshTokenTTL = 7 ngày`, `IsExpired`, `IsRevoked` |
| Application | `internal/application/auth/service.go` | `Login`, `Refresh`, `Logout`, `Me`, `InspectActivation`, `Activate`, `newSession`, `revokeFamily` |
| Application | `internal/application/account/service.go` | `CreateUser` (Admin cấp tài khoản), `ResendActivation`, `send` (gửi thư) |
| Application | `internal/application/authz/authz.go` | **Ma trận quyền** `matrix`, `Can`, `Require`, `RequireProjectManager` |
| Application | `internal/application/securetoken/securetoken.go` | Sinh token ngẫu nhiên + băm SHA-256 |
| Infrastructure | `infrastructure/security/jwt.go`, `bcrypt.go` | Ký/kiểm JWT HS256; băm mật khẩu |
| Infrastructure | `infrastructure/postgres/user_repo.go`, `refresh_token_repo.go` | `RegisterLoginFailure`, `RecordLoginSuccess`, `RevokeIfActive`, `RevokeFamily` |
| Infrastructure | `infrastructure/email/smtp.go` | Gửi thư qua SMTP (dev: Mailpit) |
| Transport | `transport/httpapi/auth_handler.go` | `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/me`, `/auth/activation/verify`, `/auth/activation`; đặt cookie refresh |
| Transport | `transport/httpapi/auth_middleware.go` | `requireAuth` (đọc Bearer), `requirePermission(perm)` |
| Transport | `transport/httpapi/ratelimit.go` | Token bucket theo IP cho login/kích hoạt/refresh |
| CSDL | `db/migrations/20261119092421_create_auth_tables.sql` | `role`, `app_user`, `refresh_token` |
| Frontend | `features/auth/model/session.ts`, `shared/api/http.ts`, `features/auth/components/guards.tsx`, `app/layout/menu.ts` | Giữ access token trong bộ nhớ, tự làm mới khi 401, chặn route theo quyền |

## 3. Đường đi của request

### 3.1. Đăng nhập (`POST /api/v1/auth/login`)

1. `ratelimit` kiểm theo IP: 10 lượt, hồi 1 lượt mỗi 6 giây. Vượt → 429 kèm `Retry-After`.
2. `authHandler.login` decode `{email, password}`, rồi gọi `auth.Service.Login`.
3. `Login` (`application/auth/service.go` dòng 43):
   - Chuẩn hóa email (`NormalizeEmail`: cắt khoảng trắng, chữ thường), rồi `GetByEmail`.
   - **Không có user**: vẫn chạy `hasher.Compare(dummyHash, …)` để **thời gian phản hồi như nhau**. Trả lỗi chung `ErrInvalidCredentials`, không nói sai email hay sai mật khẩu (UC11).
   - **Đang bị khóa** → `ErrAccountLocked` (423).
   - **Sai mật khẩu** → `RegisterLoginFailure` tăng `failed_login_count`. Đủ 5 lần thì đặt `locked_until = now + 15 phút` (trong **một câu SQL**, an toàn khi có request song song).
   - **Đúng mật khẩu** → `CheckCanLogin` (pending/disabled thì chặn), `RecordLoginSuccess` (về 0 lần sai), rồi `newSession`.
4. `newSession`:
   - Ký access JWT (15 phút).
   - Sinh refresh token ngẫu nhiên, **lưu bản băm**, `family_id` mới.
5. `writeSession`:
   - Trả access token trong JSON.
   - Đặt refresh token vào cookie `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth` (B4).

### 3.2. Làm mới (`POST /api/v1/auth/refresh`), cơ chế xoay vòng có phát hiện dùng lại

1. Đọc cookie, băm, rồi tìm trong `refresh_token`.
2. Token **đã bị thu hồi** mà vẫn được gửi lên → dấu hiệu bị đánh cắp → `revokeFamily`: thu hồi **cả họ** token, buộc đăng nhập lại.
3. Token còn hạn → `RevokeIfActive`. Câu lệnh này chỉ thu hồi nếu chưa ai thu hồi. Trả `false` nghĩa là request khác vừa dùng nó → thu hồi cả họ.
4. Kiểm user còn đăng nhập được, rồi `newSession` **cùng `family_id`**.

### 3.3. Kích hoạt

1. Admin gọi `POST /users` → `account.Service.CreateUser`:
   - Tạo user `status = pending`.
   - Lưu `activation_token_hash` và `activation_expires_at = now + 72 giờ`.
   - Gửi thư có link `APP_BASE_URL/activate?token=…`.
2. Trang kích hoạt đọc token, **xóa khỏi thanh địa chỉ ngay** (quyết định C), rồi `POST /auth/activation/verify` với token trong body (không để token nằm ở query hay log).
3. `POST /auth/activation` với `{token, password}`:
   - `ValidatePassword`: ≥ 8 ký tự, có chữ và số.
   - Băm, đặt `status = active`, xóa token.

### 3.4. Mỗi request sau đăng nhập

`requireAuth` đọc `Authorization: Bearer`, kiểm chữ ký và hạn. Hợp lệ thì đặt `authz.Principal{UserID, Role}` vào context. Handler lấy ra bằng `principalFrom(ctx)`.

## 4. Quy tắc nghiệp vụ

| Quy tắc | Cài đặt | Test chứng minh |
|---|---|---|
| Thông báo sai chung chung, thời gian như nhau | `Login`: `dummyHash` ở các nhánh lỗi | `application/auth/service_test.go` |
| 5 lần sai → khóa 15 phút | `domain/user.go` hằng số; `RegisterLoginFailure` | `auth/service_test.go`; `TestLogin_Errors_MapToHTTP_CF01` |
| Refresh xoay vòng, dùng lại → thu hồi cả họ | `Refresh`, `revokeFamily` | `TestRefresh_WithCookie_RotatesCookie_CF01`, `TestRefresh_Invalid_Returns401AndClearsCookie_CF01` |
| Đăng xuất idempotent | `Logout` không lỗi khi không có token | `TestLogout_NoCookie_Returns204WithoutCallingService_CF01` |
| Tài khoản bị vô hiệu sau khi đã đăng nhập thì `/me` trả 401 | `Me` kiểm lại trạng thái | `TestMe_AccountDisabledAfterLogin_Returns401_CF01` |
| Ma trận quyền theo vai trò | `authz.matrix` | `application/authz/authz_test.go`, `tc_design_test.go`; `TestUsersEndpoints_RoleMatrix_CF01` |
| Cookie refresh luôn `Secure` | `writeSession` | `TestLogin_Valid_ReturnsTokenAndSecureCookie_CF01` |

## 5. Ma trận quyền thực tế (`authz.go`)

| Quyền | Admin | CEO | Manager | Member |
|---|:-:|:-:|:-:|:-:|
| `users.manage` (quản lý nhân sự) | ✓ | ✓ | | |
| `org.manage` (phòng ban, chức danh, kỹ năng, nhãn) | ✓ | ✓ | | |
| `settings.manage` (hệ số SP → giờ) | ✓ | ✓ | | |
| `users.assign_ceo` | | ✓ | | |
| `projects.view_all` | | ✓ | | |
| `dashboard.company.view` | | ✓ | | |
| `projects.create` | | | ✓ | |
| `projects.view_own` | | | ✓ | ✓ |
| `dashboard.team.view` | | | ✓ | |
| `tasks.claim` (tự nhận việc) | | | | ✓ |

Ngoài ma trận này còn **quyền theo tài nguyên** (YCPCN-06, 07). Ví dụ `RequireProjectManager(pr, managerID)` đòi hỏi người gọi phải là **chính Manager phụ trách** dự án đó, chứ không chỉ có vai trò Manager.

## 6. Dữ liệu

```sql
-- Tình trạng tài khoản
SELECT email, r.code AS role, status, failed_login_count, locked_until, last_login_at,
       activation_expires_at IS NOT NULL AS dang_cho_kich_hoat
FROM app_user u JOIN role r ON r.id = u.role_id ORDER BY r.id, email;

-- Phiên đăng nhập: mỗi family là một chuỗi xoay vòng
SELECT u.email, t.family_id, count(*) AS so_lan_xoay,
       count(*) FILTER (WHERE t.revoked_at IS NULL AND t.expires_at > now()) AS con_hieu_luc
FROM refresh_token t JOIN app_user u ON u.id = t.user_id
GROUP BY u.email, t.family_id ORDER BY max(t.created_at) DESC LIMIT 10;
```

Ràng buộc đáng chú ý:
- `ck_app_user_active_has_password`: tài khoản `active` bắt buộc có `password_hash`.
- `uq_app_user_email` đặt trên `lower(email)` (R14).
- `uq_refresh_token_hash`.

## 7. Đối chiếu thiết kế

| Thiết kế | Code | Đánh giá |
|---|---|---|
| UC11: access 15 phút, refresh 7 ngày, xoay vòng, đăng xuất thu hồi | Đúng như vậy | ✅ |
| Bảng 4.11 `refresh_token.replaced_by_token_id` để phát hiện dùng lại | Dùng `family_id` + thu hồi cả họ | ⚠️ Khác cách, cùng mục đích. Cách "họ token" là cách khuyến nghị phổ biến. Sửa Bảng 4.11 |
| Bảng 4.11 `ip_address`, `user_agent` | Không có | ⚠️ Bỏ để giảm dữ liệu cá nhân; ghi chú trong quyển |
| Bảng 4.6 `app_user`: `phone_number`, `hire_date`, `gender`, `avatar_url`, `date_of_birth` | Không có | ⚠️ Rút gọn hồ sơ. Nếu giữ trong quyển thì đánh dấu "thiết kế đầy đủ, bản cài đặt rút gọn" |
| Bảng 4.6 `employment_status` tách khỏi xóa mềm (D17), `resigned_at` | `status` = pending/active/disabled; không xóa vật lý | ⚠️ `disabled` đóng vai "nghỉ việc". YCCN-09 vẫn đạt: không xóa vật lý |
| Bảng 4.6 `activated_at` | Suy ra từ `status = active` | ⚠️ Nhỏ |
| Bảng 4.6 `wip_limit` theo **người** | WIP đặt theo **dự án** (`project.wip_limit`), đếm riêng từng người trong dự án | ⚠️ Xem file 05 |
| Kiểu ENUM PostgreSQL (Bảng 4.4) | `text` + `CHECK (… IN (…))`, riêng vai trò dùng bảng `role` | ⚠️ Thêm giá trị không cần `ALTER TYPE`. Sửa Bảng 4.4 |
| D06, YCCN-39: CEO có **toàn bộ quyền** của các vai trò khác | CEO = quyền Admin + xem mọi dự án + Dashboard. **Không** tạo dự án, công việc, nghiệm thu, log time | ⚠️ **Quan trọng.** Code theo `CLAUDE.md` §5.2 ("CEO chỉ xem"). Bạn phải chọn một cách và sửa quyển hoặc code cho thống nhất |
| YCCN-04 đổi mật khẩu, YCCN-05 sửa thông tin cá nhân | Chưa có endpoint | ❌ Không thuộc CF-01. Ghi "chưa cài đặt" hoặc bổ sung nếu còn thời gian |
| Admin không xem dự án | `ViewAllProjects` chỉ có ở CEO; Admin nhận 403 ở danh sách, 404 ở chi tiết | ✅ theo `CLAUDE.md` §5.3. Hội đồng có thể hỏi vì sao hai mã khác nhau (file 03) |

## 8. Tự kiểm tra

- 🔎 Đọc `Login` từng dòng. Tìm 3 chỗ gọi `dummyHash` (không có user, đang bị khóa, chưa đặt mật khẩu) và giải thích vì sao nhánh nào cũng phải tốn thời gian băm như nhánh sai mật khẩu.
- 🔎 Chạy test:
  ```bash
  cd backend && go test ./internal/application/auth/ -v -run 'Refresh|Login'
  ```
- 🔎 Trên trình duyệt:
  - Đăng nhập, mở DevTools → Application → Cookies. Thấy cookie refresh `HttpOnly`, `Path=/api/v1/auth`.
  - Mở Network, đợi 15 phút (hoặc sửa `ACCESS_TOKEN_TTL=1m` trong `.env` của bạn), rồi bấm một trang. Thấy request bị 401, sau đó tự gọi `/auth/refresh` và gửi lại request.
- 🔎 Thử phát hiện dùng lại token:
  - Sao chép giá trị cookie refresh, gọi `/auth/refresh` hai lần bằng `curl` với cùng giá trị.
  - Lần hai phải 401.
  - Trên trình duyệt, phiên cũng bị đăng xuất (vì cả họ token đã bị thu hồi).
  - Hướng dẫn `curl` ở `manual-test-guide.md` §2.2.
- 🔎 Khóa tài khoản: xem `manual-test-guide.md` §2.3.

## 9. Câu hỏi phản biện

💬 **Vì sao access token không lưu localStorage?**
Một lỗi XSS là đọc được localStorage. Access token để trong biến bộ nhớ (`session.ts`), còn refresh token nằm trong cookie `HttpOnly` mà JavaScript không đọc được. Đánh đổi: tải lại trang thì phải gọi `/auth/refresh` một lần để lấy access token mới.

💬 **JWT phi trạng thái, vậy khóa tài khoản đang đăng nhập thế nào?**
Access token còn sống tối đa 15 phút. Lần làm mới tiếp theo, `Refresh` kiểm `CheckCanLogin` và thu hồi cả họ token. `/auth/me` cũng kiểm lại trạng thái. Đó là đánh đổi có chủ ý của JWT: không cần tra CSDL ở mỗi request.

💬 **Hai tab cùng làm mới token thì sao?**
- Ở frontend, `session.ts` dùng **chung một promise** cho mọi lời gọi refresh trong cùng một tab.
- Giữa hai tab khác nhau: tab chậm hơn dùng lại token cũ nên cả phiên bị thu hồi. Đây là giới hạn đã ghi trong quyết định C (20/11).

💬 **Vì sao 423 khi khóa, chẳng phải lộ email tồn tại sao?**
Đúng, đây là đánh đổi đã ghi trong quyết định C (20/11): trải nghiệm rõ ràng được đổi lấy mức lộ thấp. Có giới hạn tần suất theo IP để giảm dò quét.

💬 **bcrypt có giới hạn 72 byte, mật khẩu tiếng Việt dài thì sao?**
Test thiết kế đã xét biên 72 byte với ký tự nhiều byte (`docs/testing/test-report.md` mục Bài học). Bạn mở `domain/user.go` (`ValidatePassword`) để xem giới hạn độ dài.

## Checklist

- [ ] Kể lại được 5 bước của `Login` không cần nhìn code
- [ ] Giải thích "họ token" (family) và khi nào cả họ bị thu hồi
- [ ] Đọc bảng `matrix` trong `authz.go`, đối chiếu bảng ở mục 5
- [ ] Quyết định về quyền CEO: sửa quyển (D06, YCCN-39, Hình 3.1) **hoặc** sửa `authz.go`
- [ ] Chạy 3 thí nghiệm ở mục 8
- [ ] Ghi vào file 13 các chỗ ⚠️ bạn chọn "sửa quyển"
