# Triển khai WorkTrack lên VPS (một ngày)

Kiến trúc: một VPS Ubuntu chạy `docker compose` gồm **Caddy** (HTTPS tự động, cổng 80/443) → **web** (React build, nginx) và **api** (Go) → **postgres**. Chỉ Caddy mở cổng ra ngoài. Frontend và API cùng một tên miền nên không cần CORS và cookie refresh hoạt động bình thường.

```text
Trình duyệt ──HTTPS──▶ Caddy ──/api/*, /healthz──▶ api:8080 ──▶ postgres
                         └────── còn lại ─────────▶ web:80
GitHub: push main → CI (build, lint, test, gitleaks, docker) xanh → Deploy (SSH → deploy/deploy.sh up)
```

## Bước 0 — Chuẩn bị (15 phút)

1. **VPS**: Ubuntu 24.04, tối thiểu 2 GB RAM (build Go + Node cần bộ nhớ). DigitalOcean qua GitHub Student Pack ($200 tín dụng) hoặc VPS trong nước.
2. **Tên miền**: chưa có thì dùng miễn phí `<IP-dùng-dấu-gạch>.sslip.io` (vd. IP `203.0.113.9` → `203-0-113-9.sslip.io`), không cần cấu hình DNS.
3. **Gmail App Password**: Google Account → Bảo mật → bật Xác minh 2 bước → `myaccount.google.com/apppasswords` → tạo mật khẩu ứng dụng (16 ký tự).
4. **Gemini API key** (bắt buộc): Google AI Studio → Get API key. `GEMINI_MODEL` để trống (dùng `gemini-3.8-flash`) hoặc chọn `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`.

## Bước 1 — Cài VPS (15 phút)

Từ máy bạn (repo private nên chép script lên bằng scp):

```bash
cd ~/projects/worktrack
scp deploy/setup-vps.sh root@<IP>:
ssh root@<IP> bash setup-vps.sh
```

Script in ra 2 khóa:
- **Deploy key** → GitHub repo → Settings → Deploy keys → Add key (không tick "Allow write access").
- **VPS_SSH_KEY** → GitHub repo → Settings → Secrets and variables → Actions → New secret. Thêm luôn `VPS_HOST` (IP) và `VPS_USER` = `deploy`.

## Bước 2 — Lần deploy đầu tiên (20–30 phút, chủ yếu chờ build)

```bash
ssh root@<IP>
su - deploy
git clone git@github.com:BaoCool-dev/WorkTrack.git /opt/worktrack
cd /opt/worktrack
git checkout main            # hoặc release/v1 nếu chưa gộp main
cp deploy/env.production.example deploy/.env
nano deploy/.env             # điền DOMAIN, mật khẩu, JWT_SECRET (openssl rand -hex 32), Gmail, Gemini
./deploy/deploy.sh up
```

Thấy `✓ https://<DOMAIN>/healthz phản hồi` là xong.

## Bước 3 — Tạo tài khoản đầu tiên

Admin không tạo được CEO (chỉ CEO gán vai trò CEO), nên tạo cả hai từ server:

```bash
./deploy/deploy.sh admin ban@gmail.com "Lê Hồ Chí Bảo" admin
./deploy/deploy.sh admin ceo-demo@gmail.com "Tên CEO" ceo
```

Mở link in ra → đặt mật khẩu. Sau đó Admin tạo phòng ban, kỹ năng, nhân sự trên giao diện — người dùng nhận **email kích hoạt qua Gmail**. Thử gửi một thư cho chính bạn trước khi mời người dùng SUS.

> Không chạy `make seed` trên server (seed tự từ chối khi `APP_ENV=production`). Dữ liệu KPI phải do người dùng thật tạo ra.

## Bước 4 — Bật tự deploy

Từ giờ mỗi lần `main` đổi (gộp PR bằng `./scripts/fix.sh len-main`): CI chạy → xanh → workflow **Deploy** tự SSH vào VPS, sao lưu CSDL, build, migrate, khởi động lại, kiểm `/healthz`. Xem ở tab **Actions**. Chạy tay: Actions → Deploy → Run workflow (chọn nhánh `main`).

