# Xác minh miền quyen (lượt 20261220-0017)

Vòng 1 không có dòng Nghiêm trọng, Cao hay Chưa chắc, nên không có dòng nào phải xác minh. QUYEN-5, QUYEN-6 là Trung bình, mới đọc code, chưa có test.

## Kiểm thêm: log có chứa token không → KHÔNG

Chạy container tạm, không mạng, gắn `deploy/Caddyfile` và `frontend/nginx.conf` thật, gửi request có token giả ở cả URL lẫn Referer:
- `caddy:2-alpine`, 2 request lỗi 502 (`/activate`, `/api/v1/auth/activation`): log chỉ còn đường dẫn, 0 lần xuất hiện token.
- `nginx:1.29-alpine`, 3 request (200, 404 trong `/assets/`, đường dẫn lạ): 0 lần xuất hiện token.
