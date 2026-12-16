# Báo cáo phiên tự chạy 16/12/2026 — validation và hộp xác nhận

Anh đọc file này trước khi kiểm tay. Chi tiết từng mục nằm ở `audit-validation-role-khac.md` và `ket-qua-test-giao-dien-2026-12-16.md`. Đường dẫn rút gọn: `BE/` = `backend/internal/`, `FE/` = `frontend/src/`.

## 1. Tóm tắt

Có hai nhánh. Nhánh sau được tạo tiếp từ nhánh trước, nên **anh chốt theo thứ tự**:
1. `fix/validation-admin` (vòng C1 backend, C2 frontend cho Admin).
2. `fix/validation-role-khac` (Manager, Member, CEO, trả lời giảng viên, test giao diện).

`git log --oneline release/v1..fix/validation-role-khac` (lúc viết báo cáo, chưa tính commit của vòng R5 này):

```
cfb1a3f test(ui): kết quả test giao diện tự động 16/12
bbd151d docs(review): trả lời 12 nhận xét giảng viên; deploy chỉ chạy từ main
4ae98ef fix: validation và hộp xác nhận cho CEO
3a52cea fix: validation và hộp xác nhận cho Member
067182d fix(ui): validation và hộp xác nhận cho Manager
1c83a4a fix(api): validation thao tác của Manager
cc28c6d docs(review): rà validation thao tác Manager, Member, CEO
e6f5efa feat(admin): validation frontend — giới hạn tên, xóa báo trước, hộp xác nhận [CF-01][CF-02][CF-06][CF-12]
e5774c2 feat(admin): validation backend — API ảnh hưởng, NFC, câu lỗi, khóa đổi Story Point [CF-01][CF-02]
a6fe437 chore(scripts): script tự chạy validation (role-run.sh) và prompt C1, C2
```

Ba commit cuối danh sách (`a6fe437`, `e5774c2`, `e6f5efa`) thuộc `fix/validation-admin`.

## 2. Mỗi vòng đã làm gì

| Vòng | Nội dung | Kết quả trong audit |
| --- | --- | --- |
| C1 | Admin backend: API ảnh hưởng (dự án phụ trách, số việc chưa xong) trước khi đổi vai trò/khóa, chuẩn hóa NFC tên, câu lỗi "vì sao + làm gì", khóa đổi giờ Story Point khi còn dự án chạy dở | Xem entry `2026-12-16-03-validation-admin.md` |
| C2 | Admin frontend: tên tối đa 100 ký tự, hộp xóa khóa sẵn kèm lý do, hỏi khi đổi vai trò/khóa/tắt AI/đổi giờ SP, hỏi "Bỏ thay đổi chưa lưu?" | Như trên |
| R0 | Chỉ rà Manager, Member, CEO, chia việc r1–r4 | 55 dòng, 4 dòng HOI, mục "Cần anh quyết" |
| r1 | Manager backend: NFC tên dự án/cột/tiêu đề việc, API thành viên trả số việc, câu lỗi 12 mã | 15 ✅, 1 dòng đạt sẵn |
| r2 | Manager frontend: khóa nút gỡ thành viên còn việc, khóa thao tác khi dự án đã đóng, chuẩn hóa tên, chuyển `useDiscardGuard` lên shared, hỏi bỏ thay đổi ở 5 form, "Quá hạn N ngày" ở bảng | 11 ✅, 1 ❌ (hộp thêm thành viên: mỗi lần chọn là lưu ngay, không có gì "chưa lưu"), 2 để sau (H2, H7), 5 dòng đạt sẵn |
| r3 | Member: ô ngày log giờ có `min` = ngày tạo việc, API `time-log-window` để khóa trước nút Log giờ/Xóa sau 24 giờ, hỏi bỏ thay đổi ở hộp log giờ và hộp lý do mở lại, câu lỗi 5 mã | 9 ✅, 2 để sau (H1, H6), 4 dòng đạt sẵn |
| r4 | CEO: chỉ kiểm lại | 5 dòng đạt, không có việc phải sửa |
| GV | Trả lời 12 nhận xét giảng viên, `deploy.yml` chỉ chạy từ main | Xem mục 4 |
| UI | Test giao diện thật bằng trình duyệt tự động | Xem mục 3 |