**Deploy chỉ chạy từ main:** job Deploy bỏ qua mọi lần chạy tay từ nhánh khác và mọi lần CI không phải `push` lên `main` (điều kiện `if:` trong `.github/workflows/deploy.yml`); lệnh SSH của workflow cũng luôn `checkout origin/main` trước khi `deploy.sh up`. Riêng `deploy.sh up` chạy tay trên VPS thì deploy đúng commit đang checkout — chỉ chạy khi đang ở `main`.

## Đổi tên miền

1. Trỏ DNS trước: bản ghi A của tên miền mới về IP của VPS, chờ `dig +short <tên miền mới>` trả đúng IP (Caddy cần vậy mới xin được chứng chỉ).
2. Sửa `deploy/.env` trên VPS: `DOMAIN=<tên miền mới>`, `OLD_DOMAIN=<địa chỉ cũ>`. Địa chỉ cũ được chuyển (302) sang tên miền mới, giữ nguyên đường dẫn và `?token=` nên link kích hoạt đã gửi vẫn dùng được.
3. Deploy (`./deploy/deploy.sh up` hoặc workflow Deploy).

**Rollback về ảnh build trước khi đổi tên:** đổi `deploy/.env` về địa chỉ cũ (`DOMAIN=<địa chỉ cũ>`, `OLD_DOMAIN=` để trống) **trước**, rồi mới chạy `rollback <tag>`, vì địa chỉ API nằm sẵn trong bản build frontend.

## Vận hành

| Việc | Lệnh (trên VPS, trong `/opt/worktrack`) |
|---|---|
| Xem log | `./deploy/deploy.sh logs api` (hoặc `web`, `caddy`) |
| Lịch sử deploy | `./deploy/deploy.sh history` |
| Quay về bản trước (M37) | `./deploy/deploy.sh rollback <tag>` |
| Sao lưu CSDL | `./deploy/deploy.sh backup` (tự chạy trước mỗi lần deploy tự động) |
| Vào CSDL | `./deploy/deploy.sh psql` → `\i docs/review/sql/kiem-tra-toan-ven.sql` |
| Giám sát (M38) | Đăng ký UptimeRobot miễn phí, theo dõi `https://<DOMAIN>/healthz` mỗi 5 phút, gửi email khi ngừng |

**Chạy thử rollback một lần** (M37 yêu cầu): sau lần deploy thứ hai, `./deploy/deploy.sh rollback <tag lần trước>`, kiểm web, rồi `./deploy/deploy.sh up` để về bản mới. Chụp màn hình làm minh chứng.

## Sự cố thường gặp

| Triệu chứng | Nguyên nhân / cách xử lý |
|---|---|
| Caddy báo lỗi chứng chỉ | Tên miền chưa trỏ đúng IP, hoặc cổng 80/443 bị chặn ở tường lửa nhà cung cấp |
| `deploy.sh up` báo thiếu `GEMINI_API_KEY` hoặc `GEMINI_MODEL` không hợp lệ | Sửa `deploy/.env` theo thông báo rồi chạy lại `up`. Script dừng trước khi build nên bản đang chạy không bị ảnh hưởng |
| Workflow Deploy dừng ở bước sao lưu (`✗ Sao lưu thất bại`) | Chưa build, chưa migrate. Kiểm `df -h` (đầy đĩa) và `logs postgres`, chạy lại `./deploy/deploy.sh backup` tới khi thấy `✓` rồi chạy lại workflow |
| Build bị "killed" | VPS < 2 GB RAM → thêm swap: `fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile` |
| Không gửi được thư (`EMAIL_DELIVERY_FAILED`) | Sai App Password, hoặc `SMTP_FROM` khác địa chỉ Gmail; một số VPS chặn cổng 587 → hỏi nhà cung cấp |
| Bảng Kanban không cập nhật tức thời | Xem `logs caddy`; WebSocket đi qua `/api/v1/projects/{id}/ws` |
| Nhiều người cùng bị "thao tác quá nhanh" | Kiểm `TRUST_PROXY_HEADERS: 'true'` trong compose (giới hạn tần suất theo IP thật sau proxy) |
