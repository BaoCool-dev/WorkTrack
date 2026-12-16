# Báo cáo phiên tự chạy 16/12/2026 — validation và hộp xác nhận

## Đợt 2 — các quyết định anh chốt 23:30

Phần này tổng kết đợt 2. Các mục 1–7 bên dưới là đợt 1, em giữ nguyên.

### Trước khi kiểm tay

Đợt 2 có **2 migration mới**:
- `20261216212923_add_project_status_to_task_view.sql`
- `20261216213358_task_original_due_date.sql`

Anh chạy theo thứ tự:
1. `make migrate-up`
2. Tắt rồi chạy lại `make dev-local`. Nếu không chạy lại thì API cũ chưa đọc được cột mới.

Mật khẩu các tài khoản mẫu ở `.ai-log/role-run/20261216-2331-dot2/seed.txt` (file không commit). Em không chép mật khẩu vào đây.

### Commit của đợt 2

Mới nhất ở trên cùng:

| Commit | Nội dung |
| --- | --- |
| `e0b2752` | test(ui): kết quả test giao diện đợt 2 |
| `e3f12eb` | feat(ui): giao diện cho các quyết định validation đợt 2 (vòng D3) |
| `502d830` | feat(api): hạn gốc và số lần gia hạn, lọc báo cáo theo ngày, SP ghi nhận theo giờ log, xếp hạng ứng viên AI (vòng D2) |
| `d0c5cc1` | fix(api): khóa thao tác khi dự án đã đóng, giới hạn 24 giờ log/ngày, khóa người nhận và hạn sau Done (vòng D1) |
| `c691dec` | chore(ui): xóa bản trùng `useDiscardGuard`, `DiscardButtons` ở `features/admin` |

### Mỗi quyết định nằm ở đâu

| Mã | Anh chốt | Backend | Giao diện |
| --- | --- | --- | --- |
| S1 | (a) đổi hệ số SP chỉ áp dụng cho việc đặt SP sau đó; sửa câu hộp xác nhận | — | `e3f12eb` |
| S2 | (a) thứ bậc Admin > Manager > Member = CEO, hạ quyền thì nút xác nhận màu đỏ | — | `e3f12eb` |
| H1 | (b) tối đa 24 giờ log/người/ngày, 422 `TIME_LOG_DAILY_LIMIT` | `d0c5cc1` (advisory lock khi ghi) | `e3f12eb` |
| H2 | (c) chỉ cảnh báo | — | `e3f12eb` |
| H3 | (c) cảnh báo hạn việc sau ngày kết thúc dự án | — | `e3f12eb` |
| H4 | (b) xác nhận khi mở lại dự án | — | `e3f12eb` |
| H5, H6 | (b) dự án đã đóng thì khóa thao tác, 422 `PROJECT_CLOSED`; bình luận vẫn được | `d0c5cc1` | `e3f12eb` |
| H7 | (c) xác nhận khi đóng dự án | — | `e3f12eb` |
| K1 | (a) thêm `projectStatus` vào việc | `d0c5cc1`, migration `…212923` | `e3f12eb` |
| GV5 | (a) lọc `from`/`to` theo ngày Done, 422 `PERIOD_INVALID` | `502d830` | `e3f12eb` |
| GV7 | (d) khóa người nhận sau Done (`TASK_ASSIGNEE_LOCKED`); (b) "SP được ghi nhận" chia theo tỷ lệ phút log | (d) `d0c5cc1`, (b) `502d830` | `e3f12eb` |
| GV8 | (d) khóa hạn sau Done (`TASK_DUE_DATE_LOCKED`); (b) `original_due_date` + `extension_count`, cột "Đúng hạn theo hạn gốc" | (d) `d0c5cc1`, (b) `502d830` + migration `…213358` | `e3f12eb` |
| GV10 | (b) `domain.RankCandidates`, N = 15, Gemini lỗi thì trả Top 3 theo xếp hạng | `502d830` | `e3f12eb` |

Nếu cần đường dẫn file của từng mục, xem bảng "Cần anh quyết" ở `audit-validation-role-khac.md`. Câu trả lời cho giảng viên về GV5, GV7, GV8 và GV10 đã cập nhật ở `tra-loi-nhan-xet-gv.md`.

### Kết quả test giao diện đợt 2

Chi tiết ở `ket-qua-test-giao-dien-2026-12-16.md`, mục đợt 2.

Có **27 dòng test**:
- **24 ĐẠT**. Trong đó S1 chỉ đạt một phần.
- **1 "—"**: H3 phần việc con/cha không áp dụng, vì việc con không có hạn.
- **2 LỖI**:
  - **LỖI 4**: Báo cáo dự án lọc khoảng ngày không có việc Done nào thì hiện "Dự án chưa có công việc". Câu này sai nghĩa vì dự án vẫn có việc, chỉ là kỳ đó không có việc Done. Tái hiện: Manager → AUTO-DOT2 → Báo cáo → chọn 01/12–10/12. Nghi chỗ chọn trạng thái rỗng ở `FE/features/reports/`.
  - **LỖI 5**: Lý do xếp hạng của GV10 hiện thô "2283 phút" thay vì đổi ra giờ. Chuỗi này do backend ghép.

Ghi chú khác, không tính là lỗi:
- Dự án đã đóng thì nút Nghiệm thu, Từ chối, Sửa bị **ẩn**, không hiện dạng vô hiệu kèm lý do.
- Dự án ở trạng thái "Hoàn thành" không có lựa chọn "Đã hủy".
- CEO vẫn thấy nút Thêm/Sửa ở trang nhân sự.