Tổng Manager/Member/CEO: **35 ✅, 1 ❌ (có lý do), 4 để sau chờ anh quyết.**

## 3. Kết quả test giao diện (`ket-qua-test-giao-dien-2026-12-16.md`)

75 dòng kiểm tra: **70 ĐẠT, 3 LỖI**, 2 dòng chưa có nguyên tắc để chấm (đổi dự án sang Hoàn thành/Đã hủy không hỏi lại → H7). Ba LỖI **chưa sửa**:
- **LỖI 1:** tab Thành viên không cập nhật số việc sau khi giao việc. Nút "Bỏ khỏi dự án" vẫn bật cho tới khi tải lại trang (backend vẫn chặn). Nghi ở `FE/features/tasks/api/queries.ts` (`afterTaskWrite` không làm mới danh sách thành viên).
- **LỖI 2:** xóa cột "Hoàn thành" duy nhất của nhóm done không bị khóa trước, chỉ báo lỗi sau khi gọi backend. Nghi ở `FE/features/projects/components/ColumnsPanel.tsx` (`removeHint`).
- **LỖI 3:** Kanban ở 1024px: chồng avatar người đang xem bị cắt ở mép phải, chip nhãn "Thiết kế" xuống 2 dòng làm thẻ cao hơn.

Dữ liệu thử: dự án AUTO-DA1 đã chuyển sang "Đã hủy", hai tài khoản AUTO-Manager Một, AUTO-Member Một đã bị khóa.

**Nhắc anh:** mật khẩu 4 tài khoản mẫu (`admin@`, `manager@`, `member@`, `ceo@worktrack.local`) đã được script đặt lại. Mật khẩu mới ở `.ai-log/role-run/<thời gian>/seed.txt`, bản mới nhất hiện là `.ai-log/role-run/20261216-2320/seed.txt`.

## 4. Giảng viên

**7 mục kiểm lại (Phần C audit):** 6 Đạt; mục 5 (Quá hạn N ngày) lúc R0 đạt một phần vì bảng danh sách chưa hiện N ngày, r2 đã sửa (`TaskTable.tsx`), test UI xác nhận bảng hiện "Quá hạn". Mục 3 (tên cột trùng) đã thêm NFC ở r1.

**12 nhận xét (`tra-loi-nhan-xet-gv.md`):**
- Đã xong (8): 1, 2, 3, 4, 6, 8 (còn lỗ hổng báo cáo ở H-GV8), 9 (sửa 13/12), 11 (sửa hôm nay: `deploy.yml` chỉ chạy từ main).
- Cần anh quyết (3): 5 (SP qua 2 sprint, H-GV5), 7 (đổi người giữa chừng, H-GV7), 10 (AI với 50+ người, H-GV10). Mục 8 thêm H-GV8.
- Anh tự làm (1): 12 (deploy có domain): thuê VPS, trỏ domain, điền secret GitHub và `deploy/.env`, rồi gộp `release/v1` lên `main` (`./scripts/fix.sh len-main`).

## 5. Cần anh quyết

Chép từ `audit-validation-role-khac.md`. Đề xuất của em ở cuối mỗi dòng.

