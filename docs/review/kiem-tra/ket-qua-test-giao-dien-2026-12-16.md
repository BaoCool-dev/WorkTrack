# Kết quả test giao diện thật — 16/12/2026 (vòng UI, nhánh `fix/validation-role-khac`)

**Cách chạy:** Playwright headless qua MCP `pwui`, app dev ở `http://localhost:5173` (API :8080, Mailpit :8025). Màn hình 1366×768, riêng phần kiểm tra hẹp dùng 1024×768. Không sửa code sản phẩm trong vòng này.
**Tài khoản:** admin@, ceo@, manager@, member@ (tài khoản mẫu, chỉ dùng để xem, không khóa/hạ/đổi mật khẩu). Tạo thêm AUTO-Manager Một và AUTO-Member Một bằng Admin, kích hoạt qua Mailpit. Mật khẩu không ghi ở đây.
**Ảnh:** `.ai-log/role-run/20261216-2320/ui/<file>.png` (thư mục `.ai-log/` không commit).

**Kết luận:** 75 dòng kiểm tra: 70 ĐẠT, **3 LỖI**, 2 dòng chưa có nguyên tắc để chấm (ghi "—") (2 lỗi chức năng nhỏ, 1 lỗi bố cục ở 1024px). Có thêm một số ghi chú và câu hỏi nghiệp vụ, đã đưa vào mục "Cần anh quyết" của `audit-validation-role-khac.md`.

## 1. Admin

| Vai trò | Mục | Bước làm | Mong đợi | Thực tế | ĐẠT/LỖI | Ảnh |
|---|---|---|---|---|---|---|
| Admin | Sidebar | Đăng nhập, mở các nhóm | Đủ mục của Admin, không có Dự án | Trang của tôi · Nhân sự (Danh sách, Phòng ban, Chức danh, Kỹ năng) · Cấu hình (Story Point, Nhãn, Trợ lý AI) | ĐẠT | admin-00-sidebar.png |
| Admin | Chức danh | Nhập tên 101 ký tự | Báo lỗi theo giới hạn backend | "Tên tối đa 100 ký tự." | ĐẠT | admin-01-ten-101-ky-tu.png |
| Admin | Chức danh | Sửa dở rồi bấm Hủy/Esc; form trống thì bấm Hủy | Hỏi "Bỏ thay đổi chưa lưu?" khi có thay đổi | Có hỏi; form trống thì đóng ngay | ĐẠT | admin-02-huy-form-sua-do.png |
| Admin | Chức danh | Xóa chức danh đang gán cho 17 người | Khóa nút, nêu lý do | Nút khóa, có lý do | ĐẠT | admin-03-xoa-chuc-danh-dang-dung.png |
| Admin | Kỹ năng | Xóa kỹ năng Go (8 người có) | Khóa nút, nêu lý do | Nút khóa, có lý do | ĐẠT | admin-04-xoa-ky-nang-dang-dung.png |
| Admin | Kỹ năng | Tạo "  auto-điện   tử " khi đã có tên này | Chặn trùng, không phân biệt hoa thường/khoảng trắng | Bị chặn, câu báo có "không phân biệt hoa thường" | ĐẠT | admin-05-trung-ten-ky-nang.png |
| Admin | Kỹ năng | Tên toàn khoảng trắng | Báo lỗi | "Vui lòng nhập tên." | ĐẠT | admin-06-ten-toan-khoang-trang.png |
| Admin | Kỹ năng | Xóa kỹ năng không ai dùng | Hỏi lại | Hỏi lại, có câu "không hoàn tác được" | ĐẠT | admin-07-xoa-ky-nang-khong-dung.png |
| Admin | Phòng ban | Xóa "Khối Kỹ thuật" (còn 3 phòng con) | Khóa nút, nêu lý do | Nút khóa, có lý do | ĐẠT | admin-08-xoa-phong-ban-co-con.png |
| Admin | Phòng ban | Xóa "Nhóm Backend" (còn 7 người) | Khóa nút, nêu lý do | Nút khóa, có lý do | ĐẠT | admin-09-xoa-phong-ban-co-nhan-su.png |
| Admin | Phòng ban | Tạo phòng ban gốc trùng tên ở cùng cấp | Chặn | Bị chặn | ĐẠT | admin-10-trung-ten-phong-ban-cung-cap.png |
| Admin | Phòng ban | Tạo tên trùng dưới một nhánh khác | Cho tạo (nguyên tắc 16/12) | Tạo được, khoảng trắng thừa được gộp. Đã xóa sau khi thử | ĐẠT | admin-11-trung-ten-phong-ban-khac-nhanh.png |
| Admin | Story Point | Mở cấu hình giờ Story Point | Bị chặn khi còn dự án in_progress/paused, có lý do | "Đang có 15 dự án chạy dở…", ô bị khóa | ĐẠT | admin-12-story-point.png |
| Admin | Trợ lý AI | Timeout 30 / 4 / -1 | Báo theo giới hạn backend | "Nhập số nguyên từ 5 đến 29." | ĐẠT | admin-13-ai-timeout-30.png |
| Admin | Trợ lý AI | Tắt Trợ lý AI, rồi bấm Hủy | Hỏi lại; Hủy thì vẫn bật | Đúng | ĐẠT | admin-14-tat-tro-ly-ai.png |
| Admin | Nhân sự | Bấm đúp "Tạo tài khoản" | Chỉ tạo 1 người | Chỉ tạo 1 | ĐẠT | admin-15-tao-nguoi-bam-dup.png |
| Admin | Nhân sự | Kích hoạt người mới qua link trong Mailpit | Đặt mật khẩu, đăng nhập được | Được | ĐẠT | admin-16-trang-kich-hoat.png |
| Admin | Nhân sự | Đổi vai trò người không ở dự án nào | Không hỏi | Không hỏi | ĐẠT | admin-17-doi-vai-tro-khong-du-an.png |
| Admin | Nhân sự | Đổi vai trò AUTO-Member (đang ở 1 dự án hoạt động), bấm Quay lại | Hỏi; Quay lại thì form giữ nguyên | Đúng | ĐẠT | admin-18-doi-vai-tro-co-du-an.png |
| Admin | Nhân sự | Sửa dở form nhân sự rồi bấm Hủy | Hỏi "Bỏ thay đổi chưa lưu?" | Có hỏi | ĐẠT | admin-19-form-nhan-su-huy-sua-do.png |
| Admin | Nhân sự | Hạ vai trò AUTO-Manager (đang phụ trách AUTO-DA1) | Vẫn cho làm, cảnh báo tên dự án | "Đang phụ trách: AUTO-DA1…" | ĐẠT | admin-20-ha-manager-phu-trach.png |
| Admin | Nhân sự | Khóa AUTO-Manager (mở hộp, không xác nhận) | Cảnh báo tên dự án | Có tên dự án | ĐẠT | admin-21-khoa-manager-phu-trach.png |
| Admin | Nhân sự | Khóa AUTO-Member (mở hộp, không xác nhận) | Nêu số việc chưa xong | "Người này đang có 1 việc chưa xong." | ĐẠT | admin-22-khoa-member-con-viec.png |
| Admin | Nhân sự | Tạo người có email trùng, thêm khoảng trắng và viết hoa | Báo email đã có tài khoản | Đúng | ĐẠT | admin-23-email-trung.png |

