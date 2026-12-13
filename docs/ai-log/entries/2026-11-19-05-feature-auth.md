---
title: feature auth
date: 2026-11-19
tool: Claude Code
model: claude-opus-5-5
surface: terminal
type: code
scope: CF-01
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
<!-- 1–2 câu: định làm gì, gắn mã yêu cầu nào -->
Làm trọn CF-01 (xác thực và phân quyền) ở chế độ tự chạy: bảng tài khoản/vai trò/refresh token, Admin tạo tài khoản → email kích hoạt (B7) → đặt mật khẩu (B8), đăng nhập JWT access + refresh xoay vòng (B4), đăng xuất, `/auth/me`, gói `authz` duy nhất quyết định quyền (B2), giới hạn tần suất; frontend đăng nhập, kích hoạt, AuthProvider, route guard, AppShell, shared/ui; `make seed`, `make dev-local`.

## Prompt đã dùng
<!-- Dán NGUYÊN VĂN prompt chính (lấy từ: python3 scripts/ai-log/ai_log.py prompts --since-last-ai-commit).
     Mỗi prompt một dòng bắt đầu bằng ">". Dài quá thì rút gọn và ghi [rút gọn]. Không dán secret. -->
> Chế độ tự chạy (CLAUDE.md §7c) — không hỏi người dùng, người dùng không có mặt. Nhánh hiện tại: feature/auth (mọc từ chore/scaffold). PR sẽ tạo với --base chore/scaffold --draft. Môi trường: Máy KHÔNG có Docker (B12)… Phạm vi nhánh này: CF-01. Backend: bảng app_user, role, refresh_token; Admin tạo tài khoản → email kích hoạt qua Mailpit (B7) → đặt mật khẩu (B8); đăng nhập; JWT access + refresh xoay vòng (B4); đăng xuất; GET /api/v1/auth/me; khóa đăng nhập (B8); module internal/application/authz…; Frontend: trang đăng nhập, trang kích hoạt, AuthProvider, route guard, AppShell, shared/ui… make seed (B11). Test đủ 401/403 cho mọi vai trò. Quy trình bắt buộc: 1… 6. … Cuối cùng in đúng một dòng: GATE=ĐẠT hoặc GATE=CHƯA_ĐẠT. [rút gọn — nguyên văn trong scripts/auto-run.sh]