Dữ liệu test còn lại:
- Dự án AUTO-DOT2 đang ở "Đã hủy", còn 24 giờ log của Phạm Thu Trang ngày 17/12.
- Tài khoản AUTO-Manager Một đã trả về vai trò "Quản lý dự án" nhưng vẫn đang bị khóa.
- 4 tài khoản mẫu không bị đổi.

### Chưa làm được và lý do

| Mục | Lý do |
| --- | --- |
| Sửa LỖI 4, LỖI 5 | Vòng TK chỉ tổng kết, không sửa code. Cách hiển thị LỖI 5 (giờ hay phút, làm tròn ra sao) là lựa chọn UX, em ghi ở `UI2-4` |
| H3 phần việc con/cha | Việc con không có hạn nên không có gì để so. Ghi ở `UI2-1` |
| Hộp xác nhận S1 trên app thật | Dữ liệu mẫu luôn có dự án đang chạy, nên ô "giờ cho 1 SP" bị khóa B1 (409 `SETTING_PROJECTS_RUNNING`) chặn trước. Ghi ở `UI2-3` |
| GV10 phần dự phòng trên app thật | Adapter AI giả luôn trả lời, nên không làm Gemini lỗi được. Phần này mới kiểm bằng unit test (`AiAssistant.test.tsx:375`) |
| CEO thấy nút Thêm/Sửa ở trang nhân sự | Cần anh quyết, ghi ở `UI2-2` |
| H9 (ô WIP dùng bong bóng lỗi của trình duyệt), LỖI 1–3 của đợt 1 | Không nằm trong các quyết định đợt 2 |
| D2-1..3, D3-1..7, UI2-1..4 | Đang chờ anh quyết trong `audit-validation-role-khac.md` mục "Cần anh quyết" |

### Kiểm tra tay sáng mai

Trước khi bắt đầu, anh chạy `make migrate-up` rồi chạy lại `make dev-local`. Đăng nhập bằng tài khoản trong `seed.txt` ở trên.

Với các bước đóng hoặc hủy dự án, anh nên tạo một dự án thử riêng. Đừng đóng dự án mẫu.

**Admin**
1. Nhân sự → Sửa một tài khoản Manager → đổi vai trò sang CEO → Lưu. Phải hiện hộp xác nhận với nút màu đỏ, vì đây là hạ quyền theo thứ bậc Admin > Manager > Member = CEO (S2). Bấm Hủy thì vai trò giữ nguyên.
2. Cấu hình › Story Point:
   - Khi còn dự án đang chạy, ô "giờ cho 1 SP" bị khóa kèm lý do (B1). Hộp xác nhận S1 vì thế chưa kiểm được trên dữ liệu mẫu (`UI2-3`).
   - Nếu anh muốn xem hộp S1, cần một CSDL không có dự án đang chạy. Khi đó hộp phải ghi "Số mới chỉ áp dụng cho công việc đặt Story Point sau khi đổi…".

**Manager**
1. Mở một dự án → Tạo việc → đặt hạn sau ngày kết thúc dự án. Phải hiện cảnh báo màu vàng nhưng vẫn lưu được (H3). Làm tương tự với cảnh báo H2.
2. Sửa một việc có hạn → đổi hạn sang ngày khác → nhập lý do → Lưu. Báo cáo dự án phải có cột "Số lần gia hạn" tăng 1 (GV8).
3. Mở một việc đã Done → Sửa. Ô người nhận và ô hạn bị khóa, có dòng lý do bên cạnh (GV7d, GV8d).
4. Báo cáo dự án:
   - Có cột "SP được ghi nhận" và "Đúng hạn theo hạn gốc".
   - Chọn "Từ ngày" lớn hơn "Đến ngày" thì phải hiện lỗi dưới ô "Đến ngày" (GV5).
   - Chọn một kỳ không có việc Done. Hiện tại sẽ thấy "Dự án chưa có công việc" (LỖI 4).
5. Một việc → Gợi ý nhân sự bằng AI. Phải có Top 3 kèm lý do. Lý do còn hiện phút thô (LỖI 5).
6. Tạo dự án thử → Đóng dự án. Phải hiện hộp xác nhận (H7). Sau khi đóng:
   - Kanban không kéo được, không tạo việc, không log giờ được (H5, H6).
   - Bình luận vẫn gửi được.
   - Thẻ việc có trạng thái dự án (K1).
7. Mở lại dự án thử. Phải hiện hộp xác nhận (H4).

**Member**
1. Log time → ghi tổng hơn 24 giờ trong một ngày, ví dụ 20 giờ rồi thêm 5 giờ. Lần sau phải bị chặn với câu báo vượt 24 giờ/ngày (H1).
2. Công việc của tôi → mở một việc thuộc dự án đã đóng. Các nút sửa, log giờ, chuyển cột bị khóa và có lý do (H5, K1). Bình luận vẫn gửi được.

**CEO**
1. Dashboard → chọn Từ ngày–Đến ngày. Số SP và số việc Done phải đổi theo kỳ (GV5).
2. Chọn "Từ" lớn hơn "Đến". Phải hiện lỗi dưới ô "Đến ngày", không gọi ra dữ liệu sai.
3. Kiểm tra Dashboard không có nút ghi nào.

---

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