## 2. Manager (AUTO-Manager Một, dự án AUTO-DA1)

| Vai trò | Mục | Bước làm | Mong đợi | Thực tế | ĐẠT/LỖI | Ảnh |
|---|---|---|---|---|---|---|
| Manager | Sidebar | Đăng nhập | Trang của tôi, Dự án, Công việc của tôi, Báo cáo hiệu suất | Đúng | ĐẠT | manager-mau-01-sidebar.png |
| Manager | Dự án | Tên toàn khoảng trắng, tên 151 ký tự | Báo lỗi | Có câu lỗi cho cả hai | ĐẠT | manager-01-du-an-ten-khoang-trang.png |
| Manager | Dự án | Tên đúng 150 ký tự | Tạo được | Tạo được | ĐẠT | manager-02-du-an-ten-150-ky-tu.png |
| Manager | Dự án | Ngày kết thúc trước ngày bắt đầu | Báo lỗi | Báo lỗi | ĐẠT | manager-03-du-an-ngay-nguoc.png |
| Manager | Dự án | Sửa dở rồi Hủy; bấm đúp Lưu | Hỏi lại; chỉ lưu 1 lần | Đúng | ĐẠT | manager-04-du-an-huy-sua-do.png |
| Manager | Thành viên | Bấm đúp "Thêm" thành viên | Chỉ thêm 1 | Chỉ thêm 1 | ĐẠT | manager-05-them-thanh-vien.png |
| Manager | Cột Kanban | Tên trùng / 51 ký tự / toàn khoảng trắng | Báo lỗi | Đều báo lỗi | ĐẠT | manager-06-cot-trung-ten.png |
| Manager | Cột Kanban | Sửa dở rồi Hủy | Hỏi lại | Có hỏi | ĐẠT | manager-07-cot-huy-sua-do.png |
| Manager | Cột Kanban | Xóa cột "Hoàn thành" (cột duy nhất của nhóm done) | Khóa nút trước, kèm lý do | Nút vẫn bấm được, chỉ báo lỗi sau khi gọi backend → **LỖI 2** | LỖI | manager-08-xoa-cot-hoan-thanh-duy-nhat.png, manager-09-xoa-cot-hoan-thanh-ket-qua.png |
| Manager | WIP | Ô trống; nhập 0 / 21 / -3 | Báo lỗi theo giới hạn | Ô trống: câu lỗi của app. 0/21/-3: bị chặn bằng bong bóng mặc định của trình duyệt (xem ghi chú) | ĐẠT | manager-10-wip-ngoai-bien.png |
| Manager | Công việc | Tiêu đề toàn khoảng trắng / 201 ký tự | Báo lỗi | Báo lỗi | ĐẠT | manager-11-viec-tieu-de-201.png |
| Manager | Công việc | Bấm đúp "Tạo công việc" | Tạo 1 việc | Tạo 1 việc. Ghi chú: cho đặt hạn chót trong quá khứ | ĐẠT | manager-12-tao-viec.png |
| Manager | Công việc | Mở tab Công việc | Việc quá hạn có đánh dấu | Hiện "Quá hạn" | ĐẠT | manager-13-bang-cong-viec-qua-han.png |
| Manager | Thành viên | Mở tab Thành viên → tạo việc giao cho AUTO-Member → quay lại tab Thành viên | Nút "Bỏ khỏi dự án" bị khóa, có lý do còn việc | Nút vẫn bật cho tới khi tải lại trang → **LỖI 1** | LỖI | manager-14-bo-thanh-vien-con-viec.png, manager-15-bo-thanh-vien-sau-tai-lai.png |
| Manager | Nghiệm thu | Mở việc ở cột Chờ nghiệm thu | Có Sửa, Từ chối (kèm lý do), Nghiệm thu | Đủ, thêm "Gợi ý người nhận" | ĐẠT | manager-16-chi-tiet-cho-nghiem-thu.png |
| Manager | Nghiệm thu | Từ chối với lý do toàn khoảng trắng | Báo lỗi | "Nhập lý do từ chối." | ĐẠT | manager-17-tu-choi-ly-do-trong.png |
| Manager | Nghiệm thu | Đang gõ lý do thì bấm Esc | Hỏi "Bỏ thay đổi chưa lưu?" | Có hỏi | ĐẠT | manager-18-tu-choi-dong-khi-dang-go.png |
| Manager | Nghiệm thu | Bấm đúp "Từ chối" | 1 yêu cầu; việc về cột Đang làm; lịch sử có lý do | Đúng (1 POST) | ĐẠT | manager-19-tu-choi-bam-dup.png |
| Manager | Nhãn | Đổi tên thành toàn khoảng trắng / 101 ký tự | Báo lỗi | "Vui lòng nhập tên nhãn." / "Tên nhãn tối đa 100 ký tự." | ĐẠT | manager-20-nhan-101-ky-tu.png |
| Manager | Nhãn | Đổi tên dở rồi Hủy | Hỏi lại | Có hỏi | ĐẠT | manager-21-nhan-huy-sua-do.png |
| Manager | Nhãn | Xóa nhãn | Hỏi lại | "Xóa nhãn …? Nhãn đang gắn vào công việc thì không xóa được." | ĐẠT | manager-22-xoa-nhan-xac-nhan.png |
| Manager | Dự án | Tạo dự án "  auto-da1 " (đã có AUTO-DA1) | Chặn trùng, nói rõ cách tính | "Tên dự án đã được dùng (không phân biệt hoa thường, tính cả dự án đã hoàn thành hoặc đã hủy). Hãy đặt tên khác." | ĐẠT | manager-23-du-an-trung-ten.png |
| Manager | Dự án | Đổi AUTO-DA1 sang "Hoàn thành" khi còn 1 việc chưa xong | Chưa có nguyên tắc | Lưu ngay, không hỏi lại → đưa vào "Cần anh quyết" | — | manager-24-du-an-hoan-thanh.png |
| Manager | Kanban dự án đóng | Mở Kanban AUTO-DA1 (Hoàn thành), thử kéo thẻ | Chỉ xem, có lý do | Có câu "Dự án đang ở trạng thái "Hoàn thành"…"; không có "+", Tạo việc, Phân rã AI; kéo không được. Ghi chú: ô "Giới hạn WIP" và nút Lưu vẫn hiện | ĐẠT | manager-25-kanban-du-an-dong.png, manager-26-keo-du-an-dong.png |
| Manager | Chi tiết việc, dự án đóng | Mở việc từ tab Công việc | Chỉ còn thao tác được phép, có lý do | Chỉ còn Log giờ, Gửi bình luận, Đóng; có câu lý do | ĐẠT | manager-27-chi-tiet-du-an-dong.png |
| Manager | Dự án | Đổi AUTO-DA1 sang "Đã hủy" (bước dọn dữ liệu) | Chưa có nguyên tắc | Lưu ngay, không hỏi lại (gộp vào câu hỏi (a) ở "Cần anh quyết") | — | manager-28-doi-sang-da-huy.png |

