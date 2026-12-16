---
title: Sidebar thu gọn, nhóm "Nhân sự" thả xuống, gộp Nhãn vào "Cấu hình công việc"
date: 2026-12-15
tool: Claude Code
model: claude-opus-5-5
surface: terminal
type: code
scope: CF-02, CF-06
---

<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu

Nhánh `fix/giao-dien-admin` (§7d), chỉ sửa frontend và docs:

- sidebar thu gọn được;
- Phòng ban, Chức danh và Kỹ năng gộp vào nhóm thả xuống "Nhân sự";
- Nhãn gộp vào trang "Cấu hình công việc".

Liên quan CF-02 (tổ chức) và CF-06 (nhãn, quy đổi Story Point).

## Prompt đã dùng

<!-- Dán NGUYÊN VĂN prompt chính (lấy từ: python3 scripts/ai-log/ai_log.py prompts --since-last-ai-commit).
     Mỗi prompt một dòng bắt đầu bằng ">". Dài quá thì rút gọn và ghi [rút gọn]. Không dán secret. -->

> [rút gọn] Sửa 3 chỗ giao diện: (1) Sidebar thu gọn được bằng nút PanelLeftClose/PanelLeftOpen, khi thu gọn ~64px chỉ icon + title, ẩn chữ WorkTrack và widget "Giờ của tôi tuần này", lưu localStorage "wt.sidebar.collapsed" (chỉ true/false), transition 150ms; (2) "Nhân sự" thành nhóm thả xuống (aria-expanded) gồm Danh sách nhân sự, Phòng ban, Chức danh, Kỹ năng — mỗi mục giữ path và quyền riêng, ẩn mục không có quyền, tự mở khi đang ở trang con, thu gọn thì icon dẫn tới /admin/users; (3) gộp Nhãn vào Cấu hình tại /admin/settings, tiêu đề "Cấu hình công việc", khối Story Point cần settings.manage, khối Nhãn cần org.manage, guard cho phép khi có ít nhất 1 quyền, bỏ Nhãn khỏi menu, /admin/labels chuyển hướng về /admin/settings. Test Vitest cho collapse/localStorage, ẩn mục con không quyền, redirect. Ghi decisions.md mục A ngày 15/12/2026 và AI log. Chỉ sửa frontend/ và docs/, không đụng backend. Không commit.

> [rút gọn] Vòng 7b: trang Danh sách nhân sự vừa một màn hình, không cuộn ngang từ 1280px. Cột Thao tác chỉ còn nút Sửa và nút "⋯" 32px mở menu (portal, Esc/click ngoài/mũi tên, trả focus), tooltip tự làm; gộp Phòng ban và Chức danh; kỹ năng 1 chip + "+N" mở popover; họ tên 260px, 2 dòng; dưới 1280px ẩn Vai trò, ghim Họ tên và Thao tác. Sửa N8, design-system §10, lệnh kiểm kiểu. Cập nhật test và AI log. Không commit.

> [rút gọn] Vòng 7c: hàng bộ lọc trang Danh sách nhân sự một dòng từ 1280px (tìm kiếm co giãn 200–320px, 4 ô lọc 160px, chữ dài truncate + title); màn hẹp cả nhóm lọc xuống dòng cùng nhau, nút Thêm ở mép phải. "Xóa bộ lọc" → nút phụ 40px "Xóa lọc (N)" có icon X, đếm cả ô tìm kiếm, ẩn khi N = 0; ô Select đang lọc có viền/nền nhấn. Sửa cảnh báo key ở DataTable. Thêm N14–N16, cập nhật bàn giao tiến độ, test và AI log. Không commit.

> [rút gọn] Vòng 7d: đổi nút chữ ở cột Thao tác của Phòng ban, Chức danh, Kỹ năng, Nhãn thành nút icon 32px, dùng lại IconButton (Plus, Pencil, Trash2 hover đỏ); aria-label và tooltip gồm chữ cũ + tên dòng; cột thu hẹp, căn phải; Xóa vẫn qua hộp xác nhận. Sửa N14, cập nhật test và AI log. Không commit.

## Nội dung AI tạo ra

- `features/auth/model/access.ts`: `AccessRule` có thêm `anyPermission`, chỉ cần một trong các quyền là qua (dùng cho guard của nhóm "Nhân sự" và trang Cấu hình).
- `app/layout/menu.ts`:
  - Mục "Nhân sự" có `children`.
  - `MENU_PAGES` trải phẳng menu để sinh route.
  - Bỏ mục Nhãn.
