# Bàn giao tiến độ kiểm tra WorkTrack (cập nhật 16/12/2026)

> Vị trí trong repo: docs/review/kiem-tra/. Claude Code ở bất kỳ tài khoản nào: đọc file này trước khi làm. Khi xong một bước, cập nhật mục 2 (tiến độ) của file này trong cùng commit.

Dùng file này để một luồng/tài khoản/dự án Claude khác tiếp tục mà không cần lịch sử chat.
Các file đi kèm (cùng thư mục docs/review/kiem-tra/): bang-chot-pham-vi.md, nguyen-tac-giao-dien.md, doi-chieu-bao-cao-admin.md.
Kế hoạch gốc 6 buổi: Claude Doc "Kế hoạch kiểm tra WorkTrack theo tình huống thực tế" (chỉ tài khoản cũ mở được) — tóm tắt ở mục 3.

## 1. Cách làm việc
- Tiếng Việt, xưng em/anh; lệnh dán từng dòng, không kèm "#".
- Claude (luồng hướng dẫn) soạn prompt; anh Hậu chạy bằng Claude Code trên máy (~/projects/worktrack).
- Prompt cho Claude Code luôn kèm: không đọc file quá 80 dòng/lần, lệnh thêm 2>&1 | tail -30, chạy prettier/lint/tsc/test, không commit.
- Quy trình nhánh: ./scripts/fix.sh moi <ten> → làm → git commit (trailer AI-Assisted + AI-Log) → ./scripts/fix.sh chot → git push origin release/v1.
- Làm xong từng vai trò rồi mới sang vai trò khác. Chỗ code khác báo cáo: nêu cách làm + thời gian, anh quyết Làm / Sửa quyển / Mở rộng, ghi bang-chot-pham-vi.md.
- Nguyên tắc giao diện đã chốt ở Admin: hỏi anh trước khi áp dụng cho vai trò khác (nguyen-tac-giao-dien.md).
- Phiên Claude Code làm frontend: tắt MCP không dùng bằng /mcp (trước đó MCP chiếm 71k/150k gây autocompact thrashing); kiểm kiểu bằng npm run typecheck (npx tsc --noEmit không kiểm gì).