## 3. Member (AUTO-Member Một)

| Vai trò | Mục | Bước làm | Mong đợi | Thực tế | ĐẠT/LỖI | Ảnh |
|---|---|---|---|---|---|---|
| Member | Sidebar | Đăng nhập | Trang của tôi, Dự án, Công việc của tôi | Đúng | ĐẠT | member-01-sidebar.png |
| Member | Log giờ | Chọn ngày trước ngày tạo việc; để trống ghi chú | Báo lỗi kèm khoảng ngày hợp lệ | Có cả hai câu lỗi | ĐẠT | member-02-log-ngay-truoc-ngay-tao.png |
| Member | Log giờ | Số giờ -1, 0, 24,1, "abc", khoảng trắng; ghi chú 501 ký tự | Báo lỗi | -1/0: "Không được log số giờ âm." (số 0 cũng dùng câu này, xem ghi chú); 24,1: tối đa 24 giờ; chữ/khoảng trắng: không hợp lệ; 501 ký tự: báo lỗi | ĐẠT | member-03-log-so-gio-sai.png |
| Member | Log giờ | Đang nhập thì bấm Hủy | Hỏi lại | Có hỏi | ĐẠT | member-04-log-huy-dang-nhap.png |
| Member | Log giờ | Bấm đúp "Log giờ" | 1 yêu cầu | 1 POST | ĐẠT | member-05-log-bam-dup.png |
| Member | Log giờ | Xóa một log | Hỏi lại | Hiện xác nhận ngay tại chỗ "Xóa log giờ này?" (Xóa/Hủy) | ĐẠT | member-06-xoa-log-xac-nhan.png |
| Member | Log giờ | Xác nhận xóa | Giờ thực tế cập nhật | Về 0/12h | ĐẠT | member-07-xoa-log-xong.png |
| Member | Cấu hình dự án | Mở tab Cột Kanban, Luật chuyển | Chỉ xem, có lý do | 0 nút, 0 ô nhập; "Chỉ Quản lý dự án phụ trách được thay đổi cấu hình này." | ĐẠT | member-08-tab-cot.png, member-09-tab-luat.png |
| Member | Kanban | Kéo Tồn đọng → Đang làm → Chờ nghiệm thu | Được, có thông báo | Có "Đã thả thẻ…", WIP 1/3 | ĐẠT | member-10-keo-dang-lam.png, member-11-keo-cho-nghiem-thu.png |
| Member | Kanban | Kéo sang Hoàn thành | Chặn, nêu lý do, thẻ giữ nguyên chỗ | Khi đang kéo hiện "Chỉ Quản lý dự án chuyển việc sang nhóm hoàn thành"; thả ra thì thẻ ở nguyên chỗ | ĐẠT | member-12-keo-hoan-thanh-bi-chan.png |
| Member | Chi tiết việc | Mở việc của mình | Có Thêm việc con, Log giờ, bình luận; không có Sửa/Nghiệm thu | Đúng | ĐẠT | member-10-keo-dang-lam.png |