- `app/layout/SidebarNav.tsx` (mới): gồm `NavItem` và `NavGroup`.
  - Mở rộng: nút `aria-expanded`, tự mở khi đang ở trang con.
  - Thu gọn: liên kết tới mục con đầu tiên có quyền.
- `app/layout/Sidebar.tsx`:
  - Nút thu gọn/mở rộng, trạng thái lưu trong `localStorage` (bọc try/catch).
  - Chiều rộng `w-16`/`w-59`, chuyển động 150ms.
  - Khi thu gọn thì ẩn chữ logo và widget giờ.
- `app/routes.tsx`: `/admin/labels` → `<Navigate to="/admin/settings" replace />`.
- `pages/AdminUsersPage.tsx`: trang "Cấu hình công việc" hiện từng khối theo quyền.
- `shared/lib/messages.ts`: thêm nhãn menu, chữ của nút thu gọn và tiêu đề các khối.
- Test:
  - `app/app.test.tsx`: menu theo vai trò, đóng/mở nhóm "Nhân sự", tự mở ở trang con, ẩn "Danh sách nhân sự" khi thiếu `users.manage`, lưu `true`/`false` khi thu gọn, chuyển hướng `/admin/labels`.
  - `test/render.tsx`: cho truyền phiên tùy chỉnh.
  - `LabelsPanel.test.tsx`: đổi sang đường dẫn mới.
- `docs/decisions.md`: thêm mục A "Giao diện quản trị (2026-12-15)"; dòng 2026-11-20 ở mục C ghi đã bị thay thế.
- **Font một họ (người dùng chốt 2026-12-15):** gỡ `@fontsource/varela-round` (npm uninstall), bỏ import trong `main.tsx`, thêm Be Vietnam Pro 500 và 700; `theme.css` `--font-brand` trỏ về Be Vietnam Pro, sửa comment. Logo "WorkTrack" (`Sidebar.tsx`, `AuthCard.tsx`) `font-semibold tracking-tight`. Mục menu chưa chọn `font-medium` (`SidebarNav.tsx`), mục đang chọn giữ 600. 9 thẻ `h1` (`HomeHero`, `MyTasksView`, `AuthCard`, `ProjectList`, `ProjectDetail`, `AdminOrgView`, `CompanyDashboard`, `ProjectReport`, `PlaceholderPage`) đổi `font-semibold` → `font-bold`; `h2` đã là 600, giữ nguyên; không đổi cỡ chữ. Cập nhật `design-system.md` §1, §2, §4, §10 và `decisions.md` mục A.
- **Vòng góp ý sau khi xem thử (2026-12-15):**
  - `Sidebar.tsx`: nút thu gọn chuyển thành nút tròn nổi 24px ở giữa mép phải sidebar (`absolute top-1/2 -translate-y-1/2`, `border-line`, `bg-surface`, ChevronLeft/Right), cùng vị trí khi thu gọn và mở rộng; aria-label lấy từ `messages.shell.expand/collapse`. Nút đặt trong wrapper `relative` bên ngoài `aside` để không bị `overflow-hidden` cắt. Tên người dùng ở đáy sidebar xuống tối đa 2 dòng (`line-clamp-2 break-words`, `title` = tên đầy đủ), nút đăng xuất giữ bên phải.
  - `messages.ts`: "Danh sách nhân sự" → "Danh sách"; "Thêm phòng ban con" → "Thêm phòng con"; thêm chữ cho nút mở/thu gọn phòng ban con và chip "+N".
  - `DepartmentsPanel.tsx`: cây phòng ban có chevron mở/thu gọn (`aria-expanded`) ở phòng có con, cấp 1 mở sẵn; nút thao tác `whitespace-nowrap`.
  - `UsersPanel.tsx` + `Badge.tsx`: cột kỹ năng hiện tối đa 2 chip, phần còn lại gộp vào chip "+N" có `title` liệt kê đủ; badge trạng thái và ô ngắn `whitespace-nowrap`.
  - "Cấu hình công việc" thành nhóm thả xuống 2 trang: "Story Point" (`/admin/settings`, `settings.manage`) và "Nhãn" (`/admin/labels`, `org.manage`) — `menu.ts`, `routes.tsx`, `pages/AdminUsersPage.tsx`; bỏ trang gộp và lệnh chuyển hướng. Sửa dòng mục A trong `docs/decisions.md`.
  - Test: `app.test.tsx` (vị trí và nhãn nút nổi, "Danh sách", nhóm ẩn mục con không có quyền, 2 trang cấu hình), `AdminOrgView.test.tsx` (mở/thu gọn cây phòng ban, chip "+2"), `LabelsPanel.test.tsx` (đường dẫn `/admin/labels`).