| Mã | Vai trò, màn | Tình huống | Em đề xuất |
| --- | --- | --- | --- |
| — | Admin, Cấu hình › Story Point | Câu giới thiệu nói "chỉ áp dụng cho việc đặt SP sau đó", câu hộp xác nhận nói "mọi việc và báo cáo sẽ tính lại". Hai câu ngược nhau | (a) sửa câu hộp xác nhận cho khớp code |
| — | Admin, Nhân sự › Sửa | Thứ bậc để tô đỏ khi "hạ quyền": Admin > Manager > Member = CEO | (a) giữ |
| H1 | Member, Log time | Tổng log một ngày vượt 24 giờ vẫn được | (b) backend chặn |
| H2 | Manager, Form công việc | Đặt hạn chót đã qua vẫn được | (c) chỉ cảnh báo |
| H3 | Manager, Member, Việc con/công việc | Hạn việc con sau hạn cha, hoặc sau ngày kết thúc dự án | (c) cảnh báo ở giao diện |
| H4 | Manager, Dự án | Luật đổi trạng thái dự án (mở lại dự án đã đóng) | (b) cho mở lại, có hỏi lại |
| H5 | Manager, Cấu hình dự án | Sửa thông tin, cột, thành viên, WIP, luật chuyển khi dự án đã đóng | (b) chặn, trừ đổi trạng thái |
| H6 | Member, Manager | Log giờ, bình luận, nghiệm thu khi dự án đã đóng | (b) chặn log và nghiệm thu, vẫn cho bình luận |
| H7 | Manager, Form dự án | Đổi sang Hoàn thành/Đã hủy không hỏi lại | (c) hỏi lại, nêu số việc chưa xong |
| H8 | Member | Không có sửa/xóa bình luận, sửa log giờ | (a) giữ, ngoài Lõi |
| H9 | Manager, Kanban › WIP | 0/21/-3 báo bằng bong bóng trình duyệt; ô WIP vẫn hiện khi dự án đóng | (c) câu lỗi của app + khóa ô khi dự án đóng |
| — | Kỹ thuật | Hai file cũ `FE/features/admin/hooks/useDiscardGuard.ts`, `FE/features/admin/components/DiscardButtons.tsx` không còn ai dùng | (a) anh xóa |
| — | Manager, Member, Công việc của tôi | Chi tiết việc mở từ đây chưa khóa nút khi dự án đã đóng (DTO thiếu trạng thái dự án) | (a) thêm `projectStatus` vào DTO |
| H-GV5 | Manager, CEO, Báo cáo | SP khi việc nằm ở 2 sprint | (a) không thêm sprint, lọc báo cáo theo ngày Done |
| H-GV7 | Manager, Báo cáo | Đổi người giữa chừng, tính SP cho lương; việc Done vẫn đổi được người nhận | (b) chia SP theo phút đã log + khóa người nhận sau Done |
| H-GV8 | Manager, CEO, Báo cáo tuân thủ | Gia hạn làm mất dấu trễ; việc Done vẫn gia hạn được | (b) lưu hạn gốc + (d) khóa đổi hạn sau Done |
| H-GV10 | Manager, Trợ lý AI | Dự án 50+ người, prompt gửi toàn bộ ứng viên | (b) lọc trước, gửi tối đa 15 người, anh chốt N |

Ba LỖI ở mục 3 là lỗi chức năng/bố cục, không cần quyết nghiệp vụ. Anh muốn em sửa thì mở nhánh `fix/*` riêng.

## 6. Kiểm tra tay tối nay

**Trước khi kiểm:** dừng rồi chạy lại `make dev-local` (backend đã đổi: API ảnh hưởng, API thành viên, API `time-log-window`, câu lỗi). Đăng nhập bằng mật khẩu trong `seed.txt` mới nhất. Đừng đổi trạng thái dự án mẫu; cần thử dự án đã đóng thì tạo dự án thử mới.

### Admin (`admin@worktrack.local`) — C1, C2
1. Nhân sự › Chức danh › Thêm: nhập tên 101 ký tự → thấy "Tên tối đa 100 ký tự."; gõ dở rồi bấm Hủy → hỏi "Bỏ thay đổi chưa lưu?".
2. Chức danh đang gán cho nhiều người › Xóa → nút Xóa khóa, có lý do. Làm tương tự với kỹ năng Go.
3. Phòng ban › Xóa "Khối Kỹ thuật" → khóa vì còn phòng con; xóa "Nhóm Backend" → khóa vì còn nhân sự.
4. Tạo phòng ban trùng tên dưới một nhánh khác → được tạo (xóa lại sau). Trùng ở cùng cấp → bị chặn.
5. Kỹ năng › tạo "  go  " (viết thường, thừa khoảng trắng) → báo trùng, câu có "không phân biệt hoa thường".
6. Danh sách nhân sự › sửa một Member đang ở dự án hoạt động, đổi vai trò → hộp hỏi lại nêu dự án. Người không ở dự án nào → không hỏi.
7. Mở hộp Khóa cho `manager@` → thấy tên dự án đang phụ trách. Mở hộp Khóa cho `member@` → thấy "đang có N việc chưa xong". **Bấm Hủy, không khóa.**
8. Cấu hình › Story Point → ô và nút Lưu khóa, câu "Đang có N dự án chạy dở…".
9. Cấu hình › Trợ lý AI → tắt → hỏi lại; bấm Hủy thì vẫn bật. Nhập timeout 30 → "Nhập số nguyên từ 5 đến 29."
10. Tạo nhân sự với email trùng, viết hoa và thêm khoảng trắng → báo email đã có tài khoản.

