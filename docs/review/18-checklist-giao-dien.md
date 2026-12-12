# 18 — Checklist kiểm tra giao diện (UI)

> **Cách dùng.** Mở app bằng `make dev-local` sau khi đã chạy `make seed` và `make seed-demo`, rồi dùng Chrome ở cửa sổ **1366×768** (DevTools → Toggle device toolbar → Responsive, gõ 1366 × 768). Đi lần lượt từng màn. Ô nào đạt thì đánh `[x]`. Ô nào **chưa ưng** thì ghi vào cột *Ghi chú*, càng cụ thể càng tốt: chỗ nào, thấy gì, muốn ra sao, kèm tên ảnh chụp nếu có.
>
> **Chuẩn để so:** `docs/design/design-system.md` (gọi tắt **DS**) và token trong `frontend/src/app/styles/theme.css`. DS ghi rõ: tối ưu 1366×768, thiết kế ở 1440, **chỉ desktop** (DS §4). Hiện app **không có chế độ tối** (không có class `dark:` nào trong `frontend/src`).
>
> Sau khi tick xong, gom các dòng *Ghi chú* lại thành danh sách sửa. Mỗi điểm bạn tự sửa thì dùng `./scripts/fix.sh` để có commit `Human-Edit` (file 15).

---

## Phần 0. Điểm cần quyết trước: logo và giao diện đang dùng hai bộ màu

Khi rà, mình thấy **logo và token giao diện không cùng màu**:

| Thứ | Logo (`frontend/public/brand/worktrack-mark.svg`) | Giao diện (`theme.css`) |
|---|---|---|
| Xanh chính | `#4F68C4` | `--color-accent: #1d4ed8` (dòng 12), hover `#1e40af` |
| Cam | `#F26A1B`, `#FF9A4A` | `--color-brand-orange: #ff8a3d` (dòng 22) |
| Font | (không có chữ trong file SVG) | `Be Vietnam Pro` (dòng 4); trong repo không có `Varela Round` |

- [ ] Quyết định: giữ màu nhấn `#1d4ed8` hay đổi theo xanh logo `#4F68C4`. *Lưu ý:* chữ trắng trên `#4F68C4` có độ tương phản khoảng 4,6:1, vừa đủ WCAG AA cho chữ thường. Nếu đổi thì cần kiểm lại hover, focus, nền `accent-subtle`.
- [ ] Quyết định: cam trong giao diện theo `#F26A1B` của logo hay giữ `#ff8a3d`.
- [ ] Quyết định: font Varela Round chỉ dùng cho **chữ logo** hay cho cả tiêu đề. DS hiện chỉ dùng Be Vietnam Pro cho toàn bộ chữ (DS §2). Varela Round không có đủ dấu tiếng Việt cho mọi chữ, nên cần thử trước khi dùng cho nội dung.
- [ ] Ghi quyết định vào `docs/decisions.md` và DS §1, rồi mới sửa `theme.css`.

Ghi chú: …

---

## Phần 1. Kiểm chung cho mọi màn (đi một lượt trước)

| # | Kiểm | Căn cứ | Đạt | Ghi chú (điểm chưa ưng) |
|---|---|---|---|---|
| G1 | Bo góc tối đa 6px; badge, chip 4px | `theme.css:67-68`, DS §1 | [ ] | |
| G2 | Không gradient, không kính mờ, không bóng đổ lớn (đã dọn ở `273b5f5`) | README §7 | [ ] | |
| G3 | Chỉ dùng màu token, không có mã màu lẻ trong component (▶ `git grep -nE "#[0-9a-fA-F]{6}" frontend/src -- '*.tsx'`) | `theme.css` | [ ] | |
| G4 | Chữ nhạt nhất là `ink-faint #64748b`; `disabled` không dùng cho chữ thường | `theme.css:33-34` | [ ] | |
| G5 | Nút chính, ô nhập cao tối thiểu 40px; vùng bấm ≥ 40px | DS §5, §8 | [ ] | |
| G6 | Focus bàn phím thấy rõ (viền 2px `accent`); ▶ bấm Tab đi hết một màn | DS §5 | [ ] | |
| G7 | Mọi ô nhập có nhãn; nút chỉ có icon có `aria-label` | DS §8 | [ ] | |
| G8 | Toàn bộ chữ tiếng Việt, có dấu đủ, không sót tiếng Anh (trừ Kanban, Story Point, Log time, Dashboard) | `CLAUDE.md` quy tắc 13; `shared/lib/messages.ts` | [ ] | |
| G9 | Số kiểu Việt Nam: `14,5`, `5.480`; ngày `03/11/2026`; giờ `14,5/16h` | DS §2; `shared/lib/format.ts` | [ ] | |
| G10 | Thông báo lỗi nói chuyện gì xảy ra và làm gì tiếp | DS §8 | [ ] | |
| G11 | Chuyển động 120–200ms, không nháy, không trễ | DS §8 | [ ] | |
| G12 | Phím tắt `N` tạo việc, `/` tìm kiếm | DS §8 | [ ] | |
| G13 | Ở 1366×768 không có thanh cuộn ngang thừa, không chữ bị cắt | DS §4 | [ ] | |
| G14 | Ở 1440 và 1920 bố cục không bị loãng hoặc lệch | DS §4 | [ ] | |
| G15 | Thu cửa sổ xuống ~1024: không vỡ bố cục (dù chỉ hỗ trợ desktop) | DS §4 | [ ] | |
| G16 | Phóng to trình duyệt 200%: vẫn dùng được | WCAG | [ ] | |
| G17 | Favicon và tiêu đề tab đúng (favicon `?v=2`) | `e60651b` | [ ] | |

