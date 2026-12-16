# Đối chiếu báo cáo tuần 13 + Bản cam kết với code — phần Admin (15/12/2026)

Nguồn: TLCN-WORKTRACK_TUAN_13.docx (4.3 Thiết kế giao diện, Bảng 2.3, 4.39–4.42, 4.54), BanCamKet.pdf (mục 3.1 Lõi, 3.2 Mở rộng), code release/v1 @724ca64 + nhánh fix/giao-dien-admin (chưa commit).

## A. Lệch so với cam kết Lõi (quan trọng nhất)
| # | Cam kết | Code | Hướng xử lý |
|---|---|---|---|
| A1 | CF-12 (Lõi): "Admin cấu hình tham số kết nối AI" — UC16, YCCN-14 | Không có màn/API; chỉ biến môi trường GEMINI_MODEL, AI_TIMEOUT. File review 10 ghi UC16 là Mở rộng — **trái với Bản cam kết** | Chờ anh chọn (thẻ quyết định 15/12) |
| A2 | CF-13 (Lõi): Quản lý chu kỳ làm việc (Scrumban), UC13, YCCN-21 | Không có sprint/chu kỳ trong code; các file review cũ coi là Mở rộng — **trái với Bản cam kết** | Thuộc vai trò Manager — xử lý ở luồng Manager |

## B. Lệch thiết kế giao diện (sửa quyển hoặc sửa code)
| # | Báo cáo | Code | Đề xuất |
|---|---|---|---|
| B1 | Bảng 4.40: sidebar 240px cố định, luôn hiển thị | Sidebar thu gọn được (64px) | Sửa quyển: "mặc định 240px, thu gọn 64px chỉ còn icon, mục đang chọn vẫn tô màu nên vẫn đúng heuristic hiển thị trạng thái" |
| B2 | Bảng 4.40: thanh trên chứa tìm kiếm, thông báo, tài khoản | Tài khoản + đăng xuất ở đáy sidebar; topbar có breadcrumb + chuông | Sửa quyển theo code |
| B3 | Bảng 4.39: S16 Quản trị nhân sự & hồ sơ kỹ năng; S17 Danh mục & cấu hình hệ thống (YCCN-10..15) | Nhóm "Nhân sự" (Danh sách, Phòng ban, Chức danh, Kỹ năng) + nhóm "Cấu hình công việc" (Story Point, Nhãn) | Sửa quyển: S16 = nhóm Nhân sự, S17 = Cấu hình công việc; Bảng 4.54 mục 2 "thanh nhóm chức năng quản trị gom danh mục (định luật Hick)" khớp với nhóm thả xuống |
| B4 | 4.3.11.8: danh sách trái, chi tiết phải; nút "ghi nhận nghỉ việc"; thẻ "đang làm việc / đã nghỉ việc / chưa kích hoạt" | Bảng + hộp thoại; nút "Khóa"; trạng thái "Đang hoạt động / Chờ kích hoạt / (đã khóa)" | Sửa quyển (vẽ wireframe theo màn thật) hoặc đổi chữ nút thành "Ngừng hoạt động (nghỉ việc)" |
| B5 | Bảng 4.54 mục 8: mức thành thạo 3 mức | Giao diện hiện tiếng Anh "Beginner/Intermediate/Senior" — vi phạm quy tắc tiếng Việt | Sửa code: "Cơ bản / Trung cấp / Cao cấp" |
| B6 | Bảng 4.39: S14 Báo cáo hiệu suất cho "Quản lý dự án, Quản trị viên" | Admin không có menu Báo cáo (đúng Bảng 2.3) | Sửa quyển: S14 = Quản lý dự án, Giám đốc |
| B7 | Bảng 4.42: tiêu đề trang 20 đậm, khối 14 đậm, nội dung 13, phụ chú 11; không nêu tên font | Be Vietnam Pro, h1 700, khối 600 | Thêm 1 câu vào 4.3.6: "dùng một họ font Be Vietnam Pro (đủ dấu tiếng Việt), độ đậm 400/500/600/700" |
| B8 | Bảng 2.3: CEO "có toàn bộ quyền của các vai trò khác" | CEO không tạo dự án (authz.go) | Để luồng CEO |

## C. Khớp (không cần làm gì)
- Admin không khởi tạo dự án (Bảng 2.3) — đúng code.
- Nhãn dùng chung là Mở rộng trong cam kết nhưng đã làm — ghi "làm thêm".
- Nhập/xuất Excel, mẫu dự án, nhật ký thao tác cho Admin: Mở rộng / không thuộc CF Lõi — ghi "chưa cài đặt, hướng phát triển".