### Manager (`manager@worktrack.local`) — r1, r2
1. Sidebar: Trang của tôi, Dự án, Công việc của tôi, Báo cáo hiệu suất. Mục đang mở được tô nổi bật, không còn tiêu đề nhóm.
2. Dự án › Tạo: tên "  Dự   án   thử  " → lưu thành "Dự án thử". Tạo lại "dự án thử" → câu "Tên dự án đã được dùng (không phân biệt hoa thường, tính cả dự án đã hoàn thành hoặc đã hủy). Hãy đặt tên khác." Gõ dở rồi Hủy → hỏi bỏ thay đổi.
3. Vào Dự án thử › Cột Kanban: thêm cột trùng tên (khác hoa thường) → câu lỗi mới. Gõ dở rồi Hủy → hỏi.
4. Tab Thành viên: thêm `member@`, giao cho người này một việc, **tải lại trang (F5, vì LỖI 1)** → nút "Bỏ khỏi dự án" khóa, nêu số việc.
5. Tab Cột Kanban: xóa cột Hoàn thành duy nhất → **hiện chưa khóa trước (LỖI 2)**, sau khi bấm phải thấy câu lỗi nói vì sao và hướng dẫn giữ ít nhất một cột thuộc nhóm hoàn thành.
6. Tạo việc: tiêu đề toàn khoảng trắng → báo lỗi; gõ dở rồi Hủy → hỏi. Tab Công việc: việc quá hạn hiện "Quá hạn N ngày".
7. Kéo một việc sang Chờ nghiệm thu, mở việc › Từ chối: gõ lý do rồi Esc → hỏi bỏ thay đổi.
8. Kéo một việc từ Hoàn thành về Đang làm → hộp lý do mở lại; gõ dở rồi Esc → hỏi.
9. Sửa Dự án thử sang "Hoàn thành" (lưu ngay, chưa hỏi — H7). Mở Kanban → không có "+", không kéo được, có câu lý do. Mở một việc → chỉ còn Log giờ, Gửi bình luận, Đóng. Ô WIP vẫn hiện (H9).
10. Thu cửa sổ về 1024px, mở Kanban dự án mẫu: cột cuộn ngang, hộp thoại không vượt màn hình. Avatar bị cắt và chip nhãn xuống dòng là LỖI 3 đã biết.

### Member (`member@worktrack.local`) — r3
1. Sidebar: Trang của tôi, Dự án, Công việc của tôi.
2. Mở việc của mình › Log giờ: ô ngày không cho chọn trước ngày tạo việc, có gợi ý dưới ô. Gõ dở rồi Hủy → hỏi.
3. Số giờ -1, 0, 24,1, "abc"; ghi chú 501 ký tự → đều báo lỗi.
4. Mở một việc đã Done hơn 24 giờ (dữ liệu mẫu) → nút Log giờ và Xóa log bị khóa, có câu lý do.
5. Kéo việc vượt WIP → câu lỗi nói vì sao và gợi ý hoàn thành hoặc chuyển bớt việc đang làm trước.
6. Kéo sang Hoàn thành → bị chặn, thẻ ở nguyên chỗ. Tab Cột Kanban, Luật chuyển → chỉ xem, có câu lý do.

### CEO (`ceo@worktrack.local`) — r4
1. Sidebar: Trang của tôi, Dự án, Dashboard, Nhân sự, Cấu hình; không có Công việc của tôi.
2. Nhân sự › sửa chính mình → ô Vai trò khóa, "Bạn không thể tự đổi vai trò của mình."; "Thao tác khác" của chính mình không có Khóa.
3. Dashboard → không có nút ghi. Mở Kanban một dự án → chỉ xem, có câu lý do. Mở một việc → chỉ có Đóng, không có Log giờ.

## 7. Nhắc

- Mục **"Phần tôi đã sửa / hoàn thiện"** trong hai entry nhật ký AI (`docs/ai-log/entries/2026-12-16-03-validation-admin.md`, `2026-12-16-04-validation-role-khac.md`) là phần anh viết trước khi chốt. Em không đụng vào.
- Chốt theo thứ tự `fix/validation-admin` rồi tới `fix/validation-role-khac` (`./scripts/fix.sh chot`). `len-main` do anh tự chạy.