## Phần 2. Bốn trạng thái bắt buộc (làm ở **mỗi** màn có dữ liệu)

DS §7 yêu cầu mỗi màn có đủ các trạng thái dưới. Cách tạo:
- **Đang tải:** DevTools → Network → chọn *Slow 3G*.
- **Rỗng:** đăng nhập tài khoản mới hoặc dự án mới chưa có việc.
- **Lỗi tải:** DevTools → Network → chuột phải request `api/v1/...` → *Block request URL*, hoặc tắt API.
- **Không có quyền:** gõ thẳng URL của màn không thuộc vai trò.

| Trạng thái | Quy cách DS §7 |
|---|---|
| Đang tải | Skeleton đúng kích thước thật, bố cục không nhảy khi dữ liệu về |
| Rỗng | Khung nét đứt, icon 36px, tiêu đề, câu hướng dẫn, 1–2 nút; câu chữ theo vai trò |
| Lỗi tải | Viền `bad-border`, có mã lỗi, nút **Thử lại** |
| Không có quyền | Icon khóa, nêu lý do, nút về trang của tôi (`features/auth/components/ForbiddenState.tsx`) |

Bảng ở Phần 3 có 4 cột **T / R / L / Q** (Tải / Rỗng / Lỗi / Quyền) để tick cho từng màn.

## Phần 3. Từng màn hình

Cột **Vai trò** là ai thấy màn đó (theo `frontend/src/app/layout/menu.ts`).

### 3.1. Khung chung (sidebar, topbar)

| # | Kiểm | Căn cứ | Đạt | Ghi chú |
|---|---|---|---|---|
| K1 | Sidebar rộng 236px; logo cao 28px + "WorkTrack" + vai trò | DS §4; `app/layout/Sidebar.tsx`; `shared/ui/BrandMark.tsx` | [ ] | |
| K2 | 3 nhóm menu "Làm việc / Theo dõi / Quản trị"; mục đang chọn nền `accent-subtle`, chữ `accent-hover` | DS §4; `menu.ts` | [ ] | |
| K3 | Menu đổi đúng theo vai trò (xem Phần 4) | `menu.ts` | [ ] | |
| K4 | Đáy sidebar: "Giờ của tôi tuần này" + thanh 4px; avatar, tên, vai trò | DS §4 | [ ] | |
| K5 | Topbar: breadcrumb đúng ở mọi màn | `app/layout/Topbar.tsx` | [ ] | |
| K6 | Chuông thông báo: chấm đỏ khi chưa đọc; mở danh sách; đánh dấu đã đọc | `features/notifications/components/NotificationBell.tsx` | [ ] | |
| K7 | Dải mất kết nối realtime nằm dưới topbar, không che nội dung | DS §4 | [ ] | |
| K8 | Đăng xuất; hết phiên thì về màn đăng nhập gọn gàng | `features/auth` | [ ] | |

### 3.2. Màn hình theo chức năng

