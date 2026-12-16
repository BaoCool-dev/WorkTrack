---
title: Sidebar nổi bật hơn, bỏ tiêu đề nhóm
date: 2026-12-16
tool: Claude Code
model: claude-opus-5-5
surface: terminal
type: code
scope: giao diện chung (sidebar)
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Làm sidebar dùng chung cho mọi vai trò nổi bật và dễ quét hơn: bỏ tiêu đề nhóm "Làm việc / Theo dõi / Quản trị", menu thành một danh sách phẳng, icon cấp 1 nằm trong ô nền 28px. Chỉ đổi giao diện frontend và tài liệu, không đổi đường dẫn hay quyền.

## Prompt đã dùng
> Vòng S1 (frontend): Sidebar nổi bật hơn, bỏ tiêu đề nhóm "Làm việc / Theo dõi / Quản trị". Nhánh fix/sidebar-noi-bat. Chỉ frontend + tài liệu.
>
> ## Cách làm (bắt buộc)
> - Sửa file bằng công cụ Edit. Không viết script sửa file, không dùng sed -i, không dùng subagent.
> - Đọc file bằng `sed -n 'a,bp'`, mỗi lần tối đa 40 dòng. Tìm bằng grep -n trước rồi mới đọc đúng đoạn.
> - KHÔNG đọc nguyên docs/decisions.md, messages.ts hay file lớn nào; chỉ grep rồi đọc đoạn cần.
> - Mọi lệnh kèm `2>&1 | tail -30`. Chỉ chạy test của file liên quan. Kiểm kiểu bằng `npm run typecheck` (KHÔNG dùng `npx tsc --noEmit`).
> - Không đọc/sửa `.env*`. Không commit, không push.
>
> ## Quyết định đã chốt (16/12/2026), không hỏi lại
> - Bỏ hẳn tiêu đề nhóm menu (mọi vai trò, vì sidebar dùng chung). Menu là MỘT danh sách phẳng theo đúng thứ tự trong MENU. Với Admin: Trang của tôi, Nhân sự ▾, Cấu hình ▾.
> - Phương án A "nền trắng, icon có ô nền" (bản vẽ: https://claude.ai/artifact/9jVnQynBtbjPjN635DRYps). Chỉ dùng token có sẵn trong theme.css, không hex trong component:
>   - Logo: thêm viền dưới 1px `line` và cách menu 12px (pb-4 giữ nguyên + mb-3 + border-b).
>   - Mục cấp 1 (mục thường và nút nhóm): cao **40px** (h-10), padding ngang 6px (px-1.5), cách nhau 4px (gap-1), gap icon–chữ 10px (gap-2.5).
>   - Icon cấp 1 nằm trong ô 28px (size-7) bo 6px (rounded-md), icon vẫn 16px strokeWidth 2. Ô mặc định: nền `subtle`, icon `ink-2`.
>   - Chữ mục thường: 14/500 `ink-2` (thay `ink-muted`). Nút nhóm (Nhân sự, Cấu hình): 14/600 `ink`.
>   - Đang chọn (mục thường): nền `accent-subtle`, chữ `accent-hover` 600, ô icon nền `accent` + icon trắng, GIỮ vạch dọc 2px `accent` mép trái như hiện nay.
>   - Nhóm cha khi đang ở trang con ("inside"): chữ `accent-hover`, ô icon nền `accent-subtle` + icon `accent`, không tô nền hàng.
>   - Mục con: giữ không icon, cao 36px, 14/500 `ink-muted`; đang chọn như cũ (nền `accent-subtle`, chữ `accent-hover` 600, vạch 2px). Đường kẻ dọc đổi sang `line-strong`, thẳng dưới tâm ô icon cha (px-1.5 6px + 14px = 20px → ml-5), chữ mục con cách đường kẻ khoảng 20px (pl-2.5 + px-2.5). Thứ tự đường kẻ/thụt lề phải thẳng cột (N11).
>   - Hover: mục thường/nhóm `hover:bg-subtle` như cũ.
> - KHÔNG đổi (đã khóa): vạch chọn 2px vẽ bằng `before:` và viền focus chỉ cho bàn phím (`focus-visible:ring-2 ring-accent ring-inset`, không dùng outline). Không đổi chiều rộng 240/64px, nút thu gọn, khối người dùng đáy, WeekHoursWidget.
> - Khi thu gọn (64px): chỉ còn ô icon 28px căn giữa trong mục cao 40px; trạng thái chọn/inside giống trên; vạch 2px vẫn ở mép trái.
>
> ## Việc cần làm
> Đọc trước: frontend/src/app/layout/SidebarNav.tsx (139 dòng, đọc theo đoạn 40), Sidebar.tsx dòng 60–120, menu.ts dòng 1–40 và 125–148, docs/review/kiem-tra/nguyen-tac-giao-dien.md (24 dòng), docs/design/design-system.md dòng 117–127 và 234–245, `grep -n "groups" frontend/src/shared/lib/messages.ts`.
> 1. menu.ts: bỏ trường `group` khỏi `MenuItem` và mọi mục, bỏ kiểu `MenuGroup` và `MENU_GROUPS`. Giữ nguyên path, quyền, children, thứ tự, `MENU_PAGES`, `findMenuItem`.
> 2. messages.ts: bỏ `shell.groups` (grep xác nhận không còn chỗ nào dùng).
> 3. Sidebar.tsx: thay vòng lặp nhóm + `<section>/<h2>` bằng một `<ul className="flex flex-col gap-1">` duy nhất trong `<nav>`; giữ nguyên lọc quyền (`canAccess`) và nhánh `children`. Thêm viền dưới cho khối logo như trên.
> 4. SidebarNav.tsx: cập nhật `itemClass`/layout cho cỡ 40px và mục con 36px; thêm ô icon (span `aria-hidden` bọc icon) cho mục thường và nút nhóm, màu ô theo tone (active / inside / idle). Do `cn` không gộp class xung đột, tiếp tục tách class theo tone như hiện tại, không chồng hai màu lên một phần tử. Sửa đường kẻ danh sách con theo số đo trên và cập nhật comment số đo cho đúng.
> 5. Test: chạy `npx vitest run src/app/app.test.tsx src/features/reports/components/WeekHours.test.tsx`. Thêm 1 test trong app.test.tsx: admin ở `/` không còn heading "Làm việc"/"Quản trị" trong nav (queryByRole('heading', …) trong `within(nav)`), và các mục cấp 1 đúng thứ tự Trang của tôi, Nhân sự, Cấu hình. Test cũ dùng tên link/nút nên phải vẫn qua; nếu hỏng, sửa code chứ không nới test.
> 6. Tài liệu:
>    - docs/design/design-system.md §4 (dòng "Nhóm menu…" và "Nhóm thả xuống…"): viết lại theo quyết định trên (không còn tiêu đề nhóm; mục 40px, ô icon 28px; mục con 36px; đường kẻ `line-strong`). §2 dòng "11 / 600 Tiêu đề nhóm menu" và §10 dòng "Sidebar cần phân cấp rõ hơn…": ghi là đã bỏ từ 16/12/2026 (sidebar không còn tiêu đề nhóm; phân cấp bằng ô icon và chữ đậm). Comment `--text-xs` trong design-system.md: ghi "không còn dùng ở sidebar"; KHÔNG xóa token trong theme.css.
>    - docs/review/kiem-tra/nguyen-tac-giao-dien.md: thêm N17 "Sidebar một danh sách phẳng, không tiêu đề nhóm; mục cấp 1 cao 40px, icon trong ô 28px, trang đang mở tô ô icon màu nhấn" (ví dụ: Sidebar Admin).
>    - Nhật ký AI: tạo entry mới bằng `python3 scripts/ai-log/ai_log.py new --slug sidebar-noi-bat --title "Sidebar nổi bật hơn, bỏ tiêu đề nhóm"` (chạy ở gốc repo), rồi điền Mục tiêu, Prompt đã dùng (nguyên văn prompt này), Nội dung AI tạo ra, Kiểm chứng. Không viết vào mục "Phần tôi đã sửa / hoàn thiện".
>
> ## Kiểm chứng (mỗi lệnh kèm `2>&1 | tail -30`, chạy trong frontend/)
> - `npx prettier --check <các file đã sửa>` (sai thì `npx prettier --write` đúng các file đó)
> - `npx eslint <các file .ts/.tsx đã sửa>`
> - `npm run typecheck`
> - `npx vitest run src/app/app.test.tsx src/features/reports/components/WeekHours.test.tsx`
> Ghi kết quả vào mục Kiểm chứng của entry. Không commit.
>
> Cuối phiên báo lại ngắn: file đã sửa/tạo, kết quả từng lệnh, và cách anh xem thử (đăng nhập Admin, mở `/` rồi `/admin/users`, thử thu gọn sidebar, thử Tab bằng bàn phím để thấy viền focus).

## Nội dung AI tạo ra
Đường dẫn code tính từ `frontend/src/`.

- `app/layout/menu.ts`: bỏ trường `group`, kiểu `MenuGroup` và `MENU_GROUPS`; đường dẫn, quyền và thứ tự giữ nguyên.
- `shared/lib/messages.ts`: bỏ `shell.groups`.
- `app/layout/Sidebar.tsx`: một `<ul>` phẳng thay cho các nhóm có tiêu đề; thêm viền dưới khối logo.
- `app/layout/SidebarNav.tsx`: mục cấp 1 cao 40px, mục con 36px; component `IconBox` (ô icon 28px, màu theo trạng thái đang chọn / đang ở trang con / mặc định); đường kẻ mục con `line-strong` thẳng dưới tâm ô icon. Khi thu gọn, icon nhóm cũng hiện trạng thái "đang ở trang con".
- `app/app.test.tsx`: thêm 1 test kiểm menu không còn tiêu đề nhóm và đúng thứ tự mục cấp 1.
- `docs/design/design-system.md`: cập nhật §1 (comment), §2, §4, §10.
- `docs/review/kiem-tra/nguyen-tac-giao-dien.md`: thêm N17.

## Phần tôi đã sửa / hoàn thiện
<!-- human-edits:start -->
<!-- human-edits:end -->

(Câu chữ do Claude tổng hợp từ các quyết định của tôi ngày 16/12/2026; tôi đã đọc và duyệt.)
- Tôi nhận thấy sidebar hiện tại nhạt nhòa (chữ xám, icon trần, tiêu đề nhóm nhỏ) và quyết định bỏ cách tách "Làm việc / Quản trị": mọi mục đều là công việc, tiêu đề nhóm chiếm chỗ mà không giúp người dùng.
- Trước khi giao cho Claude Code, tôi xem bản vẽ so sánh sidebar hiện tại với hai phương án và chọn A (nền trắng, icon trong ô nền 28px) thay vì B (nền xanh đậm), vì B phải thêm màu mới và đổi vạch chọn 2px, viền focus đã chốt.
- Giữ nguyên các quyết định đã khóa: vạch chọn 2px mép trái, viền focus chỉ hiện khi dùng bàn phím.
- Tôi xem thử trên trình duyệt bằng tài khoản Admin, sidebar hiển thị đúng. Không tự sửa code tay, mọi thay đổi do Claude Code làm theo prompt. Các vai trò Manager, Member, CEO sẽ kiểm khi làm tới vai trò đó.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|

## Kiểm chứng
Chạy trong `frontend/`:

- `npx prettier --check` trên 5 file code và 2 file tài liệu đã sửa: đạt.
- `npx eslint` trên 5 file `.ts/.tsx` đã sửa: đạt, không cảnh báo.
- `npm run typecheck`: đạt.
- `npx vitest run src/app/app.test.tsx src/features/reports/components/WeekHours.test.tsx`: đạt, 2 file, 43 test.

Chưa làm: chưa xem giao diện trên trình duyệt, chưa chạy `make lint` và `make test` toàn bộ.
