# Quyết định của dự án WorkTrack

> Nguồn sự thật cho mọi lựa chọn kỹ thuật và nghiệp vụ đã chốt. Claude **không hỏi lại** những gì có trong file này.
> Mục **B** là mặc định tạm: Claude dùng luôn để không bị chặn, người dùng đổi khi review PR.
> Mục **C** là giả định Claude tự chọn trong lúc chạy — mỗi dòng ghi nhánh và lý do; người dùng duyệt khi review.

## A. Đã chốt

### Công nghệ
| Chủ đề | Quyết định |
|---|---|
| Backend | Go (phiên bản đang cài trên máy; `go.mod` ghi đúng phiên bản đó), module `github.com/BaoCool-dev/WorkTrack/backend` |
| HTTP / CSDL | chi, pgx v5 (pgxpool), sqlc (pgx/v5), goose, PostgreSQL 16 |
| Auth | golang-jwt v5, bcrypt (`golang.org/x/crypto/bcrypt`) |
| Validate | go-playground/validator v10 |
| Realtime | coder/websocket |
| ID | `github.com/google/uuid` |
| Test Go | thư viện chuẩn `testing` + `httptest`; testcontainers-go cho test tích hợp (build tag `integration`); unit test `/readyz` dùng interface `Pinger` giả lập |
| Lint Go | golangci-lint |
| Frontend | React 19, TypeScript strict, Vite, TailwindCSS v4 (`@tailwindcss/vite`), React Router |
| State | TanStack Query v5 (server state), Zustand (UI state) |
| Form | react-hook-form + zod |
| Kéo thả | dnd-kit |
| Icon | lucide-react |
| Font | `@fontsource/be-vietnam-pro`, chỉ import 400 và 600 |
| Màu & font giao diện (người dùng chốt 2026-12-13) | Giữ màu nhấn `#1d4ed8`, giữ cam `#ff8a3d`; Be Vietnam Pro cho toàn bộ chữ, Varela Round (`@fontsource/varela-round`, 400) chỉ cho chữ logo "WorkTrack" |
| Test FE | Vitest, React Testing Library, `@testing-library/jest-dom`, `@testing-library/user-event`, jsdom, MSW; E2E Playwright |
| Lint FE | ESLint (typescript-eslint, eslint-plugin-react-hooks, eslint-plugin-react-refresh), Prettier |
| Biểu đồ | Tự dựng bằng SVG/div trong `shared/ui/charts`, không thêm thư viện |
| Hạ tầng | Docker, docker compose; CI GitHub Actions |
| Package manager FE | npm (`package-lock.json` được commit) |
| Phiên bản thư viện | Bản ổn định mới nhất tại thời điểm cài, tra bằng Context7; khóa phiên bản qua `go.sum` / `package-lock.json` |

### Nghiệp vụ
Theo skill `worktrack-domain` (vai trò, công việc cha/con, WIP, Log time, nghiệm thu, công thức báo cáo) và `docs/design/design-system.md`.

### Quy trình
- Thứ tự nhánh, quy tắc nhánh Kanban: `CLAUDE.md` §7b.
- Đặt tên: `CONTRIBUTING.md` §10.

### Chỉnh CSDL sau rà soát (người dùng chốt 2026-12-12)

| Ngày | Quyết định | Phương án AI đề xuất | Lý do người dùng chọn |
|---|---|---|---|
| 2026-12-12 | Bỏ cột project_id khỏi time_log, task_review, task_move_history, notification; lọc theo dự án bằng JOIN task (đạt 3NF) | Giữ cột, thêm FK ghép (project_id, task_id) | Sửa truy vấn là việc bình thường; ưu tiên đúng chuẩn 3NF |
| 2026-12-12 | Người nhận việc phải là thành viên dự án, chặn bằng FK ghép ở CSDL | Chỉ chặn ở tầng ứng dụng | Toàn vẹn dữ liệu do CSDL tự giữ |
| 2026-12-12 | time_log.task_id đổi CASCADE sang RESTRICT (lỗi A8) | Như vậy | Không mất giờ đã log khi xóa việc |
| 2026-12-12 | Thêm nhãn riêng theo dự án (label.project_id NULL = nhãn chung) | Giữ nhãn chung, ghi khác biệt vào quyển | Thiết kế được phép điều chỉnh khi xây dựng |
| 2026-12-12 | Nhiều người cùng làm một việc (người chính, người hỗ trợ): đưa vào Hướng phát triển, chưa cài | Như vậy | Phạm vi lớn (WIP, log time, AI, báo cáo), sát ngày bảo vệ |
| 2026-12-12 | Manager phụ trách phải là thành viên dự án, chặn bằng FK ghép DEFERRABLE ở CSDL | Giữ nguyên, chỉ chuẩn bị câu trả lời | Dự án mới tạo luôn có thành viên đầu tiên là Manager |
| 2026-12-12 | workflow_transition.role tham chiếu bảng role bằng FK tới role(code), không tự liệt kê vai trò | Giữ chuỗi chữ có CHECK riêng | Danh sách vai trò chỉ nằm ở một nơi |
| 2026-12-12 | Giữ task.project_id: phi chuẩn hóa có kiểm soát | (AI đề xuất giữ) | Là điểm neo cho 3 FK ghép cùng dự án (cột, việc cha, người nhận); FK ghép chặn mọi giá trị lệch nên không có dị thường cập nhật. Khác 4 bảng đã bỏ project_id vì chúng không có gì giữ khớp |
| 2026-12-12 | Thêm activity_log (YCPCN-15): ghi mọi thao tác chính trong cùng transaction, chỉ thêm không sửa/xóa | Ghi vào Hướng phát triển | Mọi việc đều phải có log để truy vết khi có vấn đề. Không log đổi thứ tự trong cùng cột và xóa việc cha (chưa có chức năng). Thêm khóa/mở tài khoản, CEO được khóa/mở như Admin (B2). |
| 2026-12-12 | Khóa/mở tài khoản chỉ được với vai trò thấp hơn mình: CEO khóa được mọi vai trò, Admin chỉ khóa Manager và Member; không tự khóa mình, không khóa Admin cuối cùng | Code: account.requireLockableRole, frontend canLockRole | Giữ đúng phân cấp, Admin không được vô hiệu hóa CEO |
| 2026-12-12 | Khóa tài khoản có hiệu lực ngay: mỗi request kiểm lại trạng thái, đóng WebSocket của người bị khóa | Middleware auth, hub WebSocket | Khóa mà vẫn thao tác được thì chức năng khóa mất ý nghĩa |

