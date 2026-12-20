# Bàn giao WorkTrack — 20/12/2026 00:05

Dùng file này khi đổi tài khoản Claude: dán vào phiên mới hoặc chép vào repo `docs/review/chot-be/ban-giao-20-12.md`.

## 1. Trạng thái nhánh
- `release/v1` đã chốt và push: giao diện Kanban (bf7d15e), dọn file + script quét, KANBAN-2 (c3e48ad), DUAN-1 (748fc7b), VANHANH-1+3 (nếu anh đã chạy chot ở bước cuối).
- **Chưa lên main.** Trước khi lên main: vào VPS thêm `GEMINI_API_KEY` vào `deploy/.env` (GEMINI_MODEL để trống hoặc gemini-3.8-flash / 3.6-flash / 3.5-flash-lite), bật snapshot ổ đĩa hằng ngày trong Azure → VM → Backup.
- Đang làm: **QUYEN-1** trên nhánh `fix/dat-lai-mat-khau` (plan đã duyệt, xem mục 4).

## 2. Đã sửa trong đợt giao diện 19/12
- Thẻ Kanban 2 hàng (meta + avatar / nhãn tối đa 2 + "+N"), chip nhãn không gãy chữ, cột co giãn (5 cột vừa 1366–1440).
- Màu nhãn: 7 màu, **gán theo thứ tự** (nhãn chung trước, theo tên). Admin tự chọn màu = để sau.
- Bộ lọc người nhận gom vào nút "Người nhận ▾" có danh sách tích chọn; nhãn có chấm màu.
- Biểu đồ giờ: thanh ngang, tên đầy đủ, số "thực tế/dự kiến h", sắp giảm dần, 10 hàng + "Xem tất cả"; Dự kiến màu nhạt `#b9cbf5`.
- "Bắt đầu nhanh" sinh từ menu theo quyền (CEO có đủ Cấu hình).

## 3. Rà backend (lượt 20261219-2328)
Báo cáo: `docs/review/chot-be/20261219-2328/tong-hop.md`. Test đỏ gốc: `.ai-log/chot-be/20261219-2328/wt` (xóa sau khi xong QUYEN-1: `git worktree remove --force .ai-log/chot-be/20261219-2328/wt`).

| Mã | Trạng thái |
|---|---|
| KANBAN-2 người bị hạ vai trò vẫn kéo thẻ (kèm việc con, ghi giờ) | Đã sửa, đã chốt |
| DUAN-1 giao lại việc cha, việc con giữ người cũ | Đã sửa + migration 20261219170000, đã chốt |
| VANHANH-1+3 deploy kiểm key Gemini, sao lưu hỏng thì dừng | Đã sửa, chốt bước cuối |
| QUYEN-1 quên mật khẩu | Đang làm |
| DUAN-2 người có việc Done không gỡ khỏi dự án | Quyết định: giữ nguyên, ghi hạn chế |
| GIO-3 Dashboard tính quá hạn của dự án đã đóng | Quyết định: VẪN tính, giữ nguyên |
| 16 mục Trung bình (TBAI-1, KANBAN-3..4, GIO-1..2, DUAN-3..4, QUYEN-2..4, VANHANH-4..8) | Để sau 31/12 |
| Nâng Go 1.27.5 + golang.org/x/net v0.64.0 (govulncheck) | Nên làm, nhánh riêng |
| JWT_SECRET/AI_TIMEOUT chưa kiểm trong deploy.sh | Để sau 31/12 |

## 4. QUYEN-1 — plan đã duyệt
- Admin/CEO: Nhân sự → ⋯ → "Gửi link đặt lại mật khẩu" → xác nhận → email. Link 72 giờ, một lần; dùng lại cột token kích hoạt (pending = kích hoạt, active = đặt lại). Không migration.
- Mật khẩu cũ dùng được tới khi đặt mới. Đặt xong: thu hồi refresh token, xóa khóa 15 phút. Gửi lại hủy link cũ; khóa tài khoản hủy link.
- Quyền: Admin → Manager/Member; CEO → mọi người kể cả mình; tài khoản pending/disabled → 409.
- Đã chấp nhận: phiên cũ tắt chậm ≤ 15 phút; CEO duy nhất quên mật khẩu là hạn chế.
- Yêu cầu thêm: log không chứa token/link; token gắn đúng user; email có câu "Nếu bạn không yêu cầu, hãy báo quản trị viên".
- Lát 1: dùng link đặt lại. Lát 2: Admin gửi link + UI + tài liệu. Chot sau lát 2.

## 5. Quy tắc làm việc anh đã chốt
- Tuần này **chốt backend**: chỉ sửa backend khi lỗi Nghiêm trọng/Cao có test đỏ; còn lại chỉ sửa UI.
- Không để Claude trên web sửa code trên máy; đưa prompt cho Claude Code ở terminal.
- Plan trước, code sau (CLAUDE.md §7). Mỗi lỗi một nhánh `fix/`, không commit tự động.
- Lệnh commit: một `-m` tiêu đề và **một** `-m $'AI-Assisted: Claude Code (claude-opus-5-5)\nAI-Log: <entry>\nCo-Authored-By: ...'` (hook từ chối trailer tách nhiều -m). `git add` theo đúng đường dẫn, không `git add docs` cả thư mục.
- Sau khi sửa xong QUYEN-1: chạy lại một lượt rà (prompt 1 → 3 trong `prompt-ra-soat-be.md`) để chắc không có lỗi mới; dừng khi `SO_LOI_MOI_NGHIEM_TRONG_CAO=0`.

## 6. Việc tay còn lại
1. Thêm GEMINI_API_KEY trên VPS, bật snapshot Azure.
2. Thử khôi phục DB một lần (pg_dump → DB mới → pg_restore → app chạy).
3. Uptime check miễn phí cho `/healthz`.
4. Domain + HTTPS (chưa xong).
5. Bấm tay: DUAN-1 (giao lại việc cha rồi gỡ người cũ), KANBAN-2 (hạ Manager rồi kéo thẻ), sau `make migrate-up`.
