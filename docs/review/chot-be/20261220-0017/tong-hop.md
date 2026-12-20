# Tổng hợp rà backend trước khi chốt — lượt 20261220-0017

Commit được rà: `d2fa508` (`release/v1`). Em không sửa code, không commit. Lượt chạy bị ngắt giữa Vòng 1 vì hết hạn mức sử dụng (khoảng 00:20 đến 03:50), sau đó cả 6 miền chạy tiếp từ chỗ dừng và đã xong.

## 1. Kết luận

**Theo phạm vi đã rà, backend đủ an toàn để chốt**: không tìm thấy lỗi mới mức Nghiêm trọng hay Cao. Các bản sửa KANBAN-2, DUAN-1, VANHANH-1+3 và QUYEN-1 không sinh ra lỗi nặng, chỉ kéo theo 2 lỗi Trung bình (TBAI-2, VANHANH-9) và làm 1 lỗi cũ dễ gặp hơn (GIO-4). Unit test, `-race` và test tích hợp đều đạt; test chạy song song em viết thêm quanh DUAN-1 cũng đạt. `govulncheck` vẫn báo 7 lỗ hổng cũ, nên nâng Go trước khi lên main. Phần lớn kết luận đến từ đọc code; trạng thái VPS thì em không kiểm được (mục 5).

## 2. Phải sửa trước khi chốt

Không có. Vòng 1 không có dòng Nghiêm trọng, Cao hay Chưa chắc, nên Vòng 2 không có dòng bắt buộc phải xác minh.

## 3. Để sau 31/12

7 lỗi Trung bình mới, **chưa có test chứng minh** (mới đọc code). 16 mục Trung bình của lượt trước vẫn giữ nguyên, trừ VANHANH-3 đã sửa.

| Mã | Tóm tắt | Cách gỡ khi gặp |
|---|---|---|
| TBAI-2 | Member từng tạo việc con rồi bị gỡ khỏi dự án vẫn nhận thông báo có tối đa 200 ký tự bình luận mới trên việc con đó. Do bản sửa DUAN-1 nay cho gỡ người này | Giao diện chưa có chỗ bình luận việc con, chỉ xảy ra khi gọi API trực tiếp. Sửa chung với TBAI-1; phải sửa trước nếu sau này mở bình luận việc con |
| VANHANH-9 | Do bản sửa VANHANH-3: postgres đang dừng thì workflow deploy dừng ở bước sao lưu, chạy lại vẫn đỏ | SSH vào, bật postgres, chạy `deploy.sh backup` rồi `deploy.sh up`. Không mất dữ liệu |
| GIO-4 | Người đã rời dự án không xóa được dòng giờ ghi nhầm của mình ở đó | Thêm lại vào dự án, để họ xóa, rồi gỡ lại |
| QUYEN-5 | Chạy lại `deploy.sh admin` cho email chưa kích hoạt thì không đổi vai trò và họ tên nhưng vẫn in link | Gõ đúng `ceo` ngay lần đầu; nếu sai thì dùng email khác |
| QUYEN-6 | Hai CEO khóa hoặc hạ vai trò lẫn nhau cùng lúc thì còn 0 CEO | Tạo CEO mới bằng `deploy.sh admin <email mới> "<Tên>" ceo` |
| DUAN-5 | Chuyển người phụ trách (hoặc gửi link đặt lại mật khẩu) đúng lúc tài khoản đó bị sửa/khóa thì một bên có thể nhận lỗi 500 | Bấm lại, dữ liệu đã hoàn tác đủ |
| DUAN-6 | Đổi phòng ban, chức danh, kỹ năng, số giờ/Story Point không ghi nhật ký, trong khi decisions.md:56 chốt ghi mọi thao tác chính | Chưa có; xem mục 4 |

## 4. Cần anh quyết

Không mục nào chặn việc chốt.

1. **GIO-4:** người đã rời dự án có được xóa giờ của chính mình không? decisions.md:235 chưa nói tới trường hợp này. Em đề xuất giữ nguyên tới sau 31/12 và ghi vào hạn chế.
2. **DUAN-6:** bổ sung nhật ký cho các danh mục, hay ghi vào hạn chế? Em đề xuất ghi vào hạn chế trước, vì sửa thì đụng nhiều service sát ngày chốt. Hội đồng có thể hỏi vì tài liệu đang ghi "mọi thao tác chính".
3. **Nâng Go 1.27.5, `x/net` v0.64.0, `otel/trace` v1.47.0:** em đề xuất làm ở nhánh riêng trước `fix.sh len-main`, rồi chạy lại toàn bộ test.

## 5. Chưa kết luận — cần thử tay

- **VPS:** `deploy/.env` có `GEMINI_API_KEY` và `GEMINI_MODEL` hợp lệ; postgres đang chạy trước khi deploy (VANHANH-9); đã bật sao lưu/snapshot hằng ngày.
- **Khôi phục:** thử `pg_restore` một bản sao lưu vào CSDL mới.
- **Migration `20261219170000` trên dữ liệu thật:** đã có test tích hợp, chưa chạy trên bản sao dữ liệu production.
- **Email đặt lại mật khẩu:** gửi một thư thật qua Gmail, mở link, đặt mật khẩu mới, kiểm tra phiên cũ bị đăng xuất trong 15 phút.
- **Giao lại việc cha:** mở hai trình duyệt. Người khác đang mở sẵn hộp chi tiết có thể thấy tên cũ ở việc con tới khi mở lại sau khoảng 30 giây (hệ quả của quyết định không phát realtime cho việc con).

Vòng 1 chưa đọc hết: phần trong của hub WebSocket, handler phòng ban/nhãn/cài đặt, `setting/ai.go`, và ma trận quyền từng route ở tầng service (dựa vào bảng lượt trước cộng phần mới đổi). Chi tiết ở cuối từng file miền.

## 6. Tóm tắt Vòng 0

| Kiểm tra | Kết quả |
|---|---|
| `go vet` | ĐẠT |
| `go test` | ĐẠT |
| `go test -race` | ĐẠT |
| `go test -tags=integration` (PostgreSQL thật) | ĐẠT |
| `govulncheck` | HỎNG: 7 lỗ hổng, trùng lượt trước (chi tiết ở `may.md`) |

Kiểm thêm ngoài đề bài: log Caddy và nginx không chứa token (`quyen-xac-minh.md`); chạy song song quanh bản sửa DUAN-1 đạt (`kanban-viec-xac-minh.md`).

SO_LOI_MOI_NGHIEM_TRONG_CAO=0
