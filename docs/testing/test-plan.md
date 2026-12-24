# Kế hoạch kiểm thử — WorkTrack

> File này hiện chỉ có mục kiểm thử tải (mục 3.4.2 của quyển báo cáo). Chuẩn thiết kế test case: `test-design-standard.md`.
> Kết quả đo: `evidence/load/ket-qua-do-tai.md`.

## Kiểm thử tải: 200 người dùng đồng thời

### Mục tiêu và tiêu chí đạt

| Mã | Yêu cầu | Tiêu chí đạt |
|---|---|---|
| NFR-01 | API ghi giờ và chuyển trạng thái thẻ Kanban phản hồi nhanh, đo trên môi trường triển khai | p95 ≤ 500 ms cho từng thao tác |
| NFR-02 | 200 người dùng đồng thời | Tỷ lệ lỗi < 1% |
| NFR-05 | Cập nhật tức thời trên bảng Kanban | p95 ≤ 2 giây, đo khi đang có 200 người dùng |
| YCPCN-01, YCPCN-02 | Thêm, sửa, xóa, chuyển trạng thái Kanban và Dashboard | p95 ≤ 500 ms cho từng thao tác |

Tiêu chí phụ: WebSocket mở thành công > 99%. Hai lệnh tải bảng và lệnh đọc số thông báo không có ngưỡng riêng nhưng vẫn báo cáo.

Lỗi = phản hồi có mã ≥ 400 hoặc không có phản hồi. Các mã 409, 422, 429 và 5xx được đếm riêng.

### Môi trường

- **Máy chủ:** một VPS tạm cùng số vCPU và RAM với VPS đang phục vụ (2 vCPU, 4 GB RAM, Ubuntu 24.04), dựng bằng `deploy/docker-compose.prod.yml` từ đúng commit đang chạy thật. Không gửi tải vào máy thật.
- **Khác biệt duy nhất về cấu hình:** `ACCESS_TOKEN_TTL=60m` (mặc định 15 phút), vì một lần đo dài hơn 12 phút. Không thêm index, không nới giới hạn tần suất.
- **Máy phát tải:** một máy Mac, đi qua Internet, HTTPS và Caddy như người dùng thật.

### Công cụ

| Công cụ | Dùng để |
|---|---|
| k6 2.x, `scripts/load/k6-200.js` | Phát tải HTTP và giữ WebSocket |
| `scripts/load/seed-load.sql` | Tạo dữ liệu đo |
| `scripts/load/login.py` | Lấy 200 token trong mạng Docker của máy tạm, mỗi tài khoản một địa chỉ IP riêng |
| `scripts/load/run.sh`, `analyze.py` | Chạy trọn một lần đo; gộp số đo k6, log API và `docker stats` |
| `scripts/kpi/kanban-sync-latency.mjs` | Đo độ trễ đồng bộ (NFR-05) trong lúc đang có tải |

### Dữ liệu

Dữ liệu của `cmd/seed` và `scripts/seed-demo.sql`, cộng thêm phần đo tải:

- 200 tài khoản: 3 CEO, 12 Manager, 185 Member.
- 12 dự án đang chạy: 1 dự án có 60 Member và 180 việc, 11 dự án có 11–12 Member và 30 việc.
- Mỗi Manager và Member có một việc riêng ở cột "Cần làm", nên các người dùng ảo không giành nhau một thẻ.

### Kịch bản

Hai kịch bản chạy song song trên cùng 200 tài khoản. Mỗi người dùng ảo (VU) là một tài khoản.

- **`http`**: tăng dần tới 200 VU trong 2 phút, giữ 10 phút, nghỉ ngẫu nhiên 3–8 giây giữa hai thao tác.
- **`ws`**: mỗi người giữ một kết nối WebSocket tới bảng dự án của mình.

| Vai trò | Tỷ lệ thao tác |
|---|---|
| Member | 35% mở bảng · 25% chuyển thẻ giữa "Tồn đọng" và "Cần làm" · 15% ghi 1 phút làm việc · 15% tạo rồi xóa việc con · 10% đọc số thông báo chưa đọc |
| Manager | 35% mở bảng · 20% tạo việc · 15% sửa việc · 15% chuyển thẻ · 15% báo cáo dự án |
| CEO | Xen kẽ báo cáo công ty và báo cáo dự án |

### Các lần chạy

1. Thử 5 VU trong khoảng 1 phút để kiểm kịch bản.
2. Mức so sánh: 50 VU, giữ 5 phút, 1 lần.
3. Mức chính: 200 VU, giữ 10 phút, 3 lần, khởi động lại `api` trước mỗi lần. Báo cáo cả 3 lần; bảng chi tiết dùng lần có p95 tổng ở giữa.
4. Lần 200 VU thứ hai chạy kèm phép đo NFR-05, 40 lượt.

Chỉ số liệu ở giai đoạn giữ được dùng để kết luận.

### Cách chạy lại

```bash
export LOAD_PASSWORD=…            # mật khẩu các tài khoản đo tải, không ghi vào repo
export WORK=/duong/dan/ngoai/repo # nơi chứa kết quả thô và token tạm
scripts/load/run.sh 200vu-lan1 200 120 600
```

Địa chỉ máy tạm được ghi cố định trong `run.sh` và `k6-200.js`. Script dừng nếu đích là địa chỉ khác, kể cả máy thật.