## 4. CEO (ceo@)

| Vai trò | Mục | Bước làm | Mong đợi | Thực tế | ĐẠT/LỖI | Ảnh |
|---|---|---|---|---|---|---|
| CEO | Sidebar | Đăng nhập, mở các nhóm | Quyền Admin + Dự án, Dashboard (B2); không có mục log giờ | Trang của tôi, Dự án, Dashboard, Nhân sự (4 mục), Cấu hình (3 mục); không có "Công việc của tôi" | ĐẠT | ceo-01-sidebar.png, ceo-02-sidebar-mo-nhom.png |
| CEO | Nhân sự | Sửa chính mình | Không tự đổi vai trò | Ô Vai trò khóa, "Bạn không thể tự đổi vai trò của mình." | ĐẠT | ceo-03-sua-chinh-minh.png |
| CEO | Nhân sự | Mở "Thao tác khác" của chính mình | Không có Khóa | Chỉ có "Kỹ năng" | ĐẠT | ceo-04-tu-khoa-minh.png |
| CEO | Nhân sự | Gán AUTO-Member làm CEO rồi đổi lại Thành viên | Gán được; chỉ hỏi khi người đó ở dự án còn hoạt động | Lưu được, không hỏi (dự án duy nhất của người này đã đóng). Đã đổi lại Thành viên | ĐẠT | ceo-05-gan-vai-tro-ceo.png |
| CEO | Dashboard | Mở Dashboard toàn công ty | Không có nút ghi, có khối "chỉ để theo dõi" | Đúng | ĐẠT | ceo-07-dashboard.png |
| CEO | Chi tiết việc | Mở việc trong AUTO-DA1 | Chỉ xem | Chỉ có nút Đóng, không có Log giờ | ĐẠT | ceo-08-chi-tiet-viec.png |
| CEO | Kanban | Mở Kanban "Ứng dụng đặt lịch họp" | Chỉ xem, có lý do | Chỉ có chip lọc; "Bạn chỉ xem bảng này. Chỉ Quản lý dự án và người nhận việc được kéo thẻ." | ĐẠT | ceo-09-kanban-du-an-dang-chay.png |
| CEO | Nhân sự | Khóa AUTO-Manager, AUTO-Member (dự án đã hủy) | Hỏi lại; không còn cảnh báo dự án/việc | Hộp "Khóa tài khoản …? Người này sẽ không đăng nhập được cho tới khi được mở khóa." (Hủy/Khóa); khóa xong, trạng thái "Đã khóa" | ĐẠT | ceo-10-khoa-auto-manager.png, ceo-11-khoa-auto-member.png |