## B. Mặc định tạm (dùng ngay, người dùng có thể đổi)
| # | Chủ đề | Mặc định | Ảnh hưởng nhánh |
|---|---|---|---|
| B1 | Quy đổi Story Point → giờ | **1 SP = 4 giờ**, là tham số cấu hình hệ thống (Admin sửa được), không hard-code | tasks, reports |
| B2 | Quyền CEO | CEO có **toàn bộ quyền của Admin** + xem mọi dự án; riêng Dashboard toàn công ty chỉ xem | auth, mọi nhánh |
| B3 | Tên gói tầng ứng dụng | `internal/application` | scaffold |
| B4 | JWT | Access 15 phút, Refresh 7 ngày, HS256, xoay vòng refresh token mỗi lần làm mới; Access trong bộ nhớ React; Refresh trong cookie `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth` | auth |
| B5 | Ngưỡng màu giờ | Vượt `< 20%` vàng, `≥ 20%` đỏ | tasks, reports |
| B6 | Mã lỗi | API trả mã chữ (`TASK_WIP_LIMIT`) + thông điệp tiếng Việt; UI hiện thông điệp, mã chữ đặt trong phần "Chi tiết" để báo lỗi | mọi nhánh |
| B7 | Kích hoạt tài khoản | Token kích hoạt hiệu lực 72 giờ, lưu dạng hash; môi trường dev gửi email qua Mailpit (container trong docker compose) | auth |
| B8 | Mật khẩu | Tối thiểu 8 ký tự, có chữ và số; khóa đăng nhập 15 phút sau 5 lần sai liên tiếp | auth |
| B9 | Phân trang | `?page=1&pageSize=20`, tối đa 100; trả `{items, page, pageSize, total}` | mọi danh sách |
| B10 | Múi giờ | Lưu UTC, hiển thị `Asia/Ho_Chi_Minh` | mọi nhánh |
| B11 | Dữ liệu mẫu | `make seed` tạo 1 tài khoản mỗi vai trò + 2 dự án mẫu, tên người Việt giả; mật khẩu dev in ra màn hình, không commit | auth trở đi |
| B12 | Môi trường dev trên máy | **Chưa dùng Docker ở máy.** PostgreSQL 16 và Mailpit cài bằng Homebrew (`localhost:5432`, SMTP `localhost:1025`, xem thư `http://localhost:8025`), cấu hình qua `.env`. Thêm `make dev-local` (API `go run` + web `npm run dev`, không cần Docker). Test tích hợp testcontainers và `docker build` chạy trong CI; trong báo cáo gate ghi "⏳ chạy trong CI" và kiểm tra job CI xanh thay cho chạy ở máy. `make dev`/`docker-compose.yml` giữ nguyên cho khi có Docker | auth trở đi |