## Nội dung AI tạo ra
<!-- Liệt kê theo file/phần: AI viết gì. Có thể kèm git diff --stat của commit AI. -->
- **Lát 1 — CSDL + domain:** migration `20261119092421_create_auth_tables.sql` (bảng `role` có sẵn 4 vai trò, `app_user` với ràng buộc trạng thái/mật khẩu, token kích hoạt lưu SHA-256, `refresh_token` theo họ `family_id`); truy vấn sqlc `app_user.sql`, `refresh_token.sql`; override uuid trong `sqlc.yaml`; `domain/user.go` (vai trò, chính sách mật khẩu B8, khóa 15 phút sau 5 lần sai, chuẩn hóa email), `domain/errors.go`, test bảng `user_test.go`.
- **Lát 2 — application:** `application/authz` (ma trận quyền theo vai trò, CEO kế thừa quyền Admin + xem mọi dự án/Dashboard công ty — B2; `Can/Require/PermissionsOf`), `application/securetoken` (token ngẫu nhiên 32 byte + SHA-256), `application/auth` (port + use case Login/Refresh xoay vòng phát hiện dùng lại → thu hồi cả họ/Logout/Me/InspectActivation/Activate), `domain/page.go`, `domain/refresh_token.go`; truy vấn `ListUsers`/`CountUsers`; test với port giả lập (auth 91,6%, authz 100%).
- **Lát 3 — quản lý tài khoản + repository:** `application/account` (Admin/CEO tạo tài khoản, liệt kê có phân trang, gửi lại email kích hoạt; quyền `users.assign_ceo` chỉ CEO có; lỗi gửi mail khi tạo không làm hỏng việc tạo), chặn trang tối đa `MaxPage` để offset không tràn int32; `infrastructure/postgres` (`UserRepo`, `RefreshTokenRepo`, ánh xạ unique violation → `ErrEmailTaken`); integration test (tag `integration`, dùng `TEST_DATABASE_URL` hoặc testcontainers, mỗi test một schema tạm).
- **Lát 4 — adapter hạ tầng:** `infrastructure/security` (bcrypt, JWT HS256 kiểm tra độ dài secret ≥ 32 byte), `infrastructure/email` (SMTP gửi email kích hoạt, giờ hiển thị `Asia/Ho_Chi_Minh`) kèm test.
- **Lát 5 — HTTP API:** `transport/httpapi`: `POST /auth/login|refresh|logout|activation/verify|activation`, `GET /auth/me`, `GET|POST /users`, `POST /users/{id}/activation-email`; middleware `requireAuth` (Bearer) và `requirePermission` (gọi `authz.Require`); giới hạn tần suất token bucket theo IP (`RemoteAddr`) trả 429 + `Retry-After`; cookie refresh `wt_refresh` luôn `Secure; HttpOnly; SameSite=Strict; Path=/api/v1/auth`; bảng ánh xạ lỗi domain → HTTP duy nhất ở `writeError`; decode JSON chặn trường lạ, body > 1 MB, dữ liệu thừa. Test API `auth_api_test.go` (ma trận 401/403 đủ 4 vai trò × 3 endpoint `/users`, 7 trường hợp `/auth/me`, cookie, 423, 429).
- **Lát 6 — wiring + công cụ dev:** `cmd/api/config.go` (JWT_SECRET bắt buộc ≥ 32 byte, ACCESS_TOKEN_TTL, APP_BASE_URL, SMTP_*), `main.go` lắp repo/bcrypt/JWT/mailer vào use case; `cmd/seed` (4 tài khoản tên Việt giả, mật khẩu ngẫu nhiên 96 bit in ra màn hình, từ chối khi `APP_ENV=production`); `scripts/dev-local.sh`, `scripts/seed.sh`, target `make dev-local`, `make seed`; thêm dịch vụ Mailpit và biến auth vào `docker-compose.yml`.
- **Lát 7 — frontend nền:** `shared/api/http.ts` thêm `configureHttpAuth` (token chỉ trong bộ nhớ), tùy chọn `json`/`auth`, gắn Bearer, 401 → làm mới một lần rồi gửi lại, 204 → `undefined`, lỗi mạng → `ApiError` `NETWORK`; MSW (`src/test/server.ts`, `setup.ts` chặn request không có handler); chuỗi tiếng Việt cho đăng nhập/kích hoạt/menu trong `messages.ts`; test `http.test.ts` (7 ca).
- **Lát 8 — shared/ui cho CF-01:** `Button` (4 biến thể, `loading` → `aria-busy`), `Input` (nhãn + lỗi qua `aria-describedby`), `Badge`, `Avatar` (2 chữ cái, màu nhãn theo hash), `Skeleton`, `EmptyState`, `ErrorState` (mã lỗi, "dữ liệu có thể đã cũ", Thử lại/Báo lỗi), `Dialog` (Escape, trả focus), `Toast` (3 giây, góc dưới phải); `cn`, `initials`; test `ui.test.tsx` (10 ca).
- **Lát 9 — xác thực phía trình duyệt + app shell:** `features/auth` (kho phiên `createSession` dùng `useSyncExternalStore`, access token chỉ trong bộ nhớ, làm mới single-flight trước khi hết hạn 60 giây; `AuthProvider`, `useAuth`, `useCan`, `RequireAuth` chuyển `/login?next=`, `RequireAccess` + trạng thái không có quyền; `safeNext` chặn chuyển hướng ra ngoài; `LoginForm`, `ActivateView` với zod khớp chính sách mật khẩu backend); `app/layout` (Sidebar 236px menu theo vai trò, Topbar breadcrumb, đăng xuất); `app/routes.tsx`; trang Đăng nhập, Kích hoạt, Trang của tôi, giữ chỗ, 404. Test: `session.test.ts` (9), `schemas.test.ts` (10), `access.test.ts`, `app.test.tsx` (20 ca: guard, Forbidden, menu 4 vai trò, đăng nhập/next độc hại, đăng xuất, kích hoạt).
- **Lát 10 — sửa sau review (feature-gate vòng 1):** khóa đăng nhập B8 tính nguyên tử trong một câu `UPDATE … CASE` (`RegisterLoginFailure`), `RecordLoginSuccess` chỉ ghi khi tài khoản không bị khóa (trả `ErrAccountLocked` nếu 0 dòng), nhánh đang khóa vẫn so mật khẩu với hash giả để thời gian phản hồi không lộ trạng thái; `ActivateUser` kiểm hạn token ngay trong SQL; bọc lỗi `%w` đủ ở repository; bỏ `domain.NextLoginFailure`. Frontend: bỏ AuthCard lồng ở trang kích hoạt (một `h1`), lỗi mạng/5xx khi kiểm liên kết → `ErrorState` có "Thử lại", trang không có quyền có padding như 404, nút Đăng xuất vô hiệu khi đang gửi, bỏ câu "Chưa có tài khoản?" lặp, thêm favicon. Test mới: request song song cùng khóa tài khoản (unit + integration 5 goroutine), 3 ca `app.test.tsx`.
- **Lát 11 — sửa sau review vòng 2 (feature-gate vòng 3):** `RegisterLoginFailure` thêm điều kiện `locked_until IS NULL OR locked_until <= @now` — lần sai trong lúc đang khóa không cộng dồn và không gia hạn khóa (trả `ErrAccountLocked`); user bị xóa giữa chừng → service trả lỗi chung `ErrInvalidCredentials` thay vì lộ 404; repository kiểm `maxFailures` trong 1..5 thay cho `min()` im lặng; port đổi thành `(ctx, id, now, maxFailures, lockFor)`. Test mới: integration 10 goroutine (đúng 5 lần được tính, 5 lần bị từ chối, bộ đếm 0, hạn khóa không đổi), ca sai khi đang khóa, user không tồn tại, `maxFailures = 0`; 2 ca service. Thêm `docs/testing/traceability-matrix.md` (CF-01 → test).