## 2. Tiến độ
- [x] Buổi 0: môi trường. Lỗi Postgres sập do collation macOS → đã tạo lại DB dev: createdb -O worktrack --template=template0 --encoding=UTF8 --lc-collate=C --lc-ctype=en_US.UTF-8 worktrack (nếu DB test worktrack_it_testcases cũng sập thì làm tương tự).
- [x] Admin A: đăng nhập, khóa 5 lần/15 phút, email không phân biệt hoa thường, F5 giữ phiên, URL không quyền.
- [~] Admin B: sửa giao diện quản trị trên nhánh fix/giao-dien-admin. Vòng 1–7a đã commit (1886f9d, 999fa4e, 4fa0191); Vòng 7b+7c (menu ⋯, gộp cột Phòng ban, kỹ năng 1 chip + popover, bảng co giãn 1280/1024, hàng lọc, Xóa lọc (N)) chờ commit. Nhật ký AI: docs/ai-log/entries/2026-12-15-01-giao-dien-admin.md. Chưa chốt (fix.sh chot) vì còn chỉnh.
- [x] Admin B2: trang cấu hình Trợ lý AI tối thiểu (Lõi CF-12, UC16) trên nhánh fix/cau-hinh-ai. Backend commit dbf6486 (bảng ai_setting, GET/PUT /api/v1/settings/ai, 409 AI_DISABLED, model theo từng lần gọi); frontend trang /admin/settings/ai, mục Cấu hình → Trợ lý AI cho Admin/CEO. Model: gemini-3.8-flash (mặc định), gemini-3.6-flash, gemini-3.5-flash-lite (2.5 đã legacy). GEMINI_MODEL/AI_TIMEOUT trong env chỉ là giá trị ban đầu. Nhật ký: docs/ai-log/entries/2026-12-16-01-cau-hinh-ai.md.
- [x] Sidebar nổi bật hơn (16/12) trên nhánh fix/sidebar-noi-bat: một danh sách phẳng, bỏ tiêu đề nhóm "Làm việc / Quản trị" cho mọi vai trò, phương án A (mục 40px, icon trong ô nền 28px), nguyên tắc N17. Anh đã xem bằng Admin; Manager, Member, CEO kiểm khi làm tới vai trò đó. Nhật ký: docs/ai-log/entries/2026-12-16-02-sidebar-noi-bat.md.
- [ ] Admin C (gộp với rà validation CRUD, nhánh fix/validation-admin): test 1.5–1.11 (phòng ban cha con & xóa bị chặn bởi FK RESTRICT, trùng tên hoa thường, tạo nhân viên + Mailpit, kích hoạt mật khẩu yếu/link dùng lại, Admin không gán CEO, khóa người đang online bị đẩy ra ngay nhờ refreshPrincipal đọc CSDL mỗi request).
- [ ] Admin D: chốt release/v1, push.
- [ ] Manager (CF-13 chu kỳ: đã chốt Làm 21/12, xem dòng CF-13 bên dưới), Member, CEO.
- [ ] Validation CRUD các role khác — nhánh fix/validation-role-khac, chờ anh kiểm tay và chốt.
- [ ] Đợt 2 validation (quyết định 23:30 16/12: S1, S2, H1–H7, K1, GV5, GV7, GV8, GV10) — commit d0c5cc1, 502d830, e3f12eb, e0b2752; test UI 24 ĐẠT / 2 LỖI (LỖI 4, 5). Chờ anh `make migrate-up` + kiểm tay theo `bao-cao-tu-chay-2026-12-16.md` mục "Đợt 2".
- [ ] Vòng D4 (17/12/2026, nhánh fix/validation-role-khac): Báo cáo dự án bỏ bảng từng việc; Báo cáo dự án và Dashboard công ty đổi sang biểu đồ tròn + cột (`shared/ui/charts`, tự dựng SVG); bỏ dòng chú thích cạnh tiêu đề ở Dự án, Công việc của tôi, Báo cáo, Dashboard công ty. Giữ các nút cùng chức năng. Chờ anh xem giao diện và chốt.
- [ ] A1 chuyển người phụ trách dự án (19/12/2026, nhánh fix/chuyen-phu-trach): API + hộp thoại "Chuyển dự án" trong menu ⋯ hàng Quản lý ở trang Nhân sự (Admin, CEO). Không migration. Chưa báo cho người nhận (bảng notification bắt buộc task_id). Chờ anh kiểm tay và chốt.
- [ ] Dữ liệu demo 150 nhân sự (19/12/2026, nhánh fix/seed-150-nhan-su, nhận xét GV số 10): `make seed-demo` tạo 150 người, dự án lớn 61 thành viên, tên dự án kiểu công ty phần mềm. Chờ anh kiểm Gợi ý nhân sự theo `ra-soat-gv/kich-ban-kiem-tay-gv.md` mục 10 và chốt.
- [~] CF-13 chu kỳ làm việc (21/12/2026, Lõi, UC13, YCCN-21, R07; thay quyết định GV5 a). Nhánh 1 `fix/cf13-chu-ky` (backend): migration `20261221085602_add_sprint` (đã `make migrate-up` trên DB dev), gói `application/sprint`, API `GET/POST /projects/{id}/sprints`, `POST .../sprints/{sid}/activate|close`, báo cáo dự án nhận `sprint_id`. Đã commit, PR #30 vào `release/v1`. Nhánh 2 `fix/cf13-giao-dien` (tạo từ nhánh 1): tab "Chu kỳ" ở chi tiết dự án, ô chọn chu kỳ ở Báo cáo (mặc định chu kỳ đang chạy, có "Toàn dự án"), 16 ca Vitest (CF13 + formatDateRange) — chưa commit. Nhật ký: docs/ai-log/entries/2026-12-21-01-cf13-chu-ky.md, docs/ai-log/entries/2026-12-21-02-cf13-giao-dien.md.
- [ ] Sửa quyển một lần ở cuối theo cột "Ghi vào quyển" của bảng chốt.

## 3. Tóm tắt kế hoạch 6 buổi (mỗi buổi: tình huống thực tế → lần theo code trang→API→service→domain→SQL → câu giảng viên hỏi)
1. Đăng nhập, tài khoản, tổ chức (Admin/CEO).
2. Dự án, thành viên, cột (tối đa 8, không xóa Done cuối, trùng tên), luật chuyển, WIP (Manager).
3. Công việc, Story Point, lùi hạn cần lý do, giao lại khi WIP đầy, nhận việc (2 người cùng nhận), nhãn dự án, AI phân rã/gợi ý, form Sửa không so version (điểm yếu đã biết: task.sql UpdateTask chỉ WHERE id).
4. Kanban: quyền kéo, Member không vào Done, WIP 2 người cùng kéo, mở lại Done cần lý do, 409 version, mất mạng, dự án đã đóng. Sợi chỉ: kanban/service.go Move → moveLocked → lockTask → checkRules → MoveColumn → logMove → Publish sau commit.
5. Việc con 1 cấp, bình luận/thông báo, log giờ (0/âm/tương lai/24h sau Done/người khác), nghiệm thu từ chối cần lý do, Công việc của tôi.
6. Báo cáo (tự tính tay so công thức domain/report.go), Dashboard CEO, nhật ký dự án, đóng dự án, đổi hệ số SP.