## C. Giả định Claude tự chọn khi chạy
| Ngày | Nhánh | Giả định | Lý do | Người dùng duyệt |
|---|---|---|---|---|
| 2026-11-19 | chore/scaffold | Ghim `typescript ~6.0.3` thay vì bản 7.x mới nhất | typescript-eslint chỉ hỗ trợ peer `<6.1`; giữ ESLint theo mục A | |
| 2026-11-19 | chore/scaffold | Tra phiên bản qua registry (npm, proxy.golang.org, Docker Hub) và tài liệu chính thức thay cho Context7 | Phiên làm việc không có Context7 MCP; người dùng đã đồng ý trong phiên | |
| 2026-11-19 | chore/scaffold | Thêm biến môi trường `CORS_ORIGIN` (mặc định `http://localhost:5173`, một origin) | FE (5173) gọi API (8080) khác origin; Claude không sửa được `.env.example` → người dùng tự thêm dòng này | |
| 2026-11-19 | chore/scaffold | `make lint` gọi `npm run typecheck` (`tsc -b`) thay cho `tsc --noEmit` | tsconfig gốc chỉ có `references`, `tsc --noEmit` không kiểm tra file nào | |
| 2026-11-19 | chore/scaffold | Test tích hợp testcontainers và docker build chỉ chạy trong CI | Máy dev chưa cài Docker | |
| 2026-11-19 | feature/auth | Giới hạn tần suất bằng token bucket trong bộ nhớ, khóa theo IP lấy từ `RemoteAddr` (không tin `X-Forwarded-For`): đăng nhập/kích hoạt 10 lượt, hồi 1 lượt/6 giây; làm mới 30 lượt, hồi 1 lượt/2 giây; vượt → 429 `RATE_LIMITED` + `Retry-After` | Một tiến trình API, không cần Redis; tránh giả mạo IP qua header | |
| 2026-11-19 | feature/auth | Kiểm tra token kích hoạt bằng `POST /auth/activation/verify` (token trong body) thay vì GET có query | Không để token lọt vào URL, log truy cập, lịch sử trình duyệt | |
| 2026-11-19 | feature/auth | Cookie refresh luôn `Secure`, không có cờ tắt cho dev | Chrome/Firefox coi `http://localhost` là ngữ cảnh an toàn; giữ nguyên B4 | |
| 2026-11-19 | feature/auth | Biến môi trường mới: `JWT_SECRET` (bắt buộc, ≥ 32 byte), `ACCESS_TOKEN_TTL` (mặc định 15m), `APP_BASE_URL`, `SMTP_HOST/PORT/FROM/USERNAME/PASSWORD` (mặc định Mailpit `localhost:1025`) | Claude không sửa được `.env.example`/`.env` → người dùng tự thêm (sinh secret: `openssl rand -hex 32`) | |
| 2026-11-19 | feature/auth | `make seed` chỉ tạo 4 tài khoản; 2 dự án mẫu của B11 dời sang nhánh feature/projects | Bảng dự án chưa tồn tại ở CF-01 | |
| 2026-11-19 | feature/auth | Mật khẩu seed sinh ngẫu nhiên mỗi lần chạy (chạy lại = đặt lại mật khẩu) | Không có mật khẩu cố định nào nằm trong repo | |
| 2026-11-19 | feature/auth | Thêm `react-hook-form` 7.92 + `zod` 4.6 + `@hookform/resolvers` 7.0 (MIT) cho form đăng nhập/kích hoạt; `lucide-react` 1.76 (ISC) cho icon; `msw` 3.0 (MIT, dev) giả lập API trong test | Đều nằm trong danh sách đề xuất của `frontend/CLAUDE.md`; ISC tương đương MIT | |
| 2026-11-19 | feature/auth | Chưa cài `zustand` | CF-01 không có UI state dùng chung; phiên đăng nhập là store nhỏ tự viết dùng `useSyncExternalStore` | |
| 2026-11-19 | feature/auth | `shared/ui` ở nhánh này chỉ dựng component CF-01 dùng tới (Button, Input, Badge, Avatar, Toast, Dialog, EmptyState, ErrorState, Skeleton, AppShell); các component còn lại và `format.ts`/`hoursLevel.ts` dựng ở nhánh đầu tiên cần chúng | Một nhánh một tính năng; tránh code chưa dùng, chưa có màn hình để kiểm | |
| 2026-11-19 | feature/auth | `useCan(permission)` chỉ nhận mã quyền theo vai trò, chưa có tham số `resource` (quyền theo dự án) | Quyền theo dự án chưa tồn tại ở CF-01; thêm tham số khi làm feature/projects | |
| 2026-11-19 | feature/auth | Menu + route guard dùng chung một bảng `app/layout/menu.ts`; các mục chưa có màn hình (Dự án, Công việc của tôi, Báo cáo, Dashboard, Nhân sự) trỏ tới trang giữ chỗ | Sidebar và guard không lệch nhau; route có sẵn để kiểm phân quyền UI ngay từ CF-01 | |
| 2026-11-19 | feature/auth | Khối "Giờ của tôi tuần này" ở đáy sidebar dời sang feature/logtime (CF-08) | Chưa có dữ liệu Log time | |
| 2026-11-19 | feature/auth | Trang kích hoạt đọc token từ URL rồi xóa ngay khỏi thanh địa chỉ (`replace`) | Không để token ở lịch sử trình duyệt / Referer | |
| 2026-11-19 | feature/auth | Làm mới token lỗi mạng khi đang đăng nhập → giữ phiên, thử lại ở lần sau; lỗi khác (401…) → về trạng thái chưa đăng nhập | Mất mạng thoáng qua không đá người dùng ra | |
| 2026-11-19 | feature/auth | Thư mục `docs/design/artboards/` chưa có trong repo → app shell, đăng nhập, kích hoạt dựng theo `design-system.md` §4–§8 | Người dùng cần xuất artboard để soát lại | |
| 2026-11-20 | feature/auth | Xoay vòng refresh token (thu hồi cũ + chèn mới) chưa bọc transaction `TxManager`; lỗi giữa hai bước → người dùng phải đăng nhập lại | Hậu quả chỉ là mất phiên, không lộ quyền; thêm `TxManager` ở nhánh đầu tiên cần transaction nhiều bảng | |
| 2026-11-20 | feature/auth | Chưa có thời gian ân hạn khi nhiều tab cùng làm mới token (tab chậm dùng lại token cũ → thu hồi cả họ, phải đăng nhập lại) | Ưu tiên phát hiện dùng lại token (B4); desktop nội bộ ít mở nhiều tab | |
| 2026-11-20 | feature/auth | Hoãn: bẫy focus trong `Dialog`, `Button` có prop `disabledReason`, nút "Hoàn tác" trên Toast | CF-01 chưa có hộp thoại/nút vô hiệu/thao tác đảo được; làm ở nhánh đầu tiên dùng | |
| 2026-11-20 | feature/auth | SMTP chưa bắt buộc TLS; chưa có job dọn `refresh_token` hết hạn; mã 423 (khóa) cho phép đoán email có tồn tại; bộ giới hạn tần suất chưa gom IPv6 theo /64 và chưa dọn bucket cũ | Môi trường dev dùng Mailpit; quy mô SME một tiến trình; 423 là yêu cầu UX của B8. Ghi lại để xử lý trước khi triển khai thật | |
| 2026-11-20 | feature/auth | Màn tạo tài khoản (Admin) thuộc CF-02 → ở CF-01 kiểm luồng tạo tài khoản qua API, UI kiểm từ bước email kích hoạt trở đi | Một nhánh một tính năng | |
| 2026-11-20 | feature/org | Email chỉ đọc sau khi tạo tài khoản: `PUT /users/{id}` từ chối trường `email` (400) | Email là định danh đăng nhập và đích của link kích hoạt; đổi email cần luồng xác minh riêng (ngoài phạm vi Lõi) | |
| 2026-11-20 | feature/org | Đổi cha phòng ban: kiểm vòng lặp trên ảnh chụp cây đọc trong use case, chưa khóa bảng; hai Admin đổi cha chéo nhau cùng lúc có thể tạo vòng | Chưa có `TxManager`; SME ít Admin, thao tác hiếm. Thêm khóa/transaction khi có `TxManager` | |
| 2026-11-20 | feature/org | Lọc nhân sự theo phòng ban gồm cả phòng ban con (CTE đệ quy) | Phù hợp kỳ vọng "xem cả khối" khi chọn phòng ban cha | |
| 2026-11-20 | feature/org | Chỉ CEO sửa được tài khoản CEO; không ai tự đổi vai trò của chính mình (422 `USER_CANNOT_CHANGE_OWN_ROLE`) | Tránh Admin tự hạ/nâng quyền hoặc sửa tài khoản cấp cao hơn | |
| 2026-11-20 | feature/org | Endpoint đọc phòng ban/chức danh/kỹ năng yêu cầu quyền `ManageOrg` (Admin, CEO); Manager/Member chưa đọc được | CF-02 chỉ có màn Admin; mở quyền đọc khi nhánh sau cần (vd. gợi ý nhân sự CF-12) | |
| 2026-11-20 | feature/org | Hồ sơ kỹ năng tối đa 50 kỹ năng/người (422 `SKILL_TOO_MANY`); `PUT /users/{id}/skills` thay toàn bộ | Chặn payload quá lớn; thay toàn bộ đơn giản hơn PATCH từng dòng | |
| 2026-11-20 | feature/org | Thông báo lỗi trùng email đổi thành "Email đã tồn tại" (mã `EMAIL_TAKEN` giữ nguyên) | Theo đúng câu chữ trong yêu cầu CF-02 | |
| 2026-11-20 | feature/org | `docs/design/artboards/` vẫn chưa có → màn Nhân sự & phòng ban dựng theo `design-system.md` | Người dùng cần xuất artboard 10 để soát lại | |
| 2026-11-20 | feature/org | Xóa phòng ban/chức danh/kỹ năng bị chặn khi còn phòng ban con hoặc còn người dùng tham chiếu (409) thay vì xóa lan | Không làm mất dữ liệu nhân sự ngoài ý muốn | |
| 2026-11-20 | feature/org | Màn Nhân sự: tab lưu ở `?tab=`; ô tìm kiếm debounce 300 ms; bảng hiện tối đa 3 kỹ năng rồi `+n` | Quay lại đúng tab khi tải lại trang; giảm số request khi gõ; giữ bảng gọn ở 1366px | |
| 2026-11-20 | feature/projects | `docs/design/artboards/` vẫn chưa có → màn Dự án và Chi tiết dự án dựng theo `design-system.md` | Người dùng cần xuất artboard tương ứng để soát lại | |
| 2026-11-20 | feature/projects | Admin không xem dự án (danh sách 403, chi tiết 404); Member chỉ thấy dự án mình là thành viên; CEO thấy tất cả, chỉ xem | Admin không tạo/tham gia dự án (CLAUDE.md §5.3); CEO chỉ xem (§5.2) | |
| 2026-11-20 | feature/projects | Người ngoài dự án xem/sửa dự án nhận 404 `PROJECT_NOT_FOUND` thay vì 403 | Không lộ sự tồn tại của dự án | |
| 2026-11-20 | feature/projects | Manager phụ trách cố định là người tạo dự án; chỉ người này sửa cấu hình (chưa có chức năng đổi Manager) | CF-03 không yêu cầu bàn giao dự án; giữ phân quyền đơn giản | |
| 2026-11-20 | feature/projects | Dự án mới có sẵn 5 cột (Backlog, To Do, In Progress, Chờ nghiệm thu, Done) + luật chuyển mặc định, tạo trong 1 transaction qua port `Transactor` | Đúng yêu cầu "luật mặc định"; port giữ application không import pgx | |
| 2026-11-20 | feature/projects | `taskCount` của cột luôn 0 cho tới khi có bảng công việc (CF-06); xóa cột có việc trả 409 `COLUMN_HAS_TASKS` | Kiểm tra sẵn để CF-06 chỉ cần nối truy vấn đếm | |
| 2026-11-20 | feature/projects | Vị trí cột đánh lại liên tục 0..n-1 sau xóa; đổi thứ tự qua `PUT /projects/{id}/column-order` nhận đủ danh sách id (ràng buộc unique DEFERRABLE) | Một request, không trạng thái trung gian sai thứ tự | |
| 2026-11-20 | feature/projects | Đổi thứ tự cột bằng nút lên/xuống; luật chuyển sửa bằng ma trận ô đánh dấu theo vai trò, ô Member vào/ra nhóm done bị khóa (server cũng chặn `TRANSITION_MEMBER_TO_DONE`) | Không thêm dnd-kit ở nhánh này; kéo thả để dành feature/kanban | |
| 2026-11-20 | feature/projects | Thêm được người dùng đang "Chờ kích hoạt" vào dự án; chỉ Manager/Member, không thêm Admin/CEO | Manager chuẩn bị đội trước khi mọi người kích hoạt xong | |
| 2026-11-20 | feature/projects | Route `/api/v1/projects/*` chỉ yêu cầu đăng nhập, quyền kiểm trong service (`authz`); ngày gửi/nhận dạng `YYYY-MM-DD` | Quyền phụ thuộc thành viên dự án nên phải kiểm ở tầng application | |
| 2026-11-20 | feature/projects | Seed tạo 2 dự án mẫu (B11) cho Manager mẫu, thêm Member mẫu làm thành viên, idempotent theo tên | Có dữ liệu demo ngay sau `make seed` | |
| 2026-11-20 | feature/projects | FE: thêm quyền `projects.view_own`; badge trạng thái: Mới tạo=draft, Đang tiến hành=active, Hoàn thành=ok, Tạm dừng=warn, Đã hủy=bad; trang chi tiết là route con `/projects/:projectId` dưới cùng guard menu | Ánh xạ theo nghĩa màu trong design-system | |
| 2026-11-20 | feature/projects | Chuyển `OrgTable` thành `shared/ui/DataTable`; thêm `formatDate`/`formatTimestampDate` vào `shared/lib/format.ts` | Dùng chung giữa admin và projects; định dạng ngày chỉ qua format.ts (frontend/CLAUDE.md) | |
| 2026-11-20 | feature/tasks | Tab "Nhãn" và "Cấu hình" (hệ số B1) đặt trong trang Quản trị `/admin/users`, ghép qua prop `AdminOrgView.extraTabs` | Cùng nhóm quyền Admin/CEO; tránh feature admin import feature tasks | |
| 2026-11-20 | feature/tasks | Trang "Công việc của tôi" `/my-tasks` chỉ xem (panel chi tiết không có nút Sửa); Manager sửa công việc ở trang dự án | Giữ một nơi sửa, đủ ngữ cảnh thành viên dự án cho ô người nhận | |
| 2026-11-20 | feature/tasks | Story Point theo thang Fibonacci 1, 2, 3, 5, 8, 13, 21 (FE chọn từ danh sách; BE chặn ngoài thang bằng `TASK_STORY_POINT_INVALID`) | Thang phổ biến trong Scrum, nằm trong CHECK 1–100 của CSDL | |
| 2026-11-20 | feature/tasks | Member chỉ nhận việc cha chưa có người nhận ở cột thuộc nhóm `todo` (mọi cột todo, không riêng "Backlog"); nhận việc chỉ gán người, không đổi cột | Chuyển cột để dành feature/kanban; khóa dòng `FOR UPDATE` tránh hai người cùng nhận | |
| 2026-11-20 | feature/tasks | Giới hạn: tiêu đề ≤ 200 ký tự, mô tả ≤ 5000, tối đa 10 nhãn/việc, hệ số B1 từ 1 đến 40 giờ/SP (số nguyên) | Đủ dùng thực tế, chặn dữ liệu bất thường; khớp FE (zod) và BE (domain) | |
| 2026-11-20 | feature/tasks | Admin và CEO quản lý danh mục nhãn và hệ số B1 (quyền `org.manage`/`settings.manage`); mọi vai trò đã đăng nhập xem được | Cấu hình cấp công ty, cùng nhóm với Nhân sự & phòng ban | |
| 2026-11-20 | feature/tasks | Chip WIP ở "Công việc của tôi" chỉ hiển thị số việc cha đang làm (`WIP n`), chưa có giới hạn/chặn | Phạm vi CF-06: WIP không chặn; giới hạn và hộp thoại chặn làm ở feature/kanban | |
| 2026-11-21 | docs/manual-testing | Mật khẩu mẫu trong hướng dẫn kiểm thử thủ công ghi dạng `<MK_ADMIN>`, `<MK_CEO>`, `<MK_MANAGER>`, `<MK_MEMBER>`; người đọc lấy từ output `make seed` | `make seed` sinh mật khẩu mới mỗi lần; không đưa mật khẩu vào repo (CLAUDE.md §5.10) | |
| 2026-11-21 | docs/manual-testing | Kiểm chứng tài liệu bằng script tạm ngoài repo, chạy tuần tự mọi khối bash/sql trên CSDL dev; khối tương tác hoặc xóa dữ liệu đánh dấu `verify:skip` và không chạy | Gate nhánh tài liệu = "mọi lệnh và SQL chạy được"; phiên tự chạy không được xóa dữ liệu | |
| 2026-11-21 | docs/manual-testing | Dọn dữ liệu thử (§7.3) chỉ kiểm bằng `BEGIN … ROLLBACK`; reset toàn bộ (§7.4 `goose reset`) không chạy, chỉ kiểm cú pháp bằng `goose --help` | Không xóa dữ liệu trong phiên tự chạy; tạo CSDL nháp bị chặn quyền | |
| 2026-11-21 | docs/manual-testing | Các câu `LIKE` có chữ tiếng Việt trong SQL dọn dữ liệu thêm `COLLATE "C"` | Trên macOS, `LIKE 'Khối thử %'` dưới `en_US.UTF-8` làm tiến trình PostgreSQL bị hủy (assertion libc `collate.c`); so theo byte tránh được lỗi, kết quả lọc không đổi | |
| 2026-11-21 | feature/kanban | Hub realtime chạy trong bộ nhớ một tiến trình (phòng theo dự án, bộ đệm 32 sự kiện/client); client chậm bị đóng 1008 và tự kết nối lại + tải lại bảng | SME một instance API; không thêm Redis/hàng đợi ngoài danh sách mục A | |
| 2026-11-21 | feature/kanban | Access token WebSocket đi qua query `?access_token=`; logger chỉ ghi `URL.Path` nên token không vào log | WebSocket trình duyệt không đặt được header `Authorization`; token truy cập sống ngắn | |
| 2026-11-21 | feature/kanban | Trường `version` trong sự kiện là version của công việc (tăng mỗi lần sửa/chuyển), không phải số thứ tự theo dự án; client bỏ sự kiện có version ≤ bản đang có | Đủ để chống áp sự kiện cũ lên thẻ; không cần bộ đếm toàn dự án | |
| 2026-11-21 | feature/kanban | WIP đếm theo người nhận việc trong từng dự án; kiểm khi kéo vào nhóm `in_progress` từ nhóm khác, khi nhận việc và khi đổi người nhận của việc đang làm; giới hạn cấu hình 1–20 | WIP là giới hạn cá nhân; đổi người nhận là đường vòng để vượt WIP nếu không kiểm | |
| 2026-11-21 | feature/kanban | Trên bảng, Member (và Manager không phụ trách dự án) chỉ kéo được thẻ đang giao cho chính mình (403 `TASK_NOT_ASSIGNEE`); Manager phụ trách kéo mọi thẻ theo luật Manager | Member không thao tác thay người khác (CLAUDE.md §5.3); chỉ Manager phụ trách quyết định luồng của dự án | |
| 2026-11-21 | feature/kanban | Đổi thứ tự đánh số lại toàn bộ cột đích (0..n-1) trong cùng transaction, khóa dòng dự án trước rồi tới dòng công việc | Mỗi cột ít thẻ (bảng tối đa 500 việc); thứ tự khóa cố định tránh deadlock khi hai người cùng kéo | |
| 2026-11-21 | feature/kanban | Lịch sử chuyển cột (`task_move_history`) chỉ ghi khi đổi cột, không ghi khi đổi thứ tự trong cột; cột cũ/mới không có khóa ngoại tới `board_column` | Lịch sử dùng cho báo cáo luồng; xóa cột không làm mất lịch sử | |
| 2026-11-21 | feature/kanban | Thêm `@dnd-kit/core` 6.3.1 (MIT) cho kéo thả; không thêm `@dnd-kit/sortable` | Thư viện kéo thả đề xuất trong frontend/CLAUDE.md, có cảm biến bàn phím; tự tính vị trí thả nên không cần gói sortable | |
| 2026-11-21 | feature/kanban | Artboard 02, 04, 13 nêu trong yêu cầu không có trong `docs/design/artboards/`; bảng Kanban dựng theo design-system §6 (thẻ, cột, vùng thả, chip WIP) | Không có bản vẽ để đối chiếu; design-system là nguồn chuẩn còn lại | |
| 2026-11-21 | feature/kanban | Mốc giờ trên thẻ (HoursLevelMark) hiện 0 giờ cho tới khi có Log time (CF-08) | Chưa có dữ liệu giờ; giữ chỗ để không phải đổi bố cục thẻ ở nhánh sau | |
| 2026-11-21 | feature/kanban | Bộ lọc nhãn/người nhận của bảng giữ trong state cục bộ, không đưa lên URL | Đơn giản, đủ cho một phiên làm việc; tránh thêm đồng bộ query string | |
| 2026-11-21 | feature/kanban | Chỉ báo trực tuyến và dải mất kết nối đặt trong vùng bảng, không ở thanh đầu trang | Trạng thái realtime chỉ có nghĩa trên màn hình bảng | |
| 2026-11-21 | feature/kanban | Nút "+" tạo việc chỉ ở cột đầu tiên, chỉ Manager phụ trách thấy | Việc mới luôn bắt đầu ở cột đầu (Backlog); Admin/Member không tạo việc cha (CLAUDE.md §5.3) | |
| 2026-11-21 | feature/kanban | Thả lên một thẻ: kéo xuống trong cùng cột chèn SAU thẻ đích, các trường hợp khác chèn TRƯỚC; thả vào khoảng trống chèn cuối cột | Khớp cảm giác kéo thả thông thường; tránh thẻ "không nhúc nhích" khi kéo xuống một bậc | |
| 2026-11-21 | feature/kanban | Tab "Kanban" đặt ngay sau tab "Thông tin" trong chi tiết dự án; "Hoàn tác" chỉ hiện khi đường quay lại hợp lệ theo luật | Bảng là màn làm việc chính; không hứa hoàn tác mà server sẽ từ chối | |
| 2026-11-21 | feature/kanban | Script KPI 1 viết bằng Node (`scripts/kpi/kanban-sync-latency.mjs`), dùng `fetch`/`WebSocket` có sẵn, không thêm dependency; đo từ trước POST move tới lúc client B nhận `task.moved` đúng version; thẻ đo riêng kéo qua lại Backlog ↔ To Do | Không cần cài gì thêm; hai cột nhóm Cần làm nên không đụng WIP hay dữ liệu nghiệm thu | |
| 2026-11-21 | feature/kanban | WebSocket chỉ kiểm token và quyền thành viên lúc kết nối; chưa tự đóng khi token hết hạn hoặc khi bị gỡ khỏi dự án (tồn đọng, issue #9) | Giống mặc định phổ biến; kết nối là chỉ đọc sự kiện, mọi thao tác ghi vẫn qua REST có kiểm quyền | |
| 2026-11-21 | feature/kanban | Access token truyền qua `?access_token=` khi nâng cấp WebSocket (trình duyệt không đặt được header Authorization) | Cách phổ biến nhất; token ngắn hạn, server không log query string; có thể đổi sang vé một lần sau | |
| 2026-11-27 | feature/subtasks | Con 1 cấp chặn bằng trigger `trg_task_one_level` (cha phải là việc gốc; việc đã có con không thành con) | CHECK không tham chiếu dòng khác; chốt ở CSDL để không phụ thuộc tầng ứng dụng | |
| 2026-11-27 | feature/subtasks | Người tạo con: Manager phụ trách hoặc người nhận của việc cha; con nhận luôn người nhận của cha, nằm ở cột Cần làm đầu tiên. Người chuyển/xóa con: Manager phụ trách hoặc người nhận của việc cha (quyền đi theo cha; cha giao lại thì người mới quản các con). Chuyển con ghi `task_move_history`; chuyển vào cột hiện tại là no-op. Con chuyển được sang mọi cột của dự án (kể cả Hoàn thành), không qua `workflow_transition` | Khớp quy tắc "Member tự tạo, tự chuyển" (§5.4); Member không giao việc cho người khác (§5.3) | |
| 2026-11-27 | feature/subtasks | Con không phát sự kiện realtime và không tạo thông báo giao việc; frontend tự làm mới danh sách con sau thao tác | Con không hiện trên bảng Kanban (bảng chỉ có việc cha); giảm phạm vi | |
| 2026-11-27 | feature/subtasks | Bình luận: ai xem được dự án thì đọc; chỉ Manager/Member là thành viên dự án được viết; 1–2000 ký tự; không sửa/xóa bình luận | Bản tối thiểu cho CF-07; CEO/Admin chỉ xem | |
| 2026-11-27 | feature/subtasks | Thông báo `task_commented` gửi người nhận + người tạo công việc (bỏ trùng, bỏ tác giả; với việc con, "người nhận" là người nhận hiện tại của việc cha); `task_assigned` khi tạo/sửa việc cha đổi sang người nhận mới khác người thao tác; `review_rejected` chỉ định nghĩa sẵn, CF-09 gọi | Ba trường hợp đề bài; người gây ra không cần tự nhận thông báo | |
| 2026-11-27 | feature/subtasks | Chuông thông báo hỏi số chưa đọc mỗi 30 giây (TanStack Query `refetchInterval`), không đẩy qua WebSocket | WebSocket hiện theo phòng dự án; polling đơn giản, đủ cho đồ án | |
| 2026-11-27 | feature/subtasks | Xóa việc con xác nhận ngay trong danh sách (nút "Xóa" → hàng hỏi lại "Xóa"/"Hủy"), không mở hộp thoại thứ hai chồng lên hộp chi tiết | Tránh hộp thoại lồng nhau; vẫn có bước xác nhận | |
| 2026-11-27 | feature/subtasks | Độ dài bình luận đếm theo code point (FE `Array.from`, BE `utf8.RuneCountInString`) | Hai phía đếm giống nhau với tiếng Việt có dấu và emoji | |
| 2026-11-27 | feature/subtasks | Chuông vẫn hiện thông báo cũ (tên công việc/dự án) sau khi người dùng bị gỡ khỏi dự án; mở công việc vẫn bị chặn 404 | Thông báo là bản ghi gửi riêng cho người đó lúc còn quyền; mức lộ thấp, giữ đơn giản | |
| 2026-11-27 | feature/subtasks | Kiểm vai trò viết việc con/bình luận (Manager/Member) tạm nằm ở `domain.CheckSubtaskActor`/`CanComment`, chưa gom vào ma trận `authz` (tồn đọng, xem gate) | Hành vi đúng và có test; gom lại là refactor, không đổi kết quả | |
| 2026-11-27 | feature/subtasks | Tạo/chuyển/xóa con không phụ thuộc trạng thái việc cha; CF-09 (nghiệm thu) quyết định có khóa sau nghiệm thu hay không | Ngoài phạm vi CF-07 | |
| 2026-11-28 | feature/logtime | Ô số giờ là ô chữ (`inputMode="decimal"`), nhận dấu phẩy hoặc chấm ("1,5"), làm tròn về phút (`Math.round(h*60)`); API chỉ nhận số phút nguyên 1–1440 | Người Việt gõ dấu phẩy thập phân; `type=number` từ chối "1,5" tùy trình duyệt | |
| 2026-11-28 | feature/logtime | Người được log: người nhận việc gốc (việc con → người nhận việc cha) hoặc Manager phụ trách dự án; CEO/Admin không log. Chỉ người ghi được xóa log của mình | Khớp R về Member không thao tác thay người khác; Manager cần ghi bù | |
| 2026-11-28 | feature/logtime | Ngày làm việc tính theo giờ Việt Nam (UTC+7), không cho ngày tương lai và trước ngày tạo công việc; mặc định hôm nay | Doanh nghiệp một múi giờ; tránh log "trước" khi có việc | |
| 2026-11-28 | feature/logtime | Việc Done quá 24 giờ: server trả 409 `TIME_LOG_CLOSED`, hộp Log giờ thay form bằng khối khóa (design-system §7); luật áp cả khi ghi vào việc con của việc cha đã Done | Giữ số liệu báo cáo ổn định sau nghiệm thu | |
| 2026-11-28 | feature/logtime | Khối "Giờ của tôi tuần này" ở sidebar tiếp tục dời sang feature/reports (CF-10) | Cần truy vấn tổng hợp theo tuần — thuộc báo cáo; CF-08 tập trung ghi/xem log | |
| 2026-11-28 | feature/logtime | Luật Done quá 24 giờ xét cả chính việc con: việc con đã ở nhóm done quá 24 giờ cũng không nhận log, dù việc cha còn mở | Nhất quán một luật cho mọi đầu việc; Member muốn ghi thêm thì chuyển con về cột đang làm | |
| 2026-11-28 | feature/logtime | Mốc "Done lúc" lấy từ lần chuyển vào nhóm done gần nhất (chỉ tính khi đi từ ngoài nhóm done vào); thiếu lịch sử thì dùng `updated_at`. Hạn chế: đổi `status_group` của cột sau khi đã có việc thì mốc có thể lệch | Dữ liệu chuyển cột đã có ở CF-04; đổi nhóm cột là thao tác hiếm của Manager | |
| 2026-11-28 | feature/logtime | Manager không xóa log của người khác (chỉ người ghi tự xóa); sửa log chưa có — xóa rồi ghi lại | Giữ dấu vết trách nhiệm; phạm vi Lõi không yêu cầu sửa log | |
| 2026-11-28 | feature/review | Cột "Chờ nghiệm thu" xác định theo vị trí: cột cuối của nhóm `in_progress`; Nghiệm thu chuyển sang cột đầu nhóm `done`, Từ chối chuyển về cột đầu nhóm `in_progress` | Không thêm cờ mới cho cột; khớp bộ cột mặc định và luật chuyển đã có | |
| 2026-11-28 | feature/review | Duyệt/Từ chối gọi lại đúng luật chuyển cột Kanban (`workflow_transition`, WIP, `version`, lịch sử chuyển) và ghi thêm một dòng `task_review`; chỉ Manager phụ trách dự án được nghiệm thu (Manager khác, Member, CEO → 403; Admin → 404 như Kanban) | Không viết lại luật; bảo đảm một nguồn sự thật cho việc đổi cột | |
| 2026-11-28 | feature/review | Lý do từ chối bắt buộc, 1–500 ký tự sau khi cắt khoảng trắng (CHECK ở CSDL); Nghiệm thu không lưu lý do | Đủ để Member sửa; nhất quán độ dài ghi chú Log time | |
| 2026-11-28 | feature/review | Việc con chưa xong chỉ cảnh báo (toast khi kéo vào Chờ nghiệm thu, dòng nhắc ở khối Nghiệm thu), không chặn; sau nghiệm thu không khóa việc con | Đề bài: cảnh báo nhưng vẫn cho chuyển; Manager quyết định | |
| 2026-11-28 | feature/review | Công thức tỷ lệ làm lại để CF-10/11 tính từ `task_review` (số lần `rejected`); nhánh này chỉ lưu dữ liệu | Báo cáo thuộc nhánh feature/reports | |
| 2026-11-28 | feature/review | FK cột của `task_review` đổi sang ON DELETE RESTRICT (migration mới); xóa cột đã có lịch sử nghiệm thu → 409 `COLUMN_HAS_REVIEWS` | Không mất bằng chứng tính tỷ lệ làm lại khi Manager sửa bảng | |
| 2026-11-28 | feature/review | Hộp thoại Từ chối bỏ checkbox "Trả thẻ về cột Đang làm và thông báo cho người nhận" của artboard 13 | Server luôn trả việc về cột đầu nhóm `in_progress` và luôn báo người nhận; checkbox không có tác dụng | |
| 2026-11-28 | feature/review | Việc con chưa xong: dùng toast cảnh báo khi kéo và dòng nhắc ở khối Nghiệm thu thay cho hộp thoại "Để sau / Vẫn chuyển" của artboard 13 | Đề bài chỉ yêu cầu cảnh báo, không chặn; giữ thao tác kéo thả một bước, vẫn cho Hoàn tác | |
| 2026-11-28 | feature/reports | Tỷ lệ tuân thủ = đúng hạn ÷ tổng việc gốc Done (theo skill `worktrack-domain`); việc Done không hạn vào mẫu số, không vào tử số; so hạn theo ngày lịch giờ VN | So theo ngày tránh lệch múi giờ UTC; sửa sau review — bản đầu bỏ việc không hạn khỏi mẫu số, trái công thức skill | |
| 2026-11-28 | feature/reports | Mẫu số 0 (chưa có việc Done, chưa nghiệm thu việc nào) → API trả `null`, UI hiện "—" | Tránh hiện 0% hoặc 100% gây hiểu sai | |
| 2026-11-28 | feature/reports | Tỷ lệ làm lại = số việc gốc bị trả lại ≥ 1 lần ÷ số việc gốc đã qua nghiệm thu, đọc từ `task_review` | Nối tiếp giả định của feature/review | |
| 2026-11-28 | feature/reports | Mục tiêu "Giờ của tôi tuần này" cố định 40 giờ, tuần thứ Hai–Chủ nhật giờ VN; widget chỉ hiện cho Manager và Member | Đề bài chưa có cấu hình giờ chuẩn; Admin/CEO không log time | |
| 2026-11-28 | feature/reports | Endpoint: `GET /projects/{id}/reports`, `GET /reports/company`, `GET /me/week-hours` — chỉ GET | CEO chỉ xem (CLAUDE.md §5.2) | |
| 2026-11-28 | feature/reports | Quyền báo cáo dự án: Manager của dự án và CEO xem được; Member → 403; Admin hoặc người ngoài dự án → 404. Dashboard công ty chỉ CEO | Member không xem hiệu suất người khác; không lộ sự tồn tại của dự án | |
| 2026-11-28 | feature/reports | Tổng toàn công ty tính lại từ toàn bộ việc gốc, không lấy trung bình tỷ lệ các dự án | Trung bình tỷ lệ sai khi các dự án có số việc khác nhau | |
| 2026-11-28 | feature/reports | Thư mục `docs/design/artboards/` chưa có trong repo → màn hình 07/08/09 dựng theo `docs/design/design-system.md` (thẻ chỉ số, bảng, thanh giờ hai chuỗi) | Không có artboard để chép bố cục | |
| 2026-11-29 | feature/reports | Cột lệch giờ và mức giờ vẫn hiện ở dòng việc chưa Done (đang làm) nhưng không cộng vào tổng/theo người | Giúp Manager thấy sớm việc đang vượt giờ; tổng chỉ tính việc đã xong | |
| 2026-11-29 | feature/reports | Việc Done không có Story Point có dự kiến 0 → mọi giờ thực tế bị tính là vượt (`bad`) và làm tăng lệch tổng | Đúng công thức 1 SP = 240 phút; nhắc Manager đặt SP cho việc cha | |
| 2026-11-29 | feature/reports | Ngày Done lấy từ lần chuyển sang nhóm Done gần nhất; thiếu thì dùng `updated_at`; Done mà không có thời điểm → coi là đúng hạn | Dữ liệu cũ trước khi có lịch sử chuyển cột; không phạt người làm vì thiếu dữ liệu | |
| 2026-11-28 | feature/reports | Biểu đồ giờ theo người tự dựng bằng div/SVG (`role="img"` + `aria-label`), không thêm thư viện biểu đồ | frontend/CLAUDE.md: chỉ thêm thư viện khi cần tương tác phức tạp | |
| 2026-11-29 | feature/ai | Không có `GEMINI_API_KEY` → backend dùng adapter giả lập `gemini.Fake` (model ghi `fake`), log cảnh báo lúc khởi động | Chưa có key; vẫn chạy được end-to-end, test và demo; key thật chỉ cần đặt biến môi trường | |
| 2026-11-29 | feature/ai | Mô hình mặc định `gemini-2.5-flash` (`GEMINI_MODEL`), `AI_TIMEOUT` mặc định 15s và phải < 30s | Nhanh, rẻ, đủ cho JSON ngắn; timeout dưới ngưỡng timeout HTTP của server | |
| 2026-11-29 | feature/ai | Endpoint `POST /projects/{id}/ai/decompose` và `POST /tasks/{id}/ai/suggest-assignees`; lỗi 422 `AI_REQUIREMENT_INVALID`, 409 `AI_NO_CANDIDATES`, 504 `AI_TIMEOUT`, 503 `AI_UNAVAILABLE`, 502 `AI_BAD_OUTPUT` | Theo mẫu REST và bảng lỗi sẵn có; mã HTTP phân biệt lỗi người dùng với lỗi dịch vụ AI | |
| 2026-11-29 | feature/ai | Chỉ Manager phụ trách dự án gọi được; gợi ý người nhận chỉ cho công việc gốc (việc con → 422 `AI_SUGGEST_ROOT_ONLY`) | Quy tắc cứng 3 và 4: chỉ Manager giao việc cha | |
| 2026-11-29 | feature/ai | `ai_usage_log` chỉ lưu người gọi, dự án, loại, model, thời gian phản hồi, thành công/mã lỗi — **không lưu prompt và kết quả** | Tránh lưu dữ liệu nghiệp vụ nhạy cảm; đủ cho đo KPI thời gian phản hồi | |
| 2026-11-29 | feature/ai | Prompt không chứa email/số điện thoại (che bằng regex) và không chứa tên/ID người: ứng viên gửi dưới mã ẩn danh `U1..Un`, backend ánh xạ ngược | Không gửi dữ liệu cá nhân ra dịch vụ ngoài | |
| 2026-11-29 | feature/ai | Đầu ra AI sai định dạng (JSON hỏng, SP ngoài thang, mã người lạ) → thử lại đúng 1 lần, vẫn sai → 502 `AI_BAD_OUTPUT` | Mô hình đôi khi lệch định dạng; thử lại một lần đủ, không kéo dài thời gian chờ | |
| 2026-11-29 | feature/ai | FE `features/ai` nhận callback `onCreate`/`onAccept` từ `features/tasks` thay vì import API công việc | Giữ quy tắc feature không import sâu lẫn nhau, tránh vòng phụ thuộc | |
| 2026-11-29 | feature/ai | Gợi ý người nhận chỉ có Chấp nhận (từng người) / Bỏ qua, không có Sửa; muốn chọn người khác thì sửa trường Người thực hiện như thường | "Sửa" một gợi ý người chính là chọn người khác — đã có sẵn ở form | |
| 2026-11-29 | feature/ai | Chấp nhận phân rã tạo các công việc cha **tuần tự**; một việc lỗi thì dừng, báo số đã tạo và giữ các mục còn lại trong bản xem trước | Không có endpoint tạo hàng loạt; tránh tạo trùng khi người dùng bấm lại | |
| 2026-11-29 | feature/ai | Nút Dừng hủy request bằng AbortController; mỗi lần gọi AI (kể cả lần thử lại) là một dòng `ai_usage_log` với thời gian phản hồi đo ở backend; timeout tính tổng cho cả hai lần | Người dùng không phải chờ hết timeout; nhật ký phản ánh đúng số lần gọi mô hình | |
| 2026-11-29 | feature/ai | Giới hạn tần suất gọi AI **theo người dùng** (không theo IP): 5 lần liền, hồi 1 lần mỗi 12 giây, chung cho phân rã và gợi ý; vượt → 429 `RATE_LIMITED` + `Retry-After` | Mỗi lần gọi tốn phí Gemini; nhiều người cùng mạng công ty không chặn lẫn nhau | |
| 2026-11-29 | feature/ai | Người dùng bấm Dừng (client hủy request) → backend trả 499 `REQUEST_CANCELED`, log mức Info thay vì 500 | Hủy là hành vi bình thường, không phải lỗi máy chủ; tránh báo động giả trong log | |
| 2026-11-29 | feature/ai | Số việc đang làm của ứng viên trong prompt tính ở **mọi dự án** ("đang làm n việc (mọi dự án)") | Tải thật của một người không chỉ nằm trong dự án hiện tại | |
