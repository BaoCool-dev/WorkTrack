# 14 — Kiểm tra bảo mật: SQLi, XSS, CSRF, DDoS, Phishing

Ngày rà: 07/12/2026. Cách rà: đọc code backend/frontend và cấu hình triển khai (Caddy, nginx), rồi **tự chạy các lệnh kiểm chứng ở cuối trang trên bản deploy thật**. Phần "Kết quả chạy thật" do người kiểm tra điền.

## Tóm tắt

| Loại tấn công | Mức an toàn | Căn cứ trong code | Còn hở |
|---|---|---|---|
| SQL Injection | Tốt | Mọi truy vấn sinh bằng **sqlc** từ `backend/db/queries/*.sql`, tham số truyền riêng (`$1`, `@ten`), không ghép chuỗi SQL. Không có `fmt.Sprintf` tạo SQL, không gọi `Exec/Query` với chuỗi tự ghép. | Không thấy |
| XSS | Tốt | React tự escape mọi chuỗi khi hiển thị; không dùng `dangerouslySetInnerHTML`, `innerHTML`, `eval`. Email gửi dạng `text/plain`, không chèn HTML. **Mới thêm** Content-Security-Policy ở Caddy: chỉ chạy script của chính tên miền. | `style-src 'unsafe-inline'` (cần cho thư viện kéo thả) — rủi ro thấp |
| CSRF | Tốt | Access token gửi qua header `Authorization: Bearer`, chỉ nằm trong bộ nhớ (không `localStorage`) → trang lạ không tự gửi kèm được. Cookie refresh: `HttpOnly`, `Secure`, `SameSite=Strict`, giới hạn đường dẫn. WebSocket kiểm tra `Origin`. Không bật CORS (cùng tên miền). | Không thấy |
| DDoS / lạm dụng | Trung bình | Giới hạn tần suất theo IP cho đăng nhập/kích hoạt (10 lần, hồi 1 lần/6 giây), refresh, và theo người cho AI (~5 lượt/phút). Body JSON tối đa 1 MB. Server có timeout đọc/ghi. Azure có lớp chống DDoS hạ tầng miễn phí. | Các API khác (sau đăng nhập) chưa giới hạn tần suất; 1 máy ảo nhỏ, không CDN/WAF; bộ giới hạn nằm trong bộ nhớ của 1 tiến trình |
| Phishing | Trung bình | HTTPS bắt buộc (HSTS). Thư kích hoạt không bao giờ hỏi mật khẩu, link dùng 1 lần, hạn 72 giờ, token 32 byte ngẫu nhiên chỉ lưu bản băm SHA-256. Thông báo sai đăng nhập không lộ email nào tồn tại. **Mới thêm** chống clickjacking (`frame-ancestors 'none'`, `X-Frame-Options: DENY`). | Gửi từ Gmail cá nhân + tên miền sslip.io → chưa có SPF/DKIM/DMARC theo tên miền riêng, thư dễ vào Spam và người dùng khó phân biệt thư thật/giả |

## Chi tiết từng loại

### SQL Injection
- Truy vấn: `backend/db/queries/*.sql` → sqlc sinh code Go có tham số (`backend/internal/infrastructure/postgres/sqlcgen`).
- Tìm kiếm (`search`) dùng `ILIKE` với tham số, không ghép chuỗi.
- Lệnh rà đã chạy: tìm `Sprintf(...SELECT|INSERT|UPDATE|DELETE|WHERE)` và `Exec/Query/QueryRow(ctx, "...")` ngoài sqlcgen → **0 kết quả**.

### XSS
- Frontend: React escape mặc định. Lệnh rà `dangerouslySetInnerHTML|innerHTML|eval(|new Function` trong `frontend/src` → chỉ 1 chỗ trong file test.
- Email: `infrastructure/email/smtp.go` đặt `Content-Type: text/plain` → tên người dùng có chứa `<script>` cũng chỉ là chữ.
- CSP (Caddyfile): `script-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `connect-src 'self' wss://<tên miền>`.

### CSRF
- `auth_handler.go`: cookie refresh `HttpOnly + Secure + SameSite=Strict`.
- `features/auth/model/session.ts`: access token chỉ trong closure.
- Mọi API thay đổi dữ liệu yêu cầu header `Authorization` → form giả trên trang khác không gửi được.

