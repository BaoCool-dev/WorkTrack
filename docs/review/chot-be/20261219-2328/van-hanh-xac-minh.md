# Xác minh — van-hanh

Đường dẫn test tính từ `.ai-log/chot-be/20261219-2328/wt/backend/`. Các mục mức Trung bình trong file gốc không thuộc phạm vi vòng 2, em chưa xác minh.

| Mã | Kết luận | Lý do | Test (đường dẫn, ĐỎ/XANH) | Mức sau kiểm |
|---|---|---|---|---|
| VANHANH-1 | XÁC NHẬN (có điều kiện) | `loadConfig` từ chối cấu hình thiếu key hoặc model lạ, còn `deploy.sh` vẫn chạy tới bước thay container api. Test chạy `deploy.sh` với docker/curl/git giả. Trên máy thật `health` sẽ báo hỏng sau khoảng 2 phút, nhưng api cũ đã bị thay. Có xảy ra hay không tùy `deploy/.env` trên VPS, em chưa xem được | `cmd/api/zz_chot_VANHANH1_test.go` (2 ca) — **ĐỎ** | Cao |
| VANHANH-2 | CHƯA KẾT LUẬN | Trong repo đúng là không có lịch sao lưu định kỳ và bản sao nằm ngay trên VPS (`deploy/deploy.sh:68-73`). Nhưng VPS có thể đã có cron hoặc snapshot của nhà cung cấp, em không kiểm được từ repo | Không có test (thiếu quy trình, không phải lỗi code) | Cao nếu VPS chưa có sao lưu |