- **Mức kỹ năng tiếng Việt (2026-12-15):** `messages.admin.levels` đổi Beginner/Intermediate/Senior → "Cơ bản"/"Trung cấp"/"Cao cấp"; chip kỹ năng ở bảng nhân sự và ô chọn mức trong hộp thoại kỹ năng dùng chung nhãn này; cập nhật `AdminOrgView.test.tsx` (`Go · Cao cấp`…) và comment `SkillsDialog.tsx`.

- **Vòng 3 (2026-12-15):**
  - `SidebarNav.tsx`: mũi tên nhóm thả xuống thẳng hàng bên phải (`ml-auto size-4 shrink-0`); nhãn dài `min-w-0 truncate` + `title`.
  - `Sidebar.tsx`: nút tròn thu gọn hiện đủ, nằm giữa mép phải ở cả hai trạng thái (đặt ngoài `aside` có `overflow-hidden`, `z-20`); khối người dùng hiện 2 từ cuối của tên trên một dòng, vai trò ở dòng dưới, `title` = tên đầy đủ.
  - `format.ts`: thêm `shortName` ("Nguyễn Thị Hạnh" → "Thị Hạnh") + test trong `format.test.ts`.
  - Trang của tôi (Admin): bỏ liên kết "Quản lý nhân sự" ở tiêu đề khối Nhân sự (`HomeView.tsx`, xóa `messages.home.manageUsers`).
  - `features/home/greeting.ts` (mới): `weekdayMessage` (câu theo thứ trong tuần, giờ Việt Nam) và `tipOfDay` (mẹo theo ngày trong năm, cố định trong ngày); tách khỏi `HomeHero.tsx` để đúng luật `react-refresh/only-export-components`. Bộ mẹo mới theo vai trò trong `messages.ts`.
  - `HomeHero.tsx`: dòng "Cần chú ý" cho Admin "Có N tài khoản chờ kích hoạt" → `/admin/users?status=pending`, ẩn khi N=0; số liệu lấy từ `useUsers({status:'pending'})` có sẵn (không thêm API backend).
  - `UsersPanel.tsx`: bộ lọc trạng thái khởi tạo từ `?status=` (chỉ nhận giá trị hợp lệ).
  - Test `HomeHero.test.tsx` (mới): câu theo thứ (kể cả ranh giới giờ VN), mẹo ở ngày cố định và ổn định trong ngày, "Cần chú ý" ẩn khi 0 / hiện liên kết khi 3.

- **Vòng 4 (2026-12-15):**
  - `DepartmentsPanel.tsx`: ô đầu của cây rộng cố định 16px (`w-4`); phòng có con giữ chevron, phòng không có con hiện chấm tròn 6px `bg-ink-faint` căn giữa (`data-testid="leaf-dot"`) để tên thẳng hàng; thụt lề 20px mỗi cấp bằng component `TreeGuide` (`w-5`) vẽ đường dọc mảnh `border-l border-line` thẳng dưới chevron của phòng cha (`-my-2` để nối liền qua các hàng); bỏ hằng `INDENT`.
  - Sidebar: nhóm "Cấu hình công việc" → "Cấu hình" (`messages.nav.settings`, `quick.settings.title`; breadcrumb dùng chung khóa); rộng 240px (`w-60`, Bảng 4.40); kiểm tra nút tròn thu gọn vẫn `absolute top-1/2 -right-3 -translate-y-1/2` trong wrapper `relative`, không phụ thuộc độ rộng nên vẫn ở giữa mép phải và hiện đủ. Cập nhật comment `menu.ts`, `access.ts`, `AdminUsersPage.tsx`; `design-system.md` §4 ghi 240px.
  - 6 trang quản trị (Nhân sự, Phòng ban, Chức danh, Kỹ năng, Nhãn, Story Point): bỏ dòng mô tả cạnh tiêu đề — xóa `admin.sections.*.meta` và `admin.meta`, `AdminOrgView.tsx` chỉ còn `h1`. Giữ phần giải thích công thức trong `SettingsPanel`; không đụng mô tả ở trang ngoài quản trị.
  - `docs/decisions.md`: dòng 15/12 ở mục A ghi đổi tên "Cấu hình" và sidebar 240px.
  - Test `AdminOrgView.test.tsx`: phòng không có con có chấm `leaf-dot`, phòng có con không có; phòng cấp 2 có đúng 1 `tree-guide`, cấp 1 không có; `it.each` 6 trang quản trị: `h1` đúng tiêu đề và `header` không có dòng `p`. `app.test.tsx` đổi sang nhãn "Cấu hình".