### DDoS
- `router.go` + `ratelimit.go`: `loginRL` cho `/auth/login`, `/auth/activation*`; `refreshRL` cho `/auth/refresh`; `aiRL` cho AI.
- `decode.go`: `http.MaxBytesReader` 1 MB. `cmd/api/main.go`: `ReadHeaderTimeout 5s`, `ReadTimeout 15s`, `WriteTimeout 35s`.
- Hướng cải thiện (ghi vào mục Hạn chế/Hướng phát triển): đặt Cloudflare (miễn phí) trước VPS khi có tên miền riêng; giới hạn tần suất chung cho mọi API; chuyển bộ giới hạn sang Redis khi chạy nhiều instance.

### Phishing
- Mã kích hoạt: 32 byte ngẫu nhiên, chỉ lưu `sha256` trong CSDL, dùng một lần.
- Hướng cải thiện: tên miền riêng + dịch vụ gửi mail có SPF/DKIM/DMARC; câu dặn trong thư "WorkTrack không bao giờ hỏi mật khẩu qua email".

## Lệnh kiểm chứng trên bản deploy (chạy trên Mac)

```bash
W=https://172-197-178-142.sslip.io

# 1. Header bảo mật (sau khi deploy bản có CSP)
curl -sI $W/login | grep -i -E "content-security|x-frame|strict-transport|x-content-type"

# 2. SQLi ở form đăng nhập — mong đợi 401 hoặc 422, KHÔNG được 200 hay 500
curl -s -o /dev/null -w "%{http_code}\n" -X POST $W/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d "{\"email\":\"a@b.com' OR '1'='1\",\"password\":\"' OR '1'='1\"}"

# 3. Body quá lớn — mong đợi 413 hoặc 400, không làm sập server
head -c 2000000 /dev/zero | tr '\0' 'a' | sed 's/^/{"email":"/; s/$/","password":"x"}/' | \
  curl -s -o /dev/null -w "%{http_code}\n" -X POST $W/api/v1/auth/login -H 'Content-Type: application/json' --data-binary @-

# 4. Giới hạn tần suất (chạy CUỐI CÙNG) — mong đợi vài mã 401 rồi chuyển sang 429
#    (IP của bạn bị chặn đăng nhập khoảng 1 phút sau lệnh này)
for i in $(seq 1 15); do curl -s -o /dev/null -w "%{http_code} " -X POST $W/api/v1/auth/login \
  -H 'Content-Type: application/json' -d '{"email":"khong-co@example.com","password":"sai12345"}'; done; echo
```

5. **XSS bằng tay**: đăng nhập Manager, tạo công việc tên `<img src=x onerror=alert(1)>` và bình luận `<script>alert(1)</script>`. Mong đợi: hiện nguyên văn là chữ, không bật hộp thoại.
6. **CSRF bằng tay**: DevTools → Application → Cookies → cookie refresh có `HttpOnly`, `Secure`, `SameSite=Strict`.

## Kết quả chạy thật

| # | Kết quả | Ngày chạy |
|---|---|---|
| 1 | Có `Strict-Transport-Security: max-age=31536000`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`. **Không có** `Content-Security-Policy` và `X-Frame-Options`. `last-modified` là 29/11, tức bản có CSP (`deploy/Caddyfile:18-20`) **chưa được deploy**. Nguồn: `.ai-log/audit/20261207-0132/security-live.txt` mục 1 | 2026-12-07 |
| 2 | **400** `VALIDATION_FAILED` (cả biến thể dùng comment `--`); không gặp 200 hay 500. Đạt. Nguồn: `security-live.txt` mục 2, 2b | 2026-12-07 |
| 3 | **400**; ngay sau đó `/healthz` vẫn trả **200**, nên server không sập. Đạt. Nguồn: `security-live.txt` mục 3 | 2026-12-07 |
| 4 | `401×7 → 429×7 → 401`. Chỉ có 7 lần 401 vì lệnh 2, 2b, 3 đã dùng 3 trong 10 lượt; lần 401 cuối là do sau khoảng 6 giây hồi được 1 lượt. Đạt. Nguồn: `security-live.txt` mục 6 | 2026-12-07 |
| 5 | **CHƯA XÁC MINH**: chưa thử bằng tay. Code không dùng `dangerouslySetInnerHTML`, nhưng vẫn cần chạy bước 5 trên trình duyệt | 2026-12-07 |
| 6 | **CHƯA XÁC MINH** trên trình duyệt. Code đặt `HttpOnly`, `Secure`, `SameSite=Strict` (`backend/internal/transport/httpapi/auth_handler.go:147-154`); cần mở DevTools để xác nhận | 2026-12-07 |
