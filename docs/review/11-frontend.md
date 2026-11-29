# 11 — Frontend: React 19 + TypeScript + Vite + Tailwind v4

## 1. Truy vết

| Thiết kế | Nội dung | Code |
|---|---|---|
| Mục 2.2.2–2.2.5 | React 19, TypeScript, Vite, Tailwind | `frontend/package.json`, `vite.config.ts`, `src/app/styles/theme.css` |
| Mục 4.3.1–4.3.10 | Nielsen, lưới, màu, chữ, tương tác Kanban, bốn trạng thái, truy cập | `docs/design/design-system.md`, `src/shared/ui/*` |
| Bảng 4.39 | 18 màn hình | `src/app/layout/menu.ts` (nguồn duy nhất của menu + phân quyền route), `src/pages/*` |
| YCPCN-17 | Tác vụ dài phải có chỉ báo tiến trình | `Skeleton`, `AiBlock` (đang chạy + nút Dừng) |
| YCPCN-18 | WCAG AA, không truyền thông tin chỉ bằng màu | Thanh giờ dùng **hình** (vuông / tròn / tam giác) + chữ, không chỉ màu (`HoursLevelMark`) |
| YCPCN-20 | Hiển thị giờ Việt Nam | `shared/lib/format.ts` |
| NFR-LOC (CLAUDE.md §5.13) | Mọi chữ hiển thị bằng tiếng Việt | `shared/lib/messages.ts` (~870 dòng, **một nơi duy nhất** chứa câu chữ) |

## 2. Bản đồ thư mục

```text
frontend/src/
├── main.tsx                 ← điểm vào
├── app/
│   ├── providers.tsx        ← QueryClient (staleTime 30s, không refetch khi focus), Toast, Auth
│   ├── router.tsx, routes.tsx  ← định tuyến; route tạo từ MENU
│   ├── layout/              ← AppLayout, Sidebar (236px), Topbar, menu.ts
│   └── styles/theme.css     ← token màu, chữ (Tailwind v4 @theme)
├── features/<tính năng>/    ← mỗi tính năng tự chứa:
│   ├── api/   *Api.ts (gọi http) + queries.ts (hook TanStack Query, khóa cache)
│   ├── components/          ← giao diện
│   ├── hooks/               ← logic có state (vd. useBoardDrag, useProjectSocket)
│   ├── model/               ← kiểu dữ liệu, zod schema, HÀM THUẦN (dễ test)
│   └── index.ts             ← "cửa" công khai; feature khác chỉ import qua đây
├── shared/
│   ├── api/http.ts          ← fetch bọc: gắn Bearer, tự refresh khi 401, chuẩn hóa lỗi {code, message}
│   ├── lib/                 ← format.ts, hoursLevel.ts, messages.ts, cn.ts
│   └── ui/                  ← Button, Dialog, DataTable, EmptyState, ErrorState, Skeleton, Toast, LabelChip…
├── pages/                   ← trang mỏng, ghép các feature
└── test/                    ← MSW server, render helper, fixtures
```

**Quy tắc phụ thuộc** (tương tự Clean Architecture ở backend):
- `shared` không import `features`.
- Một feature không import sâu vào feature khác.
- Ví dụ: `features/ai` nhận callback `onCreate` từ `features/tasks` chứ không gọi thẳng API công việc (quyết định C 29/11).

## 3. Bốn cơ chế cần giải thích được

### 3.1. Phiên đăng nhập (`features/auth/model/session.ts` + `shared/api/http.ts`)

- **Access token chỉ nằm trong biến của closure**, không nằm trong localStorage.
- Refresh token nằm trong cookie `HttpOnly`, do backend đặt.
- `http.ts`: response 401 thì gọi `auth.refresh()` **một lần**, rồi gửi lại request. Vẫn lỗi thì trả lỗi cho nơi gọi.
- Mọi lời gọi refresh dùng **chung một promise**. Lý do: refresh token xoay vòng, nên hai lời gọi song song sẽ bị backend coi là "dùng lại token cũ" và thu hồi cả phiên (file 01).

### 3.2. Dữ liệu từ server: TanStack Query

- Mỗi feature có `api/queries.ts` chứa **khóa cache** (ví dụ `['board', projectId]`) và hook `useXxx`.
- Ghi dữ liệu dùng `useMutation`, xong thì `invalidateQueries` để tải lại phần liên quan.
- Kanban dùng **cập nhật lạc quan**: sửa cache ngay khi thả, lỗi thì khôi phục (`useBoardDrag`, `model/boardState.ts`).

### 3.3. Realtime (`features/kanban/hooks/useProjectSocket.ts`)

- Mở `ws(s)://…/api/v1/projects/{id}/ws?access_token=…`.
- Rớt kết nối thì thử lại với **backoff tăng dần** (`backoffDelay`). Mỗi lần nối lại thì **làm mới token** và **tải lại bảng**, vì có thể đã lỡ sự kiện.
- `applyBoardEvent`:
  - `task.moved` có version mới hơn → dời thẻ ngay trong cache (nhanh, phục vụ KPI 1).
  - Sự kiện khác → `invalidate` để tải lại.
  - **Bỏ sự kiện có version ≤ bản đang có**, để không "giật" thẻ khi nhận lại sự kiện của chính mình.

### 3.4. Phân quyền giao diện (`app/layout/menu.ts`, `features/auth/components/guards.tsx`, `hooks/useCan.ts`)

- `MENU` là **một nguồn duy nhất**: cùng một `access` dùng cho cả ẩn mục sidebar lẫn chặn route khi gõ thẳng URL (`RequireAccess`).
- Đây chỉ là **trải nghiệm**, không phải bảo mật. Bảo mật thật ở backend (`CLAUDE.md` §5.1).