- **Vòng 5 (2026-12-15) — làm giao diện bớt nhạt:**
  - Sidebar (`Sidebar.tsx`, `SidebarNav.tsx`): mục con không icon, danh sách con có đường kẻ dọc `border-line` thẳng dưới icon nhóm cha (`ml-4.5`), thụt 12px; mục đang chọn nền `accent-subtle`, chữ `accent-hover`, vạch dọc 2px `accent` mép trái; nhóm cha khi ở trang con: icon + chữ `accent-hover`, không nền; logo chỉ còn "WorkTrack"; mục cao 36px (`h-9`), cách đều `gap-0.5`; tiêu đề nhóm 11px chữ hoa `tracking-wide` `ink-faint` (thêm token `--text-xs` trong `theme.css`).
  - `DepartmentsPanel.tsx`: phòng có con — tên `font-semibold`, icon `Building2` 16px trong ô 28px nền `accent-subtle` bo 6px; phòng không có con — icon `Users` 14px `ink-muted` trong ô 28px (thay chấm tròn); chip "N người" (Badge trung tính, `messages.departments.memberCount`) cạnh tên, bỏ cột số trần; đường nối cha–con vẽ trong ô thụt lề cao hết hàng; hàng 44px.
  - Khoảng cách tiêu đề trang → bảng thu về 16px (`gap-4`) ở Phòng ban, Nhân sự, Danh mục (Chức danh/Kỹ năng/Story Point), Nhãn.
  - Test `AdminOrgView.test.tsx`: thay kiểm `leaf-dot` bằng `leaf-icon`/`parent-icon` và chip "3 người"/"0 người"; giữ kiểm `tree-guide`.
  - Docs: `design-system.md` §1, §2, §4, §10; `decisions.md` mục C một dòng.

- **Vòng 6 (2026-12-15):**
  - Sidebar (`SidebarNav.tsx`, `Sidebar.tsx`): mục menu, mục con, nút icon và nút thu gọn chỉ hiện viền focus khi dùng bàn phím (`outline-none focus-visible:ring-2 focus-visible:ring-accent`); mục menu dùng `ring-inset` để viền nằm trong mục, vạch chọn 2px (`::before`) vẽ đè lên viền nên không bị che.
  - `shared/ui/PageHeader.tsx` + `pageHeaderSlot.ts` (mới): `PageHeader` dựng `h1` và ô hành động căn phải cùng hàng (`min-h-10`), nội dung bên dưới cách `gap-4` (16px); `PageHeaderActions` đưa nút vào ô đó bằng portal, ngoài `PageHeader` thì hiện tại chỗ. `AdminPageShell` (`AdminOrgView.tsx`) dùng `PageHeader`; `DepartmentsPanel`, `UsersPanel`, `CatalogPanel` (Chức danh/Kỹ năng/Story Point), `LabelsPanel` chuyển nút chính ("Thêm phòng ban", "Thêm nhân sự", "Thêm nhãn"…) vào `PageHeaderActions`; tìm kiếm/lọc nằm ngay dưới, bỏ hàng trống.
  - `departmentTree.ts`: hàm thuần `departmentHeadcounts(items)` → `Map<id, {direct, descendants, total}>`, cộng đệ quy mọi phòng con, chống vòng lặp. `DepartmentsPanel` dùng `useMemo`; phòng có con hiện chip tổng "N người", `title` "N người trực tiếp, M người ở các phòng con" (`messages.departments.memberCountTitle`, số qua `formatNumber`); phòng lá giữ nguyên.
  - Test: `model.test.ts` thêm khối `departmentHeadcounts` (cây 3 cấp, phòng lá, dữ liệu vòng lặp không treo); `AdminOrgView.test.tsx` đổi chip Khối Kỹ thuật thành "5 người" + kiểm `title`, Phòng Backend "2 người".