## 5. Kiểm tra màn hình hẹp 1024×768 (manager@ mẫu, dự án "Ứng dụng đặt lịch họp", chỉ xem)

| Vai trò | Mục | Bước làm | Mong đợi | Thực tế | ĐẠT/LỖI | Ảnh |
|---|---|---|---|---|---|---|
| Manager | Kanban 1024px | Mở tab Kanban | Chỉ vùng cột cuộn ngang, thẻ không tràn chữ, thanh công cụ không vỡ | Trang không cuộn ngang, chỉ vùng cột cuộn, không thẻ nào tràn chữ. Nhưng chồng avatar người đang xem ("CG MK") bị cắt ở mép phải thanh công cụ, chip nhãn "Thiết kế" xuống 2 dòng làm thẻ cao hơn → **LỖI 3** | LỖI | manager-mau-02-1024-kanban.png |
| Manager | Thành viên 1024px | Mở tab | Không vỡ | Không cuộn ngang | ĐẠT | manager-mau-03-1024-thanh-vien.png |
| Manager | Cột Kanban 1024px | Mở tab | Không vỡ | Không cuộn ngang | ĐẠT | manager-mau-04-1024-cot-kanban.png |
| Manager | Luật chuyển 1024px | Mở tab | Bảng 5×5 vừa màn | Hai bảng ma trận vừa khít, không cuộn ngang | ĐẠT | manager-mau-05-1024-luat-chuyen.png |
| Manager | Công việc 1024px | Mở tab | Không vỡ | Không cuộn ngang | ĐẠT | manager-mau-06-1024-cong-viec.png |
| Manager | Hộp thoại 1024px | Mở "Sửa thông tin", Esc | Hộp thoại nằm trong màn hình | Rộng 490px, cao 439px, nằm giữa, không cần cuộn; Esc đóng (chưa sửa nên không hỏi) | ĐẠT | manager-mau-07-1024-hop-thoai-sua-du-an.png |

Ghi chú: dự án này đang "Mới tạo" nên không có nút "Tạo việc" (ở 1366px cũng vậy, không phải do màn hẹp).

## 6. Danh sách LỖI

### LỖI 1 — Tab Thành viên không cập nhật số việc sau khi giao việc
- **Mô tả:** Sau khi tạo/giao việc cho một thành viên, tab Thành viên vẫn dùng dữ liệu cũ. Nút "Bỏ khỏi dự án" của người đó vẫn bật cho tới khi tải lại trang. Backend vẫn chặn khi bấm, nhưng UI không báo trước như nguyên tắc "UI báo trước".
- **Tái hiện:** Manager mở dự án → tab Thành viên (người X chưa có việc, nút "Bỏ khỏi dự án" bật) → tab Kanban, tạo việc giao cho X → quay lại tab Thành viên: nút vẫn bật. Nhấn F5 thì nút khóa, có lý do.
- **File nghi ngờ:** `frontend/src/features/tasks/api/queries.ts:44-50` (`afterTaskWrite` không invalidate query thành viên dự án); nơi dùng: `frontend/src/features/projects/components/MembersPanel.tsx:43-50`.

### LỖI 2 — Xóa cột "Hoàn thành" duy nhất không bị khóa trước
- **Mô tả:** Cột là cột duy nhất của nhóm hoàn thành nhưng nút xóa vẫn bật. Chỉ sau khi bấm xóa và backend từ chối mới hiện lỗi.
- **Tái hiện:** Manager phụ trách → tab Cột Kanban → bấm xóa cột "Hoàn thành" (nhóm done chỉ có cột này).
- **File nghi ngờ:** `frontend/src/features/projects/components/ColumnsPanel.tsx:186` (`removeHint` chưa xét trường hợp cột cuối của nhóm done).

### LỖI 3 — Thanh công cụ Kanban ở 1024px: chồng avatar bị cắt, chip nhãn xuống dòng
- **Mô tả:** Ở 1024×768, chồng avatar người đang xem ở cuối hàng chú giải/WIP/"Đang cập nhật tức thời" bị cắt ở mép phải, hai avatar chồng lên chữ. Thẻ có hai nhãn ("Frontend", "Thiết kế") thì chip "Thiết kế" xuống 2 dòng, làm thẻ cao hơn (design-system §6: nhãn không được làm thẻ cao hơn).
- **Tái hiện:** Đặt cửa sổ 1024×768, mở Kanban dự án "Ứng dụng đặt lịch họp".
- **File nghi ngờ:** thanh công cụ Kanban trong `frontend/src/features/kanban/components/` (hàng chú giải + WIP + chỉ báo realtime không xuống dòng); hàng 3 của `TaskCard` (chip nhãn thiếu `whitespace-nowrap`/`truncate`). Chưa mở code để xác nhận.