## Phần tôi đã sửa / hoàn thiện
**Các lần tự sửa (tự ghi từ commit Human-Edit):**
<!-- human-edits:start -->
- 13/12/2026 `1f1d3a0` — **docs(ai-log): duyệt phần tự sửa 2026-11-19-05-feature-auth**
  File: (không đổi mã)
<!-- human-edits:end -->

(Câu chữ do Claude tổng hợp từ lịch sử git ngày 2026-12-13; tôi đã đọc và duyệt.)
Tôi đã đọc và dùng nguyên bản AI tạo, không chỉnh sửa riêng.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Test dùng chuỗi `"hash:matkhau123"` làm PasswordHash bị gosec G101 báo “hardcoded credentials” | AI viết literal trông giống mật khẩu trong test | `golangci-lint run` | Đổi sang hằng `testPassword` + hàm `fakeHash()` |
| Cookie refresh đặt `Secure: h.secureCookie` (tắt được qua cấu hình) bị gosec G124 báo | AI thêm cờ cấu hình "cho tiện dev" làm yếu quyết định B4 | `golangci-lint run` | Bỏ cờ, luôn `Secure: true` (trình duyệt coi `http://localhost` là ngữ cảnh an toàn); test dựng cookie bằng header thay cho `http.Cookie` |
| File `dto.go`, `auth_handler.go` chưa gofmt sau khi sửa bằng sed | Sửa máy móc không chạy formatter | `golangci-lint run` (gofmt) | `gofmt -w` |
| Gọi `server.listen({ onUnhandledRequest: 'error' })` theo API MSW v2 trong khi dự án dùng MSW 3.0.7 (đã đổi tên thành `onUnhandledFrame`) | AI mặc định API phiên bản cũ, chưa đối chiếu file `.d.ts` của bản cài | `tsc -b --noEmit` báo TS2353 | Đọc `node_modules/msw/lib/_chunks/shared-options.d.ts`, đổi sang `onUnhandledFrame: 'error'` |
| `useSyncExternalStore(session.subscribe, …)` với phương thức khai báo kiểu method bị `unbound-method` báo; đếm ký tự bằng `[...v]` bị `no-misused-spread` báo | AI viết object literal dạng method và spread chuỗi theo thói quen | `make lint` (eslint) | Đổi sang arrow function; dùng `Array.from(v).length` (đếm code point, khớp `utf8.RuneCountInString` của backend) |
| Dùng `t.Context()` trong `t.Cleanup` để `DROP SCHEMA` schema tạm của test tích hợp; lỗi bị nuốt (`_, _ =`) | AI không nhớ rằng `t.Context()` bị hủy trước khi Cleanup chạy | Chạy `go test -tags=integration` với `TEST_DATABASE_URL` trên PostgreSQL Homebrew: schema `it_*` còn sót trong CSDL dev | Dùng `context.WithTimeout(context.Background(), 10s)` và báo lỗi bằng `t.Errorf`; test ping cũng dùng chung `testDSN` để chạy được khi không có Docker |
| Đếm lần đăng nhập sai bằng đọc → tính trong Go → ghi lại (`NextLoginFailure` + `RecordLoginFailure`): 5 request sai song song có thể ghi đè nhau, không bao giờ khóa | AI viết logic thuần ở domain mà bỏ qua tranh chấp ghi đồng thời | Agent `go-reviewer` trong feature-gate | Một câu `UPDATE … SET failed = CASE …` nguyên tử; test integration 5 goroutine khẳng định tài khoản bị khóa |
| Trang kích hoạt bọc `AuthCard` hai lần → hai `h1`, khung lồng khung | `ActivatePage` và `ActivateView` cùng dựng khung | Agent `ui-reviewer` + ảnh chụp Playwright | `ActivatePage` chỉ trả `<ActivateView />`; test chỉ có một `h1` |
| Câu "Chưa có tài khoản?…" xuất hiện hai lần trên trang đăng nhập; trình duyệt báo 404 `favicon.ico` | Chuỗi đặt cả trong form và trang; quên tài sản tĩnh | Ảnh chụp + console Playwright | Giữ một chỗ; thêm `public/favicon.svg` |
| Lỗi mạng khi kiểm liên kết kích hoạt hiện "liên kết không hợp lệ" (sai nguyên nhân, không thử lại được) | Gộp mọi lỗi verify vào một nhánh | `ui-reviewer` | Phân biệt 4xx (liên kết hỏng) với mạng/5xx (`ErrorState` + Thử lại) |
| Hàm `tsPtr` không còn ai dùng sau khi bỏ `RecordLoginFailure` | Xóa nơi gọi nhưng quên hàm trợ giúp | `golangci-lint` (unused) | Xóa hàm |
| Bản sửa B8 vòng 1 vẫn để `RegisterLoginFailure` cập nhật cả khi tài khoản đang khóa: ≥ 10 request sai song song gia hạn khóa và để dư bộ đếm (lệch “5 lần sai liên tiếp”); user bị xóa giữa chừng lộ 404 `USER_NOT_FOUND` ở endpoint đăng nhập | AI chỉ nghĩ tới tranh chấp trong 5 request đầu, chưa xét request đến sau khi đã khóa và nhánh không tìm thấy hàng | Agent `go-reviewer` review lại commit sửa | Thêm điều kiện khóa vào `WHERE`, 0 dòng → `ErrAccountLocked`/`ErrUserNotFound`; service map `ErrUserNotFound` → lỗi chung; test 10 goroutine |
| 7 file frontend AI viết chưa chạy Prettier → job Frontend trên CI (PR #2) đỏ ở bước `prettier --check`, dù `make lint` ở máy local xanh | `make lint` chỉ chạy eslint + `tsc`, không có `format:check`; AI coi `make lint` xanh là đủ, không chạy lại đúng các bước của CI | CI GitHub Actions sau khi push | `prettier --write` 7 file; thêm `npm run format:check` vào `make lint` để lỗi hiện ra ở local |

## Kiểm chứng
<!-- Lệnh đã chạy và kết quả thật: make lint, make test, test nào, kiểm thử tay luồng nào. -->
- `golangci-lint run ./...` → 0 issues; `go test ./...` → tất cả gói ok (backend).
- Smoke test tay trên PostgreSQL + Mailpit Homebrew (B12), API chạy `:18080` với JWT secret sinh tạm: `make migrate-up`, `make seed` (4 tài khoản); đăng nhập admin 200 + cookie `Secure` path `/api/v1/auth`; `/auth/me` 200; `GET /users` trả `{items,page,pageSize,total}`; tạo tài khoản 201 và Mailpit nhận thư "Kích hoạt tài khoản WorkTrack"; refresh 200; member gọi `/users` → 403 `FORBIDDEN`; sai mật khẩu 5 lần → lần 5, 6 trả 423; logout 204; log API không chứa mật khẩu.
- Frontend: `make lint` (eslint + `tsc -b`) sạch; `make test` → vitest 71/71 ca xanh.
- Test tích hợp trên máy (B12): `TEST_DATABASE_URL=postgres://…@localhost:5432/worktrack go test -tags=integration ./...` → mọi gói ok (3 test postgres PASS), không còn schema tạm sót lại.
- Sau vòng sửa feature-gate: `make lint` sạch (golangci-lint 0 issues, eslint, `tsc -b`), `make test` xanh (Go mọi gói ok, vitest 75/75); integration trên PostgreSQL Homebrew PASS gồm `TestUserRepo_RegisterLoginFailure_Concurrent_CF01_B8`.
- Kiểm thử tay bằng Playwright ở 1366×768 (CSDL `worktrack_gate`): Admin tạo tài khoản qua API → Mailpit nhận thư → mở link → mật khẩu yếu báo lỗi dưới ô → kích hoạt → về đăng nhập kèm thông báo; mở lại link → "Liên kết kích hoạt không dùng được"; đăng nhập chỉ bằng bàn phím (Tab/Enter), sai mật khẩu báo lỗi; menu đúng theo 4 vai trò (CEO thấy Quản trị theo B2); Member vào `/admin/users` → trang không có quyền; đăng xuất → vào `/` bị chuyển `/login?next=%2F`. Console chỉ có 401/400 mong đợi (refresh khi chưa đăng nhập, link đã dùng). Ảnh: `docs/testing/evidence/feature-auth/01–10`.
- Vòng 3 (sau sửa review vòng 2): `make lint` xanh (golangci-lint 0 issues, eslint, `tsc -b`); `make test` xanh (mọi gói Go ok, vitest 75/75); `go test -tags integration ./internal/infrastructure/postgres/` với `TEST_DATABASE_URL` trên PostgreSQL Homebrew → ok; `make cover` 94,0%.
- Sau CI PR #2: `prettier --check` xanh, `make lint` (đã có `format:check`) xanh, vitest 75/75.