| # | Màn | Vai trò | Kiểm | T | R | L | Q | Ghi chú (điểm chưa ưng) |
|---|---|---|---|---|---|---|---|---|
| S1 | Đăng nhập `/login` | Tất cả | Khối thương hiệu nền `brand-navy`, logo bản tối; lỗi sai mật khẩu; khóa sau 5 lần; nút hiện mật khẩu; Enter để gửi (`pages/LoginPage.tsx`, `features/auth/components/LoginForm.tsx`, `AuthCard.tsx`) | [ ] | — | [ ] | — | |
| S2 | Kích hoạt `/activate` | Người mới | Link hợp lệ, hết hạn, đã dùng; quy tắc mật khẩu hiện rõ (`ActivateView.tsx`) | [ ] | — | [ ] | — | |
| S3 | Trang của tôi `/` | Tất cả | Lời chào, giờ trong tuần, việc đang làm, tổng quan công ty, lối tắt theo vai trò; Admin không có khối việc cá nhân (`pages/HomePage.tsx`, `features/home`) | [ ] | [ ] | [ ] | — | |
| S4 | Danh sách dự án `/projects` | Manager, Member, CEO | Phân trang 20/trang (23 dự án → 2 trang); badge trạng thái; nút Tạo dự án chỉ Manager (`ProjectList.tsx`, `ProjectFormDialog.tsx`) | [ ] | [ ] | [ ] | [ ] | |
| S5 | Kanban (trong chi tiết dự án) | Manager, Member, CEO xem | Thẻ 3 hàng đúng DS §6; ≥ 6 thẻ/cột ở 1366×768; 20 thẻ + "Xem thêm"; cuộn ngang khi hẹp; chỗ trống nét đứt khi kéo; vùng thả hợp lệ / không hợp lệ; `WIP 3/5`; hộp WIP đầy; dải lỗi khi kéo thất bại; chỉ báo "Đang cập nhật tức thời" và avatar người đang xem (`features/kanban/components/*`) | [ ] | [ ] | [ ] | [ ] | |
| S6 | Bảng công việc, tìm kiếm | Manager, Member | Cột, sắp xếp, ô tìm `/`, lọc (`ProjectTasksPanel.tsx`, `TaskTable.tsx`, `TaskSearchInput.tsx`) | [ ] | [ ] | [ ] | — | |
| S7 | Tạo / sửa công việc | Manager | Form, lỗi từng ô, chọn SP, người nhận, nhãn, hạn (`TaskFormDialog.tsx`) | — | — | [ ] | [ ] | |
| S8 | Chi tiết công việc | Manager, Member | Việc con, bình luận, log giờ (khóa sau 24 giờ có icon khóa), nghiệm thu, AI gợi ý người nhận (`TaskDetailDialog.tsx`, `SubtasksSection.tsx`, `CommentsSection.tsx`, `TimeLogSection.tsx`, `ReviewSection.tsx`) | [ ] | [ ] | [ ] | [ ] | |
| S9 | Log giờ | Manager, Member | Giờ 0 hoặc âm báo lỗi dưới ô; chọn ngày (`LogTimeDialog.tsx`) | — | — | [ ] | [ ] | |
| S10 | Từ chối nghiệm thu | Manager | Lý do bắt buộc, nút màu `bad` (`RejectReviewDialog.tsx`) | — | — | [ ] | [ ] | |
| S11 | Cấu hình dự án | Manager | Cột (tối đa 8, không xóa cột Done cuối), luật chuyển, thành viên, giới hạn WIP (`ColumnsPanel.tsx`, `TransitionsPanel.tsx`, `MembersPanel.tsx`, `WipLimitControl.tsx`) | [ ] | [ ] | [ ] | [ ] | |
| S12 | Trợ lý AI phân rã | Manager | Nền khối AI `ai-bg`; xem trước, sửa, chọn rồi mới tạo; báo khi hết giờ; ghi rõ đang dùng bản giả lập nếu không có key (`features/ai/components/*`) | [ ] | — | [ ] | [ ] | |
| S13 | Công việc của tôi `/my-tasks` | Manager, Member | Danh sách theo trạng thái, mở chi tiết (`MyTasksView.tsx`) | [ ] | [ ] | [ ] | [ ] | |
| S14 | Báo cáo nhóm `/reports` | Manager, CEO | Thẻ số liệu, giờ theo người, bảng; màu mức giờ vàng/đỏ kèm ký hiệu hình khối; biểu đồ có `aria-label` (`ProjectReport.tsx`, `SummaryCards.tsx`, `HoursByAssignee.tsx`) | [ ] | [ ] | [ ] | [ ] | |
| S15 | Dashboard công ty `/company` | CEO (chỉ xem) | Không có nút ghi nào; số liệu khớp báo cáo dự án (`CompanyDashboard.tsx`, `WeekHours.tsx`) | [ ] | [ ] | [ ] | [ ] | |
| S16 | Nhân sự `/admin/users` | Admin, CEO | Tạo, sửa, gán kỹ năng; chỉ CEO thấy lựa chọn vai trò CEO (`UsersPanel.tsx`, `UserFormDialog.tsx`, `SkillsDialog.tsx`) | [ ] | [ ] | [ ] | [ ] | |
| S17 | Phòng ban `/admin/departments` | Admin, CEO | Cây cha-con; lỗi khi xóa phòng còn con hoặc còn người (`DepartmentsPanel.tsx`) | [ ] | [ ] | [ ] | [ ] | |
| S18 | Chức danh, Kỹ năng, Nhãn | Admin, CEO | Thêm, sửa, xóa; hộp xác nhận xóa; lỗi "đang được dùng" (`CatalogPanel.tsx`, `LabelsPanel.tsx`, `ConfirmDeleteDialog.tsx`) | [ ] | [ ] | [ ] | [ ] | |
| S19 | Cài đặt `/admin/settings` | Admin, CEO | Sửa hệ số SP → giờ (1–40) (`SettingsPanel.tsx`) | [ ] | — | [ ] | [ ] | |
| S20 | 404 và trang tạm | Tất cả | `NotFoundPage.tsx`, `PlaceholderPage.tsx`: có còn màn nào đang hiện "trang tạm" không? | — | — | — | — | |