- **Vòng 7a (2026-12-16), trang Danh sách nhân sự (`UsersPanel.tsx`):**
  - Cột Thao tác: nút chữ đổi thành nút icon 32px (`RowAction`; Pencil, BadgeCheck, MailPlus, Lock/LockOpen), `aria-label` + `title` là chữ cũ kèm tên người, viền focus chỉ hiện khi dùng bàn phím. Điều kiện hiện nút giữ nguyên; nút không hiện để lại ô trống cùng cỡ nên các nút thẳng cột giữa các hàng. Cỡ 32px theo yêu cầu người dùng, nhỏ hơn vùng bấm 40px ở `design-system.md` §8.
  - Nút "Thêm nhân sự" chuyển từ `PageHeaderActions` xuống hàng tìm kiếm + bộ lọc, căn phải (`ml-auto`), tự xuống dòng khi màn hẹp.
  - Test: `AdminOrgView.test.tsx` thêm 2 test (nhãn/`title` và ô giữ chỗ của cột Thao tác; nút "Thêm nhân sự" cùng hàng bộ lọc).
- **Vòng 7b — Danh sách nhân sự vừa một màn hình từ 1280px** (`UsersPanel.tsx`):
  - Cột Thao tác còn nút Sửa và nút "Thao tác khác" (32px). Menu có Kỹ năng, Gửi lại email kích hoạt, Khóa/Mở khóa theo trạng thái; hàng không có mục nào thì giữ chỗ trống.
  - Component mới trong `shared/ui`: `IconButton` (tooltip tự làm), `ActionMenu` (phím mũi tên, Esc, trả focus), `FloatingPanel` và `placeFloating` (lớp nổi qua portal).
  - Gộp Chức danh vào cột Phòng ban; kỹ năng còn 1 chip + nút "+N" mở popover; họ tên tối đa 260px, 2 dòng.
  - Dưới 1280px: ẩn cột Vai trò, ghim cột Họ tên và Thao tác, cột Phòng ban rộng tối thiểu 180px. `AppLayout` hạ bề rộng tối thiểu từ 1195px (`min-w-341.5`) xuống 1024px để bảng cuộn trong khung, ảnh hưởng mọi trang.
  - Tài liệu: N8, ngoại lệ nút 32px (design-system §10), lệnh `npm run typecheck` (`frontend/CLAUDE.md`).
  - Test: `AdminOrgView.test.tsx`, `LockUserDialog.test.tsx` (menu mở/đóng, đủ mục theo trạng thái, popover kỹ năng, gộp cột).
- **Vòng 7c — hàng bộ lọc Danh sách nhân sự** (`UsersPanel.tsx`):
  - Từ 1280px ô tìm kiếm, 4 ô lọc và hai nút nằm một hàng. Dưới 1280px nhóm ô lọc + nút xuống dòng 2 cùng nhau, nút Thêm vẫn ở mép phải.
  - Ô lọc rộng 160px nhưng co lại khi hàng chật: ở 1280px còn 130px khi nút "Xóa lọc (N)" hiện, vì tổng bề rộng yêu cầu lớn hơn chỗ trống.
  - Nút "Xóa lọc (N)" thay "Xóa bộ lọc" trên hàng lọc; nút ở trạng thái rỗng giữ chữ cũ.
  - `Select` thêm prop `active` (viền `accent/60`, nền `accent-subtle`); `DataTable` dùng key gồm vị trí cột + nhãn.
  - Tài liệu: N14–N16, `ban-giao-tien-do.md`.
  - Test: `AdminOrgView.test.tsx` (đếm N, ẩn/hiện nút, `title`, nút Thêm cùng hàng), `ui.test.tsx` (nhãn cột rỗng/trùng).
- **Vòng 7d — nút icon ở các trang quản trị còn lại** (`DepartmentsPanel.tsx`, `CatalogPanel.tsx`, `LabelsPanel.tsx`):
  - Nút chữ đổi thành `IconButton` 32px; aria-label và tooltip kèm tên dòng. Tên phòng đã bắt đầu bằng "Phòng" thì không lặp chữ ("Xóa Phòng Backend").
  - `IconButton` thêm prop `tone="danger"` (hover màu `bad`); `DataTable` thêm `align: 'right'` cho tiêu đề cột. Cột Thao tác rộng vừa nội dung, căn phải.
  - Trang Story Point chỉ có form, không có nút trong bảng nên không đổi.
  - Tài liệu: N14. Test: `AdminOrgView.test.tsx`, `LabelsPanel.test.tsx` tìm nút theo aria-label.

