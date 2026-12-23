---
title: nut huong dan
date: 2026-12-23
tool: Claude Code
model: claude-opus-5-5
surface: terminal
type: code
scope: CF-04, CF-10, CF-11, UC05
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
<!-- 1–2 câu: định làm gì, gắn mã yêu cầu nào -->
Theo góp ý khảo sát SUS vòng 1 (người mới cần hướng dẫn): thêm nút "?" mở/đóng hướng dẫn cho Kanban (CF-04, UC05), hộp AI phân rã, Dashboard công ty (CF-11) và Báo cáo hiệu suất (CF-10); thêm nút "Chỉ trên màn hình" tô sáng từng chỗ bằng driver.js 1.14.0 ở Kanban, Dashboard công ty, Báo cáo hiệu suất. Chỉ sửa frontend.

## Prompt đã dùng
<!-- Dán NGUYÊN VĂN prompt chính (lấy từ: python3 scripts/ai-log/ai_log.py prompts --since-last-ai-commit).
     Mỗi prompt một dòng bắt đầu bằng ">". Dài quá thì rút gọn và ghi [rút gọn]. Không dán secret. -->
> (23/12 17:39) Thêm nút "?" và phần chỉ từng bước ngay trên màn hình cho WorkTrack (React 19, TypeScript, Vite). Lý do: người dùng thử (khảo sát SUS vòng 1) góp ý cần hướng dẫn cho người mới. Đợt sửa giao diện S1–S5 ngay trước đó đã tạo shared/ui/GuidePanel.tsx; việc này làm nối tiếp nó, không viết lại. … ## Phần 2. Nút "?" Tạo nhánh feat/nut-huong-dan từ fix/chot-ui sau commit trên … ## G1. Nút "?" - Tạo shared/ui/GuideButton.tsx: nút tròn nhỏ "?", aria-label và tooltip "Hướng dẫn", có aria-expanded, vùng bấm tối thiểu 32px … ## G2. Nút "Chỉ trên màn hình" … Tạo shared/lib/startTour.ts bọc driver.js, là nơi duy nhất import thư viện … ## Phần 3. Tự thử trên trình duyệt, API thật, 1366×768 … [rút gọn]

## Nội dung AI tạo ra
<!-- Liệt kê theo file/phần: AI viết gì. Có thể kèm git diff --stat của commit AI. -->
- **Thư viện:** `driver.js` ghim `1.14.0` (MIT, không có dependency) trong `frontend/package.json` + lockfile. Lý do: tô sáng từng phần tử kèm khung chữ, có bàn phím, Esc, tiến độ; tự viết lại tốn công và dễ lỗi bẫy focus.
- `shared/lib/startTour.ts` (mới): nơi duy nhất import driver.js, tải động cả JS lẫn `driver.js/dist/driver.css` khi bấm; lọc bước không có phần tử (`[data-tour=...]`); cấu hình `skipMissingElement`, `disableActiveInteraction`, `showProgress`, chữ "Tiếp / Quay lại / Xong / Đóng", `animate: false` khi `prefers-reduced-motion`, `popoverClass: 'wt-tour'`; tải lỗi trả `failed`, không còn bước trả `empty`.
- `shared/ui/useGuideTour.ts` (mới): chạy tour, `destroy()` khi gỡ component/rời trang (kể cả lúc driver.js còn đang tải), trả focus về nút "?" khi tour đóng, gọi lại panel khi tải lỗi/không còn bước.
- `shared/ui/GuideButton.tsx` (mới, tách khỏi `GuidePanel.tsx`): nút "?" 32px dựng trên `IconButton` sẵn có (icon `CircleHelp`, aria-label + tooltip "Hướng dẫn", `aria-expanded`, `aria-controls`, bấm được bằng bàn phím). Không bo tròn hẳn vì design-system §1 giới hạn bo góc 6px — dấu hỏi nằm trong vòng tròn của icon.
- `shared/ui/GuidePanel.tsx`: thêm nút phụ "Chỉ trên màn hình" (chỉ hiện khi màn truyền `onShowOnScreen`). `shared/ui/useGuide.ts`: thêm lựa chọn `autoOpen` (mặc định `true`, giữ như cũ) và `show()` — đặt ở hook vì trạng thái mở/đóng nằm ở đây, không ở GuidePanel.
- Kanban (`KanbanBoard.tsx`, `KanbanColumn.tsx`, `TaskCard.tsx`): thay nút "Hướng dẫn" bằng "?"; gắn `data-tour` (`add-task`, `wip-limit`, `column-next`, `review-column`, `my-card`, `card`, `overdue`, `role-note`); bước tour theo vai trò Manager / Member / chỉ xem.
- Dashboard công ty (`CompanyDashboard.tsx`) và Báo cáo hiệu suất (`ProjectReport.tsx`): nút "?" cạnh tiêu đề, panel `autoOpen: false`, tour; `data-tour` ở `StatCard` (prop `tour`), `SummaryCards` (`compliance-card`, `sp-rate`), `DataTable` (prop `tour` cho cột "Mức giờ"), mục menu `SidebarNav` (`nav:/reports`).
- `shared/lib/messages.ts`: chữ panel và bước tour cho 3 màn, nút tour. `app/styles/theme.css`: style `.wt-tour` theo token (Be Vietnam Pro, bo 6, viền `line`, `shadow-overlay`, nút chính `accent`).
- AI phân rã: chỉ đổi nút sang "?" (giữ tự hiện lần đầu), **không** có "Chỉ trên màn hình" vì nằm trong hộp thoại.
- Test: `startTour.test.ts`, `useGuideTour.test.tsx` (mới); thêm ca vào `KanbanBoard.test.tsx`, `CompanyDashboard.test.tsx`, `ProjectReport.test.tsx` (giả lập driver.js). Sửa ca "không có nút ghi" của Dashboard CEO: cho phép đúng một nút "Hướng dẫn".
- Đối chiếu chữ với code, đã sửa so với prompt: WIP không nằm "trên cột" mà là ô "Giới hạn WIP" trên thanh công cụ, tính theo từng người → bước Manager trỏ vào ô đó. Bước "kéo sang cột bên cạnh" của Member trỏ vào cột thứ hai.

