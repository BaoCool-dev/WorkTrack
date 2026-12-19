# Test nghiệp vụ vai trò Admin (17/12)

Mục tiêu: tìm chỗ người dùng thật thao tác sai (hoặc làm đúng nhưng trong hoàn cảnh thật) mà làm hỏng hệ thống hay để lại dữ liệu "kẹt" không gỡ được.
Cách làm: anh thử tay từng kịch bản, ghi ĐẠT / LỖI / CẦN QUYẾT vào cột cuối. Đừng đổi 4 tài khoản mẫu và các dự án mẫu; cần thì tạo người/dự án tên bắt đầu bằng `TEST-`.
Trước khi test: dừng rồi chạy lại `make dev-local`.

## A. Em đã thấy trước khi đọc code (anh xác nhận lại trên app)

| # | Tình huống thật | Thao tác | Em dự đoán | Kết quả |
| --- | --- | --- | --- | --- |
| A1 | Manager nghỉ việc | Admin khóa (hoặc hạ xuống Member) một Manager đang phụ trách dự án đang chạy. Sau đó đăng nhập Manager khác / CEO, mở dự án đó | Không ai sửa được dự án, cột, thành viên, nghiệm thu nữa. Không có chức năng "chuyển người phụ trách" (BE: `RequireProjectManager` chỉ cho đúng `manager_id`). Dự án bị **mồ côi**, chỉ gỡ được bằng cách mở khóa lại người cũ | ĐÃ SỬA 19/12 (A1: Admin/CEO chuyển người phụ trách) |
| A2 | Admin gõ sai email khi tạo nhân sự | Tạo `TEST-SaiEmail` với email gõ nhầm. Mở Sửa | Ô email bị khóa khi sửa, không có nút xóa nhân sự, email đã chiếm chỗ (unique) nên tạo lại với email đúng cũng không được nếu trùng. Tài khoản "chờ kích hoạt" nằm mãi trong danh sách | |

## B. Tài khoản và phân quyền

| # | Tình huống | Thao tác | Mong đợi | Kết quả |
| --- | --- | --- | --- | --- |
| B1 | Admin tự khóa / tự hạ quyền mình | Sửa chính mình, đổi vai trò; bấm Khóa chính mình | Bị chặn, có câu giải thích | |
| B2 | Còn đúng 1 Admin | Hạ hoặc khóa Admin active cuối cùng (dùng CEO thử) | Bị chặn `LAST_ACTIVE_ADMIN` | |
| B3 | Admin muốn tự nâng thành CEO / tạo CEO | Tạo nhân sự vai trò CEO bằng Admin | Không có lựa chọn CEO hoặc bị chặn | |
| B4 | Khóa người đang đăng nhập | Mở tab ẩn danh đăng nhập `TEST-Member`, Admin khóa người đó, tab kia bấm thao tác tiếp | Bị đá ra ngay (không đợi token hết hạn) | |
| B5 | Khóa Member còn việc đang làm | Khóa người còn việc `in_progress` | Hộp xác nhận nêu số việc chưa xong; sau khóa Manager có đổi người nhận được không? | |
| B6 | Link kích hoạt hết hạn / gửi lại | Tạo người, bấm "Gửi lại email" 2 lần, dùng link cũ | Link cũ hết hiệu lực, link mới dùng được | |
| B7 | Mở khóa người đã khóa | Mở khóa | Đăng nhập lại được, việc cũ vẫn còn | |
| B8 | Hai Admin sửa cùng một người | Hai tab cùng mở Sửa một người, lưu lần lượt | Không mất dữ liệu âm thầm (hoặc ít nhất người sau thấy giá trị mới) | |

## C. Cơ cấu tổ chức

| # | Tình huống | Thao tác | Mong đợi | Kết quả |
| --- | --- | --- | --- | --- |
| C1 | Chuyển phòng ban vào chính con của nó | Sửa phòng ban cha, chọn cha mới là phòng con | Bị chặn (tạo vòng) | |
| C2 | Xóa phòng ban còn người / còn phòng con | Xóa | Nút khóa trước, có lý do | |
| C3 | Xóa chức danh / kỹ năng đang dùng | Xóa | Nút khóa trước, có lý do | |
| C4 | Đổi tên kỹ năng đang dùng | Đổi "Go" thành "Golang" | Hồ sơ người dùng và Gợi ý người nhận (AI) dùng tên mới | |

## D. Cấu hình dùng chung

| # | Tình huống | Thao tác | Mong đợi | Kết quả |
| --- | --- | --- | --- | --- |
| D1 | Đổi giờ cho 1 SP | Thử đổi khi còn dự án chạy | Bị khóa (UI2-3: anh chốt có giữ khóa này không) | |
| D2 | Xóa nhãn dùng chung đang gắn vào việc | Xóa | Nút khóa trước, có lý do | |
| D3 | Tắt trợ lý AI khi Manager đang dùng | Tab Manager mở "Gợi ý người nhận", Admin tắt AI, Manager bấm | Báo `AI_DISABLED` bằng câu tiếng Việt, không treo | |

## Ghi chú thêm của anh