## Phần tôi đã sửa / hoàn thiện

<!-- human-edits:start -->
<!-- human-edits:end -->

(Câu chữ do Claude tổng hợp từ các góp ý của tôi ngày 15–16/12/2026; tôi đã đọc và duyệt.)
- Tôi xem từng vòng trên trình duyệt (Mac 13", thử thu hẹp cửa sổ) rồi góp ý cho vòng sau; không tự sửa code tay, mọi thay đổi do Claude Code làm theo prompt.
- Quyết định khác với bản AI làm ban đầu: bảng Danh sách nhân sự phải vừa một màn hình (vòng 7a–7b); nút thao tác dạng chữ chiếm chỗ → đổi thành icon có tooltip, thao tác phụ gom vào menu ⋯ (7a–7b), áp dụng cho mọi trang quản trị (7d); kỹ năng chỉ hiện 1 chip + "+N" bấm xem đủ (7b); nút "Thêm nhân sự" phải cùng hàng bộ lọc, không đứng riêng một dòng; "Xóa bộ lọc" trông rời rạc → đổi thành nút "Xóa lọc (N)" cao bằng ô lọc (7c).
- Lý do: trang quản trị dùng hằng ngày trên laptop nên cần gọn, không cuộn ngang, thao tác dễ nhận biết; các nguyên tắc này ghi thành N14–N16 trong docs/review/kiem-tra/nguyen-tac-giao-dien.md để áp dụng cho các vai trò sau.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI

| Mô tả                                                                                                                              | Nguyên nhân                                                              | Cách phát hiện                                                     | Cách sửa                                                             |
| ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------ | -------------------------------------------------------------------- |
| Import `SessionResponse` sai đường dẫn trong `test/render.tsx`                                                                     | Đoán type được xuất ở `@/features/auth`                                  | tsc báo lỗi                                                        | Import từ `@/features/auth/model/types`                              |
| Test cũ `LabelsPanel.test.tsx` vẫn mở `/admin/labels` và đợi tiêu đề "Nhãn"                                                        | Quên cập nhật test khi đổi route                                         | grep `admin/labels`                                                | Đổi sang `/admin/settings`, tiêu đề "Cấu hình công việc"             |
| Test icon "Nhân sự" khi thu gọn tìm link trên toàn trang, trùng lối tắt "Nhân sự" ở Trang của tôi (admin)                          | Không giới hạn phạm vi truy vấn                                          | Vitest báo "Found multiple elements"                               | Tìm trong `navigation` "Điều hướng chính" bằng `within`              |
| 2 lỗi eslint `no-confusing-void-expression` (arrow trả về void)                                                                    | Viết tắt `() => setOpen(...)`                                            | `npm run lint`                                                     | Thêm ngoặc nhọn                                                      |
| `app.test.tsx` vẫn đợi "Cấu hình công việc" là liên kết; `LabelsPanel.test.tsx`, `AdminOrgView.test.tsx` dùng đường dẫn/tên nút cũ | Đổi nhóm menu và câu chữ nhưng chưa sửa test                             | Vitest báo không tìm thấy phần tử                                  | Sửa test theo nhóm 2 trang, `/admin/labels`, "Thêm phòng con"        |
| Mẹo "Phím tắt: / để tìm kiếm nhanh" không đúng với code                                                                            | Dựa vào design-system §8 (có nhắc `/`) mà chưa kiểm tra cài đặt          | Rà từng mẹo với code: không có xử lý phím `/` trong `frontend/src` | Bỏ mẹo này                                                           |
| eslint `react-refresh/only-export-components` ở `HomeHero.tsx`                                                                     | Xuất hàm tiện ích cùng file component                                    | `npm run lint`                                                     | Chuyển `weekdayMessage`, `tipOfDay` sang `greeting.ts`               |
| Vòng 4: lệnh `grep --include=*.ts` lỗi "no matches found"                                                                          | zsh mở rộng glob `*.ts` trước khi chạy grep                              | Shell báo lỗi, không có kết quả                                    | Đặt mẫu trong ngoặc kép rồi chạy lại                                 |
| Vòng 7b: nút "32px" viết `size-8` thực tế chỉ 28px; tưởng `min-w-341.5` là 1366px trong khi là 1195px                              | AI mặc định 1rem = 16px, còn `theme.css` đặt cỡ gốc 14px                 | Đo trên Chromium: sidebar `w-60` chỉ rộng 210px                    | Ghi px tường minh (`size-[32px]`, `min-w-[1024px]`), sửa lại comment |
| Vòng 7b: ở 1024px cột Phòng ban bị ép, hàng cao 189px                                                                              | Bảng co cột thay vì cuộn ngang; jsdom không tính bố cục nên test vẫn đạt | Đo và chụp ảnh trên Chromium                                       | `max-xl:min-w-[180px]` cho ô Phòng ban                               |

## Kiểm chứng

<!-- Lệnh đã chạy và kết quả thật: make lint, make test, test nào, kiểm thử tay luồng nào. -->

- `cd frontend && npm run lint` và `npm test -- --run`: eslint 0 lỗi; `tsc --noEmit` sạch; Vitest 40/40 file, 445/445 test đạt (2026-12-15). Prettier `--check` sạch trên các file đã sửa.
- Đổi font một họ Be Vietnam Pro: chạy lại eslint 0 lỗi, `tsc --noEmit` sạch, Vitest 40/40 file, 445/445 test đạt. Prettier ban đầu báo lệch ở `Sidebar.tsx`, `AuthCard.tsx` (className dài) → `prettier --write`, kiểm lại sạch.
- Vòng góp ý sau khi xem thử: `prettier --write` 25 file đã sửa; eslint ban đầu báo `restrict-template-expressions` ở `DepartmentsPanel.tsx:82` → thêm `?? ''`, chạy lại eslint 0 lỗi; `tsc --noEmit` sạch; Vitest 40/40 file, 451/451 test đạt (2026-12-15).
- Đổi mức kỹ năng sang tiếng Việt: prettier sạch, eslint 0 lỗi, `tsc --noEmit` sạch, Vitest 40/40 file, 451/451 test đạt.
- Vòng 3: `prettier --write` các file đã sửa (chỉ `greeting.ts` đổi định dạng); eslint 0 lỗi; `tsc --noEmit` sạch; Vitest 41/41 file, 463/463 test đạt (2026-12-15).
- Vòng 4: `prettier --write` 12 file đã sửa (chỉ 3 file md đổi định dạng: entry này, `docs/decisions.md`, `docs/design/design-system.md`); eslint 0 lỗi; `tsc --noEmit` sạch; Vitest 41/41 file, 469/469 test đạt (2026-12-15).
- Vòng 6: `prettier --write` 14 file frontend + entry này (chỉ `LabelsPanel.tsx` đổi định dạng); eslint 0 lỗi; `tsc --noEmit` sạch; Vitest 41/41 file, 472/472 test đạt (2026-12-15).
- Vòng 7a: prettier sạch; eslint 0 lỗi; `tsc --noEmit -p tsconfig.app.json` sạch (`tsc --noEmit` không kèm `-p` không kiểm tra file nào vì `tsconfig.json` gốc có `files: []`); Vitest 41/41 file, 474/474 test đạt (2026-12-16). Chưa xem thử trên trình duyệt.
- Vòng 7b: prettier sạch; `npm run lint` và `npm run typecheck` 0 lỗi; Vitest 41/41 file, 480/480 test đạt (2026-12-16). Đo trên Chromium headless với API giả lập: 1280, 1366, 1440px không cuộn ngang; 1100 và 1024px bảng cuộn trong khung, trang không cuộn. Chưa thử với backend thật.
- Vòng 7c: prettier sạch; `npm run lint` và `npm run typecheck` 0 lỗi; Vitest 41/41 file, 482/482 test đạt (2026-12-16). Đo trên Chrome headless với API giả lập ở 1440, 1366, 1280, 1279, 1100, 1024px: hàng lọc không tràn, mọi ô và nút cao 40px, console không có cảnh báo key. Chưa tái hiện được cảnh báo key trước khi sửa. Chưa thử với backend thật.
- Vòng 7d: prettier sạch; `npm run lint` và `npm run typecheck` 0 lỗi; Vitest 41/41 file, 482/482 test đạt (2026-12-16). Chưa xem thử trên trình duyệt.