## Phần tôi đã sửa / hoàn thiện
Vấn đề tôi tự nêu:
- Người mới vào hệ thống cần xem được thao tác của từng chức năng. Tôi đề nghị video hướng dẫn hoặc nút "?" nhỏ, có thể dùng thư viện có sẵn.

Tôi đã chọn:
- Làm nút "?" và phần chỉ từng bước trên màn hình trước SUS vòng 2, dùng driver.js.

Tôi không chọn:
- Quay video trong đợt này, để sau khi nộp quyển.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Nút chính "Tiếp"/"Xong" trong khung tour gần như mất chữ (chữ trắng trên nền xám nhạt) | driver.js tự focus nút "Tiếp"; luật `:focus-visible` của driver.css tải sau, cùng độ ưu tiên, đè nền của `.wt-tour` | Xem ảnh chụp tour trên trình duyệt thật | Thêm `.wt-tour .driver-popover-next-btn:focus-visible` giữ nền `accent`; đo lại màu nền/chữ khi đang focus |
| Test Kanban vai trò CEO kỳ vọng bước "Việc quá hạn" bị lọc, nhưng dữ liệu mẫu có việc quá hạn | Đoán dữ liệu test mà không đọc `boardTasks()` | Vitest đỏ | Sửa kỳ vọng; ca lọc bước thiếu phần tử dùng cột Chờ nghiệm thu (bảng mẫu không có) |
| Script thử trên trình duyệt báo nhầm: "số thẻ đổi sau tour", "hộp thoại chi tiết mở khi kéo", "mũi tên không chuyển bước", "cuộn nhảy 86→0" | Đếm cả `section` của GuidePanel; khung driver.js cũng là `role=dialog`; bấm phím khi hiệu ứng 400ms chưa xong; đo nhầm lớp phủ hộp thoại | Đối chiếu ảnh chụp, chạy lại riêng từng thao tác | Lọc đúng cột/hộp thoại; chờ hiệu ứng xong; đo trên cột thật có nội dung cuộn |
| Lần đầu chạy Vite 5174 thì đăng nhập báo "Không kết nối được máy chủ" | Client mặc định gọi thẳng `localhost:8080` (CORS chỉ mở 5173) | Ảnh chụp trang đăng nhập | Chạy Vite với `VITE_API_BASE_URL=` rỗng để đi qua proxy |

## Kiểm chứng
<!-- Lệnh đã chạy và kết quả thật: make lint, make test, test nào, kiểm thử tay luồng nào. -->
- `npx prettier --write` các file đã đổi; `npm run lint`, `npm run typecheck` xanh; `npm run build` xanh.
- `make lint`: 0 issues + eslint + tsc + prettier xanh. `make test`: gói Go ok; Vitest 54 file, 668 test pass.
- Chunk: `driver.js-*.js` 46,84 kB (gzip 15,26 kB) + `driver-*.css` 7,53 kB (gzip 1,91 kB), tách khỏi chunk chính (chunk chính không chứa mã driver.js).
- CSP: chạy bản build với đúng header CSP của `deploy/Caddyfile` → tour chạy, không vi phạm CSP mới. Có sẵn từ trước: 1 vi phạm `script-src eval` từ đoạn zod tự dò `Function('')` trong chunk chính (có try/catch, không ảnh hưởng) — không nới CSP.
- Tự thử trên Chromium 1366×768, API thật, tài khoản mẫu Manager/Member/CEO: nút "?" ở 4 nơi mở/đóng đúng; Dashboard và Báo cáo không tự hiện; tour Kanban (3 vai trò), Dashboard công ty (CEO), Báo cáo (Manager, CEO) tô đúng chỗ, khung nằm trong màn hình, ← → chuyển bước, Esc thoát giữa chừng, focus về nút "?", kéo thẻ lúc tour không có tác dụng, sau tour trang dùng bình thường.
