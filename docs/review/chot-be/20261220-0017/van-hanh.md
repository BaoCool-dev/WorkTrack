# Miền van-hanh — lượt 20261220-0017 (commit d2fa508)

Em chỉ đọc code trong repo, không kết nối VPS, không chạy `deploy.sh` thật. Giá trị trong `deploy/.env` và trạng thái container trên VPS là điều em chưa biết.

Tổng phát hiện mới: Nghiêm trọng 0, Cao 0, Trung bình 1, Chưa chắc 0.

| Mã | Mức | Tóm tắt | file:dòng | Kịch bản tái hiện | Hậu quả | Đề xuất |
|---|---|---|---|---|---|---|
| VANHANH-9 | Trung bình | Do bản sửa VANHANH-3: `backup` cần container postgres đang chạy, nên workflow dừng trước `up`, trong khi `up` mới là lệnh bật postgres | `.github/workflows/deploy.yml:46-47`; `deploy/deploy.sh:85-86` (`exec` vào postgres), `:47` (`up -d postgres`) | Cách 1: VPS mới đã có `deploy/.env` nhưng chưa chạy `up` bằng tay, để workflow deploy lần đầu. Cách 2: postgres đang dừng (`docker compose stop`/`down`), rồi gộp main hoặc bấm Run workflow | Workflow đỏ ở bước sao lưu, chạy lại vẫn đỏ. Không mất dữ liệu, không đụng bản đang chạy. Làm đúng `docs/deploy.md` Bước 2 (chạy `up` tay trước) thì cách 1 không xảy ra. Bảng sự cố trong `docs/deploy.md` chưa nêu nguyên nhân này | Gỡ ngay: SSH vào, chạy `./deploy/deploy.sh up` một lần (nếu đã có dữ liệu thì bật postgres và `backup` trước). Sửa sau 31/12: cho `backup` chạy `$C up -d --wait postgres` trước khi `pg_dump` |

## Đã kiểm và thấy ổn

Cú pháp (container tạm, `--pull=never --network none`, gắn chỉ đọc):
- `caddy validate` với image có sẵn trên máy (v2.11.9): `Valid configuration`.
- `nginx -t` với `nginx:1.29-alpine` (1.29.8, đúng tag trong `frontend/Dockerfile:11`): hợp lệ.
- `bash -n` cho `deploy.sh` và `setup-vps.sh`: hợp lệ.

`deploy.sh`:
- `check_gemini` đúng dưới `set -euo pipefail`: biến chưa đặt đã có `${…:-}`, hàm trả 1 thì script dừng trước mọi lệnh docker (`deploy/deploy.sh:25-31, 43`). Danh sách mô hình có test giữ khớp với domain (`backend/cmd/api/deploy_script_test.go`, `TestDeployScript_ModelListMatchesDomain`).
- rollback, backup, logs, psql, admin không gọi `check_gemini`, nên vẫn dùng được khi cấu hình AI hỏng (`:56-91`).
- Sao lưu ghi file `.tmp` rồi mới đổi tên; `pg_dump` lỗi thì thoát mã 1, trap xóa file tạm, và bước dọn bản cũ không chạy (`:84-88`). Dọn bản cũ giữ 14 file `.dump`, không đếm `.tmp`.
- Lần deploy đầu theo tài liệu: chạy `up` tay, không qua `backup` (`docs/deploy.md` Bước 2).

`deploy.yml`:
- Có `set -e`, nên sao lưu hỏng thì không migrate (`.github/workflows/deploy.yml:42-47`).
- Checkout trước rồi backup là đúng: backup dùng script mới, chưa đổi container hay CSDL. Backup hỏng thì chỉ mã nguồn trên đĩa là bản mới, container vẫn bản cũ.

Log không lộ token:
- Caddyfile: khối `log` nằm trong khối toàn cục nên áp cho logger mặc định; bỏ phần sau `?` của URI và header Referer (`deploy/Caddyfile:1-13`). Phần này cũng che `?access_token=` của WebSocket. `up` khởi động lại caddy để nhận file mới (`deploy/deploy.sh:52`).
- `nginx.conf` được chép thành `conf.d/default.conf`, tức nằm trong khối `http`, nên `map` và `log_format` đặt đúng chỗ (`frontend/Dockerfile:12`, `frontend/nginx.conf:3-6`). `nginx -t` không báo trùng tên. `access_log` trong `server` thay cho dòng mặc định ở mức `http` (`:10`).

Migration `20261219170000_sync_subtask_assignee.sql`:
- Chỉ ghi dòng lệch, chạy lại an toàn (`:8-12`).
- Không vi phạm `fk_task_assignee_member`: cha và con luôn cùng dự án do `fk_task_parent (project_id, parent_task_id)` (`20261120095746_create_task_tables.sql:49`), nên người nhận của cha cũng là thành viên dự án của con.
- Không kích hoạt trigger một cấp, vì trigger chỉ chạy khi đổi `parent_task_id` (`20261127014848_add_subtask_comment_notification.sql:25-26`).
- Không hoàn tác được, đã ghi rõ trong file; workflow có sao lưu ngay trước đó.
- 4 migration chưa lên main đều có số lớn hơn bản mới nhất của main (`20261212050957`), nên goose không báo thiếu thứ tự. Em so với `origin/main` đang có trên máy (`a5dcdbc`), không fetch lại.

Khởi động/tắt: phần này không đổi trong lượt này, em đọc lại `backend/cmd/api/main.go:45-125` và `config.go:50-118`, không thấy lỗi mới.

## Chưa kiểm được

- Chưa chạy Caddy/nginx thật để xem một dòng log lỗi có sạch token không; em mới kiểm cú pháp và đọc cấu hình.
- Bản Caddy trên VPS có thể khác v2.11.9 vì compose dùng tag `caddy:2-alpine`.
- Chưa chạy migration mới trên dữ liệu giống production; chưa build ảnh `migrate`.
- Chưa thử `pg_restore` từ bản sao lưu nào.
- `docker-compose.yml` (dev) và các script trong `scripts/`: em không đọc lại, vì không đổi và không chạy trên production.
