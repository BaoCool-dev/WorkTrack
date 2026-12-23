# Bảng chốt phạm vi WorkTrack (dùng cho báo cáo và slide)

Mỗi chỗ code khác báo cáo / Bản cam kết: Claude nêu cách làm + ước lượng thời gian → anh Hậu quyết **Làm** / **Sửa quyển** / **Mở rộng**. Cột "Ghi vào quyển" là câu dùng thẳng khi sửa báo cáo, làm slide.

| # | Vai trò | Hạng mục (mã) | Báo cáo / cam kết nói | Code hiện tại | Quyết định | Ước lượng | Trạng thái | Ghi vào quyển |
|---|---|---|---|---|---|---|---|---|
| 1 | Admin | Sidebar thu gọn, nhóm Nhân sự, nhóm Cấu hình công việc, một font (Bảng 4.39, 4.40, 4.42) | Sidebar 240px cố định; S16/S17 | Đã đổi theo góp ý 15/12; 16/12 bỏ tiêu đề nhóm, menu một danh sách phẳng, icon trong ô nền | Làm (code) + Sửa quyển | 1 buổi tối | Xong 16/12 (fix/sidebar-noi-bat) | Sửa Bảng 4.39, 4.40 (menu một danh sách, không chia nhóm), thêm câu font ở 4.3.6 |
| 2 | Admin | Mức kỹ năng tiếng Việt (Bảng 4.54 mục 8) | 3 mức | Đã đổi: Cơ bản / Trung cấp / Cao cấp | Làm | 10 phút | Xong (chờ commit) | — |
| 3 | Admin | Cấu hình tham số AI (CF-12 Lõi, UC16, YCCN-14) | Lõi | Chưa có | Làm bản tối thiểu (bật/tắt, model, timeout; key ở env) | ~1 buổi | Xong 16/12 (fix/cau-hinh-ai) | Mô tả UC16 bản tối thiểu, key ở biến môi trường vì là bí mật |
| 4 | Manager | Quản lý chu kỳ / sprint (CF-13 Lõi, UC13, YCCN-21) | Lõi | Bảng `sprint`, API tạo/kích hoạt/kết thúc, báo cáo lọc theo `sprint_id` | Làm bản tối thiểu (chốt 21/12), chia 2 nhánh | ~2 buổi | Backend xong 21/12 (fix/cf13-chu-ky, chờ commit), giao diện chờ nhánh fix/cf13-giao-dien | Chu kỳ Scrumban bản tối thiểu: Kế hoạch → Đang chạy → Đã kết thúc, mỗi dự án tối đa một chu kỳ đang chạy (R07); báo cáo hiệu suất chọn được theo chu kỳ |
| 5 | Admin | S14 Báo cáo ghi cả Quản trị viên | Bảng 4.39 | Admin không có báo cáo | Sửa quyển | 5 phút | Chờ sửa quyển | S14 = Quản lý dự án, Giám đốc |
| 6 | Admin | Màn nhân sự: danh sách trái/chi tiết phải, nút "ghi nhận nghỉ việc" (4.3.11.8) | Wireframe | Bảng + hộp thoại, nút "Khóa" | **Chưa chốt** | — | — | — |
| 7 | Admin | Thanh trên chứa tài khoản (Bảng 4.40) | Topbar | Tài khoản ở đáy sidebar | Sửa quyển (đề xuất) | 5 phút | Chưa chốt | — |
| 8 | Chung | Phím tắt `N` tạo việc, `/` tìm kiếm (design-system §8, checklist G12) | Có trong thiết kế | Chưa làm (không có chỗ bắt phím) | **Chưa chốt** — Làm (~30 phút) hay bỏ khỏi thiết kế | ~30 phút | — | — |
| 9 | Admin, CEO | A1: chuyển người phụ trách dự án (CF-02, CF-03) | Không nêu bàn giao dự án | Admin/CEO chuyển từng dự án ở trang Nhân sự; người cũ vẫn là thành viên | Làm | — | Code xong 19/12 (fix/chuyen-phu-trach), chờ kiểm tay | Thêm vào quyền của Quản trị viên và Giám đốc: chuyển người phụ trách dự án |
| 10 | Chung | Dữ liệu demo đủ lớn để trả lời nhận xét GV số 10 (AI phân bổ khi 50+ nhân sự) | Không nêu | `seed-demo` cũ 26 người | Làm: 150 người (DN vừa và nhỏ < 200), dự án lớn ~60 người | ~1 giờ | Code xong 19/12 (fix/seed-150-nhan-su), chờ kiểm tay | Dữ liệu thử: công ty phần mềm 150 nhân sự, dự án lớn 61 thành viên |