### 3.3. Thành phần dùng chung (`frontend/src/shared/ui/`)

| # | Kiểm | Đạt | Ghi chú |
|---|---|---|---|
| U1 | Nút: chính / phụ / nguy hiểm / vô hiệu hóa / đang xử lý (`Button.tsx`) | [ ] | |
| U2 | Badge trạng thái đủ màu ok / warn / bad / draft / active (`Badge.tsx`) | [ ] | |
| U3 | Avatar: chữ cái đầu, kích thước 20 / 24 / 28px (`Avatar.tsx`) | [ ] | |
| U4 | Toast: thành công, lỗi, có Hoàn tác khi kéo (`shared/ui/toast/`) | [ ] | |
| U5 | Hộp thoại: đóng bằng Esc, focus nằm trong hộp, nút chính bên phải | [ ] | |
| U6 | Logo `BrandMark` bản sáng và bản tối đúng nền | [ ] | |

## Phần 4. Phân quyền trên giao diện (đăng nhập từng vai trò)

| Vai trò | Menu phải thấy | Menu **không** được thấy | Đạt | Ghi chú |
|---|---|---|---|---|
| Admin | Trang của tôi; 6 mục Quản trị | Dự án, Công việc của tôi, Báo cáo, Dashboard công ty | [ ] | |
| CEO | Trang của tôi, Dự án, Dashboard công ty, Quản trị | Công việc của tôi | [ ] | |
| Manager | Trang của tôi, Dự án, Công việc của tôi, Báo cáo | Dashboard công ty, Quản trị | [ ] | |
| Member | Trang của tôi, Dự án, Công việc của tôi | Báo cáo, Dashboard công ty, Quản trị | [ ] | |

- [ ] Với mỗi vai trò, gõ thẳng URL một màn không có quyền → thấy màn "Không có quyền", không thấy dữ liệu
- [ ] Nút ghi (Tạo, Sửa, Xóa, Kéo, Nghiệm thu) ẩn đúng với vai trò không có quyền
- [ ] Nhớ: ẩn nút chỉ là trải nghiệm; server mới chặn thật (file 17, Phần C)

## Phần 5. Danh sách điểm chưa ưng (điền khi đi hết)

| # | Màn / mục | Hiện tại | Mong muốn | Mức (cao / vừa / thấp) | Đã sửa (commit) |
|---|---|---|---|---|---|
| 1 | | | | | |
| 2 | | | | | |
| 3 | | | | | |
| 4 | | | | | |
| 5 | | | | | |

---

*Checklist do Claude soạn ngày 10/12/2026 từ `docs/design/design-system.md`, `frontend/src/app/styles/theme.css`, `frontend/src/app/layout/menu.ts` và các component trong `frontend/src`. Bảng menu theo vai trò ở Phần 4 suy ra từ `menu.ts` và ma trận quyền `authz.go:44-48`; hãy kiểm lại trên app thật.*
