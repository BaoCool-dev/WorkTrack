# Xác minh — du-an-to-chuc

Đường dẫn test tính từ `.ai-log/chot-be/20261219-2328/wt/backend/`. Các mục mức Trung bình trong file gốc không thuộc phạm vi vòng 2, em chưa xác minh.

| Mã | Kết luận | Lý do | Test (đường dẫn, ĐỎ/XANH) | Mức sau kiểm |
|---|---|---|---|---|
| DUAN-1 | XÁC NHẬN | Giao lại việc cha chỉ cập nhật đúng dòng cha (`backend/db/queries/task.sql:80-91`), không chỗ nào cập nhật việc con; FK tính cả việc con. Manager thử xóa việc con đã có giờ log thì nhận `ErrTaskHasTimeLogs`. Con chưa có giờ log thì Manager xóa con rồi gỡ được người. Con đã có giờ log thì chính người cũ phải tự xóa giờ của mình, tức là mất dữ liệu bảng công | `internal/infrastructure/postgres/zz_chot_DUAN_test.go` `TestChot_DUAN1_GiaoLaiViecCha_RoiGoNguoiCu` (2 ca) — **ĐỎ** | Cao |
| DUAN-2 | XÁC NHẬN (hành vi), cách sửa cần anh quyết | Gỡ người chỉ còn việc Done bị chặn, giao việc Done cho người khác cũng bị chặn. Từng luật riêng là chủ ý (FK thành viên; GV7-d ở `docs/decisions.md:107`), nhưng em không thấy quyết định nào nói tới hệ quả khi ghép hai luật | cùng file, `TestChot_DUAN2_GoThanhVienChiConViecDone` — **ĐỎ** | Cao |