## 7. Ghi chú nhỏ (không tính là LỖI)
- WIP 0/21/-3 bị chặn bằng bong bóng mặc định của trình duyệt (thuộc tính min/max), không phải câu lỗi của app → hỏi ở "Cần anh quyết" (c).
- Tạo việc cho đặt hạn chót trong quá khứ → "Cần anh quyết" (b).
- Log giờ số 0 dùng câu "Không được log số giờ âm." (đúng câu trong design-system §7, nhưng hơi lạ với số 0).
- Ô "Giới hạn WIP" và nút Lưu vẫn hiện khi dự án đã đóng → "Cần anh quyết" (d).
- Thẻ Kanban của dự án đóng có `aria-disabled="true"` nhưng bấm chuột vẫn mở được chi tiết (Playwright phải dùng `force`). Có thể chỉ cần bỏ `aria-disabled` vì mở để xem là hợp lệ.
- Ô tên ở form Chức danh không có `maxLength` (vẫn báo lỗi đúng khi lưu).
- Nhánh "hỏi lại khi đổi giờ Story Point" (lúc 0 dự án chạy dở) **chưa thử**: dữ liệu mẫu có 15 dự án chạy dở và không được đổi dự án không phải AUTO.
- Khi AUTO-DA1 đã hủy, hộp khóa AUTO-Member không còn câu "đang có 1 việc chưa xong", dù việc vẫn ở cột Đang làm. Có vẻ backend chỉ đếm việc thuộc dự án còn hoạt động. Hợp lý, ghi lại để anh biết.

## 8. Dọn dữ liệu
- Kỹ năng, phòng ban, nhãn, cột AUTO tạo trong lúc thử đã xóa.
- Dự án AUTO-DA1: app không có nút xóa dự án nên đã chuyển sang "Đã hủy". Lúc kiểm, danh sách dự án không còn dự án AUTO nào khác.
- AUTO-Manager Một, AUTO-Member Một: đã khóa (không xóa được người dùng).
- 4 tài khoản mẫu không bị đổi gì.

## Đợt 2 (quyết định 23:30)

Vòng UI2, chạy đêm 16–17/12/2026 trên nhánh `fix/validation-role-khac`, Playwright headless 1280×720, mỗi vai trò một ngữ cảnh trình duyệt riêng. Ảnh nằm ở `.ai-log/role-run/20261216-2331-dot2/ui/` (thư mục không commit). Dữ liệu thử là dự án **AUTO-DOT2** (01–31/12/2026, thành viên Phạm Thu Trang và Cao Thế Anh) gồm:
- AUTO-Việc cha 1: 5 SP, 20h, hạn 20/12 gia hạn sang 28/12; có AUTO-Việc con 1.
- AUTO-Việc cha 2: 3 SP.