💬 Nếu hội đồng hỏi *"Tôi sửa JavaScript để hiện nút Duyệt thì sao?"* → backend vẫn trả 403 (`CanReview`).

## 4. Kiểm thử frontend

| Loại | Công cụ | Ví dụ |
|---|---|---|
| Hàm thuần | Vitest | `features/kanban/model/*.test.ts` (luật thả, vị trí), `shared/lib/hoursLevel.test.ts` |
| Component + API giả | Vitest + Testing Library + **MSW** (giả lập HTTP) | `features/tasks/components/TimeLog.test.tsx`, `Review.test.tsx`, `features/reports/components/ProjectReport.test.tsx` |
| E2E | Playwright | `scripts/test-cases.sh --ui` sinh ảnh minh chứng ở `docs/testing/evidence/ui/` |

```bash
cd frontend
npm run typecheck          # tsc -b, TS strict
npx vitest run             # toàn bộ
npx vitest run src/features/kanban -t "WIP"
```

## 5. Đối chiếu thiết kế giao diện

| Thiết kế (4.3) | Code | Đánh giá |
|---|---|---|
| Bảng 4.41 màu ngữ nghĩa, tương phản AA | Token trong `theme.css` theo `design-system.md`; accent `#1D4ED8` | ✅ Nên đo lại bằng công cụ tương phản (NFR-06) và chụp làm minh chứng |
| Bảng 4.42 thang chữ | 12 / 14 / 20, đậm 400 / 600, font Be Vietnam Pro | ✅ |
| Bảng 4.43 tương tác Kanban (kéo thả, bàn phím, Hoàn tác) | `@dnd-kit/core` có cảm biến bàn phím; `model/a11y.ts` đọc thông báo cho trình đọc màn hình; toast Hoàn tác | ✅ |
| Bảng 4.45 bốn trạng thái (đang tải / rỗng / lỗi / có dữ liệu) | `Skeleton`, `EmptyState`, `ErrorState` dùng chung | ✅ Kiểm từng màn: mỗi màn phải có đủ 4 trạng thái |
| Bảng 4.39: 18 màn hình | Có 10 trang trong `app/routes.tsx`: Đăng nhập, Kích hoạt, Trang chủ, Dự án, Chi tiết dự án (các tab Thông tin / Kanban / Công việc / Thành viên / Cột Kanban / Luật chuyển; báo cáo dự án mở từ trang Báo cáo), Công việc của tôi, Báo cáo nhóm, Dashboard công ty, Nhân sự & phòng ban (có tab Nhãn, Cấu hình), 404. `PlaceholderPage` chỉ còn là phương án dự phòng | ⚠️ Đối chiếu 18 màn của Bảng 4.39 với các trang/tab thực tế; màn chưa có (mẫu dự án, cấu hình AI, nhật ký hệ thống, nhập/xuất Excel…) thì đánh dấu Mở rộng |
| Artboard 01–13 | `docs/design/artboards/` **chưa có trong repo**. Agent dựng theo `design-system.md` | ⚠️ Xuất artboard vào repo để đối chiếu (việc còn tồn từ trước) |
| Artboard 13 (hộp Từ chối, hộp "Để sau / Vẫn chuyển") | Bỏ checkbox; dùng toast | ⚠️ File 08 |
| Độ phân giải tối thiểu 1366×768 | Sidebar 236px, bảng cuộn ngang | ✅ Thử bằng DevTools → Responsive 1366×768 |

## 6. Tự kiểm tra

- 🔎 Mở `app/routes.tsx` (biến `PAGES`, `SUB_PAGES`) và `menu.ts`. Lập danh sách trang và tab thực tế, rồi đối chiếu với 18 màn của Bảng 4.39.
- 🔎 Mở `http.ts`, lần theo nhánh 401 → refresh → gửi lại.
- 🔎 DevTools → Application → Local Storage: **không** có token nào.
- 🔎 Tắt mạng (Offline) khi đang mở bảng Kanban: dải "mất kết nối" hiện ra. Bật lại: bảng tự nối và tải lại.
- 🔎 Dùng phím Tab và Space/Enter để kéo một thẻ bằng bàn phím (yêu cầu truy cập, Bảng 4.46).

## 7. Câu hỏi phản biện

💬 **Vì sao không dùng Redux?**
Phần lớn state là **dữ liệu server**, và TanStack Query lo cache, tải lại, lạc quan. State thuần giao diện (bộ lọc bảng) để cục bộ trong component. Phiên đăng nhập là store nhỏ tự viết với `useSyncExternalStore`. Zustand chưa cần đến (quyết định C 19/11).

💬 **Câu chữ tiếng Việt để ở đâu, muốn thêm tiếng Anh thì sao?**
Tất cả nằm trong `shared/lib/messages.ts`. Thêm ngôn ngữ thì tách file này theo locale. Không có chuỗi nào cứng trong component (lint/review kiểm).

💬 **Kéo thả lạc quan mà server từ chối thì sao?**
`useBoardDrag` khôi phục cache về bản trước khi thả, hiện dải lỗi kèm lý do tiếng Việt từ server. 409 version thì tải lại bảng.

## Checklist

- [ ] Vẽ lại cây thư mục `features/<x>/` và nói vai trò từng thư mục con
- [ ] Giải thích 4 cơ chế ở mục 3
- [ ] Lập danh sách trang/tab thực tế và sửa Bảng 4.39
- [ ] Đo tương phản 3 cặp màu chính, chụp minh chứng
- [ ] Xuất artboard vào `docs/design/artboards/`