| Vai trò | Mục | Bước | Mong đợi | Thực tế | ĐẠT/LỖI | Ảnh |
|---|---|---|---|---|---|---|
| Manager | H2(c) | Tạo việc, hạn chót trước hôm nay | Chỉ cảnh báo trên UI, vẫn lưu được | Có dòng cảnh báo hạn đã qua, không chặn lưu | ĐẠT | mgr-01-H2-han-qua-khu.png |
| Manager | H3(c) | Hạn việc sau ngày kết thúc dự án | Cảnh báo, không chặn | Cảnh báo nêu ngày kết thúc 31/12/2026 | ĐẠT | mgr-02-H3-han-sau-ket-thuc-du-an.png |
| Manager | H3(c) | Hạn việc con sau hạn việc cha | Cảnh báo, không chặn | Không kiểm được: form việc con không có ô hạn chót (đưa vào "Cần anh quyết") | — | — |
| Manager | GV8(b) | Sửa việc, dời hạn 20/12 → 28/12 | Bắt nhập lý do gia hạn, đếm số lần gia hạn | Bắt buộc ô "Lý do gia hạn"; lưu xong số lần gia hạn = 1 | ĐẠT | mgr-04-GV8-gia-han-can-ly-do.png |
| Manager | GV7(b)/GV8(d) | Mở Sửa trên việc đã Done | Khóa người nhận, hạn chót, SP, có lý do | Ba ô bị vô hiệu, mỗi ô có câu lý do | ĐẠT | mgr-05-GV7d-GV8d-viec-done-khoa-nguoi-nhan-han.png |
| Manager | GV7(b)/GV8(b) | Báo cáo hiệu suất | Có cột "SP được ghi nhận", "Đúng hạn theo hạn gốc", "Số lần gia hạn" | Có đủ ba cột. Trang: 2 việc, 1 xong, 3 SP, 100%, 100%, 1 lần gia hạn | ĐẠT | mgr-07, mgr-08 |
| Manager | GV5(a) | Báo cáo dự án, lọc Từ ngày/Đến ngày | Chỉ đếm việc Done trong khoảng | Việc Done 16/12 chỉ được đếm khi khoảng có ngày 16/12 | ĐẠT | mgr-09, mgr-10 |
| Manager | GV5(a) | Lọc 01–10/12 (không có việc Done nào) | Trạng thái rỗng nói đúng lý do (không có việc xong trong khoảng) | Hiện "Dự án chưa có công việc / Báo cáo được tính khi dự án có công việc cha" dù dự án có 2 việc cha | LỖI | mgr-09 |
| Manager | GV10(b) | "Gợi ý người nhận" (adapter giả lập) | Xếp hạng ứng viên, bản xem trước, có thời gian phản hồi | Xếp theo tải, có "(Bản giả lập)", "Bản xem trước…", "Phản hồi trong 0 giây". Không tái hiện được nhánh dự phòng trên app thật vì adapter giả lập luôn trả lời; câu "Xếp hạng tự động do Trợ lý AI không phản hồi" có unit test ở `AiAssistant.test.tsx:375` | ĐẠT | mgr-11-GV10-goi-y-nguoi-nhan.png |
| Manager | GV10(b) | Đọc lý do xếp hạng | Số liệu định dạng vi-VN, cùng đơn vị với chỗ khác | "đã ghi 2283 phút tuần này": phút thô, không có dấu chấm nghìn, lệch với "38,1h" ngay bên cạnh | LỖI | mgr-11 |
| Manager | H7(b) | Đổi trạng thái dự án → Hoàn thành | Hỏi lại và nêu hậu quả | Hộp "Chuyển dự án sang "Hoàn thành"?" liệt kê hậu quả, nút Quay lại / Chuyển sang "Hoàn thành"; xong có toast | ĐẠT | mgr-12-H7-xac-nhan-dong-du-an.png |
| Manager | H5(b) | Các tab cấu hình khi dự án đã đóng | Khóa sửa cấu hình, có lý do | Có dải khóa ở Thành viên, Cột Kanban, Luật chuyển, Nhãn; ô tích Luật chuyển bị vô hiệu | ĐẠT | mgr-13-H5-*.png |
| Manager | H5(b) | Sửa thông tin dự án khi đã đóng | Chỉ còn đổi trạng thái để mở lại | Tên, mô tả, ngày bắt đầu/kết thúc bị vô hiệu, chỉ ô trạng thái sửa được, có câu giải thích; chọn trạng thái mở thì các ô mở lại | ĐẠT | mgr-14-H5-sua-thong-tin-khi-dong.png |
| Manager | K1(a)/H6(b) | Mở chi tiết việc khi dự án đã đóng | Nút ghi bị khóa ngay khi mở, bình luận vẫn dùng được | Chỉ còn "Log giờ" (vô hiệu), "Gửi bình luận", "Đóng"; hai dải khóa nêu lý do và cách mở lại | ĐẠT | mgr-15-K1-H6-chi-tiet-viec-khi-du-an-dong.png |
| Manager | H6(b)/H8(a) | Gửi bình luận khi dự án đã đóng | Gửi được; không có sửa/xóa bình luận | Toast "Đã gửi bình luận"; bình luận không có nút sửa/xóa | ĐẠT | mgr-16-H6-H8-binh-luan-khi-dong.png |
| Manager | H4(b) | Mở lại dự án → Đang tiến hành | Hỏi lại trước khi mở | Hộp "Mở lại dự án sang "Đang tiến hành"?" có giải thích; sau khi mở, các nút trong chi tiết việc hiện lại | ĐẠT | mgr-17-H4-xac-nhan-mo-lai.png, mgr-18-H4-sau-mo-lai-mo-khoa.png |
| Manager | Nghiệm thu | Nghiệm thu AUTO-Việc cha 1 (việc con chưa xong) | Cho nghiệm thu, chỉ nhắc | Việc sang cột Hoàn thành | ĐẠT | mgr-19-nghiem-thu.png |
| Manager | H7(b) | Đổi trạng thái dự án → Đã hủy | Hỏi lại và nêu hậu quả | Cùng nội dung hậu quả, nút Chuyển sang "Đã hủy"; có toast | ĐẠT | mgr-20-H7-xac-nhan-huy-du-an.png |
| Member | H1(b) | Log 20h rồi thêm 5h cùng ngày 17/12 | Backend chặn khi tổng vượt 24h/ngày | Bị chặn với câu "Tổng giờ bạn đã log trong ngày này sẽ vượt 24 giờ…"; log 4h (tổng 24h) thì lưu được | ĐẠT | mem-01-H1-vuot-24h-ngay.png |
| Member | K1(a)/H6(b) | Mở AUTO-Việc cha 1 từ "Công việc của tôi" khi dự án đã đóng | Khóa Log giờ, khóa xóa log, bình luận vẫn dùng được | "Log giờ", hai nút "Xóa log giờ của Phạm Thu Trang ngày 17/12/2026" đều vô hiệu; có "Gửi bình luận"; có hai dải khóa | ĐẠT | mem-02-cong-viec-cua-toi.png, mem-03-K1-H6-tu-cong-viec-cua-toi.png |
| Member | H6(b) | Gửi bình luận khi dự án đã đóng | Gửi được | Gửi được | ĐẠT | mem-04-H6-binh-luan-member-khi-dong.png |
| CEO | GV5(a) | Mở Dashboard toàn công ty | Có khoảng ngày, chỉ xem | Có khối "Màn hình này chỉ để theo dõi" và ô Từ ngày / Đến ngày, không có nút thao tác | ĐẠT | ceo-01-GV5-dashboard-cong-ty.png |
| CEO | GV5(a) | Lọc 15–31/12 | Số liệu đổi theo khoảng, có nút bỏ lọc | Tuân thủ 40,5% → 79,2%, tiến độ 190/431 → 156/156 SP; có "Xóa bộ lọc ngày" | ĐẠT | ceo-02-GV5-loc-ngay-15-31-12.png |
| CEO | GV5(a) | Từ ngày sau Đến ngày | Báo lỗi rõ | "Ngày bắt đầu phải trước hoặc bằng ngày kết thúc. Chọn lại một trong hai ngày." | ĐẠT | ceo-03-GV5-tu-ngay-sau-den-ngay.png |
| Admin | S1(a) | Mở Cấu hình → số giờ cho 1 SP | Nói rõ hệ số mới chỉ áp dụng cho việc đặt SP sau khi đổi | Có câu "Đổi hệ số chỉ áp dụng cho công việc đặt Story Point sau đó." Ô và nút Lưu bị khóa vì còn 15 dự án chạy dở, đúng quyết định 2026-12-16 ở `docs/decisions.md:88`. Hộp hỏi lại khi lưu chưa thử được vì dữ liệu mẫu luôn có dự án chạy dở | ĐẠT (một phần) | adm-01-S1-cai-dat-story-point.png |
| Admin | S2(a) | Sửa Lê Minh Khoa: Quản lý dự án → Thành viên, dừng ở hộp xác nhận | Hạ vai trò thì nút xác nhận màu đỏ, nêu ảnh hưởng | Hộp nêu "đang ở 10 dự án còn hoạt động" kèm tên các dự án phụ trách; nút "Đổi vai trò" chữ và viền màu `bad`. Đã bấm Quay lại; khi thử đã chặn mọi request ghi `/users/` ở mức mạng; vai trò không đổi | ĐẠT | adm-02-S2-ha-vai-tro-mau-do.png |
| Admin | S2(a) | Đổi vai trò người không ở dự án nào | Theo thiết kế 16/12: lưu thẳng, không hỏi | AUTO-Manager Một bị lưu thẳng thành Thành viên. Đúng thiết kế, nhưng do tôi thử nhầm; đã đổi lại thành Quản lý dự án ngay | ĐẠT | adm-02-S2-menu-*.png |

### LỖI đợt 2

**LỖI 4 — Báo cáo dự án: lọc theo ngày ra rỗng nhưng câu báo nói "Dự án chưa có công việc"**
- Mô tả: Dự án có việc cha, chỉ là không việc nào Done trong khoảng ngày đang lọc. Trạng thái rỗng vẫn hiện "Dự án chưa có công việc / Báo cáo được tính khi dự án có công việc cha", dễ hiểu nhầm. Đúng ra phải nói không có việc hoàn thành trong khoảng ngày này và gợi ý đổi khoảng hoặc xóa bộ lọc.
- Tái hiện: Manager mở AUTO-DOT2 → Báo cáo → Từ ngày 01/12, Đến ngày 10/12.
- File nghi ngờ: trạng thái rỗng của báo cáo dự án trong `frontend/src/features/reports/` (chưa xét trường hợp đang lọc ngày). Chưa mở code để xác nhận.

**LỖI 5 — Gợi ý người nhận: lý do ghi "2283 phút" thô**
- Mô tả: Câu lý do xếp hạng viết "đã ghi 2283 phút tuần này". Số không có dấu chấm nghìn, lại dùng phút trong khi chỗ khác hiện giờ ("38,1h"). Câu này do backend sinh ra.
- Tái hiện: Manager mở một việc chưa giao → "Gợi ý người nhận".
- File nghi ngờ: chỗ dựng chuỗi lý do xếp hạng ở backend (`backend/internal/application/` phần AI/xếp hạng ứng viên). Chưa mở code để xác nhận.

### Ghi chú đợt 2 (không tính là LỖI)
- Dự án đã đóng: nút Nghiệm thu, Từ chối, Sửa bị ẩn hẳn chứ không vô hiệu kèm lý do. Lý do đã nằm ở dải khóa nên dùng được; ghi vào "Cần anh quyết" để anh chọn.
- Dự án ở "Hoàn thành" thì ô trạng thái không có "Đã hủy" → "Cần anh quyết".
- CEO bấm lối tắt "Thêm nhân sự" thì vào /admin/users và thấy nút "Thêm nhân sự", "Sửa". Quyền khóa/mở đã có ở quyết định B2 12/12; quyền thêm/sửa → "Cần anh quyết".
- Dọn dữ liệu đợt 2:
  - AUTO-DOT2 để ở "Đã hủy" (app không có nút xóa dự án), có 2 bình luận AUTO và 24h log của Phạm Thu Trang ngày 17/12.
  - AUTO-Manager Một đã về đúng vai trò "Quản lý dự án", vẫn khóa.
  - 4 tài khoản mẫu không bị đổi.
