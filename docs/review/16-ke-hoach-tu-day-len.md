# 16 — Kế hoạch rà soát dự án từ tầng thấp nhất lên

> **Mục đích.** Các file 00–15 đi **theo chức năng** (CF-01 … CF-12). File này đi **theo tầng**, từ dưới đáy (máy, cấu hình, CSDL) lên trên (giao diện, triển khai, quy trình AI). Đọc xong 9 tầng, bạn phải tự vẽ lại được đường đi của một request từ trình duyệt xuống tới dòng trong PostgreSQL, và nói được **vì sao** mỗi tầng làm việc của nó.
>
> **Cách dùng.** Mỗi tầng có 4 phần: 🎯 mục tiêu cần hiểu → 📂 file đọc theo thứ tự → 🔎 câu hỏi tự kiểm tra (tự trả lời, không mở code) → 💬 câu giáo viên có thể hỏi, kèm gợi ý trả lời có căn cứ `file:dòng`. Khi một ý đã có chi tiết ở file 00–15, mình chỉ trỏ sang, không chép lại.
>
> Căn cứ: nhánh `docs/review-v1-cap-nhat` ngày 10/12/2026. Số dòng có thể lệch vài dòng nếu code đổi; dùng `git grep -n` để tìm lại.

## 0. Lịch gợi ý (khoảng 5 buổi)

| Buổi | Tầng | Thời gian | Đầu ra bạn tự viết |
|---|---|---|---|
| 1 | 1. Môi trường, cấu hình · 2. CSDL | 3–4 giờ | Sơ đồ 21 bảng và các khóa ngoại quan trọng (vẽ tay cũng được) |
| 2 | 3. Domain · 4. Application | 4 giờ | Bảng "luật nghiệp vụ → hàm → test" cho 10 luật ở CLAUDE.md §5 |
| 3 | 5. Transport · 6. Frontend | 3–4 giờ | Đường đi của thao tác **kéo thẻ** qua mọi tầng (mục 10) |
| 4 | 7. Kiểm thử · 8. Triển khai | 3 giờ | Chạy lại `make test`, `make cover`, ghi số liệu thật |
| 5 | 9. Tài liệu, quy trình AI · ôn câu hỏi | 3 giờ | Trả lời thành tiếng 3 câu khó nhất (mục 11) không nhìn giấy |

Sau mỗi buổi, ghi chú cuối file này theo mẫu ở `README.md` §6, rồi commit bằng `./scripts/fix.sh luu` nếu bạn có sửa gì (đó là bằng chứng Human-Edit, xem file 15).

---

## Tầng 1. Môi trường và cấu hình

🎯 **Mục tiêu.** Biết app cần những gì để chạy (Go, Node, PostgreSQL, Mailpit), cấu hình đi vào từ đâu, và app **từ chối khởi động** khi cấu hình sai ra sao.

📂 **Đọc theo thứ tự**

1. `Makefile` — toàn bộ lệnh chuẩn: `dev`, `dev-local`, `seed`, `seed-demo`, `test`, `test-integration`, `lint`, `sqlc`, `migrate-*`, `cover`.
2. `.env.example` — danh sách biến môi trường, chú thích từng biến.
3. `docker-compose.yml` — 4 dịch vụ dev: `postgres`, `mailpit`, `api`, `web`; chú ý `depends_on … condition: service_healthy`.
4. `backend/go.mod` (dòng 1–15) — thư viện trực tiếp: chi, pgx v5, golang-jwt v5, coder/websocket, validator, genai, testcontainers.
5. `frontend/package.json` — React 19, TanStack Query, dnd-kit, react-hook-form + zod, Vitest, MSW.
6. `backend/cmd/api/config.go` — đọc và **kiểm** cấu hình.
7. `backend/cmd/api/main.go` — khởi động: mở pool, ping DB, dựng dependency, chạy HTTP server, tắt êm.
8. `backend/Dockerfile` — build nhiều stage, ảnh `migrate` riêng, chạy bằng user không phải root.
9. `docs/decisions.md` mục A, B — vì sao chọn công nghệ này (B12: máy dev chưa dùng Docker).

🔎 **Tự kiểm tra**

- Nếu `JWT_SECRET` chỉ có 20 ký tự thì chuyện gì xảy ra lúc khởi động?
- Nếu không đặt `GEMINI_API_KEY` thì Trợ lý AI còn chạy không? Chạy bằng gì?
- `make dev` và `make dev-local` khác nhau thế nào? Bạn đang dùng cái nào trên máy?
- Vì sao `AI_TIMEOUT` bắt buộc nhỏ hơn 30 giây?

💬 **Giáo viên có thể hỏi**

| Câu hỏi | Gợi ý trả lời (căn cứ) |
|---|---|
| Secret để ở đâu? Có lọt lên GitHub không? | Không có secret trong repo: cấu hình qua biến môi trường (`CLAUDE.md:81`, quy tắc 10). `.env` bị `.gitignore`; compose dev **bắt buộc** đặt `JWT_SECRET` nếu không sẽ dừng (`docker-compose.yml:31`). CI có bước quét secret bằng gitleaks (`.github/workflows/ci.yml:65`). |
| Cấu hình sai thì app có chạy "nửa vời" không? | Không. `config.go` gom lỗi và dừng: secret ngắn hơn 32 byte (`backend/cmd/api/config.go:13,68`), `AI_TIMEOUT` ≤ 0 hoặc ≥ 30s (`config.go:18,88-91`). Có test cho từng trường hợp (`config_test.go:55-57`). |
| Không có key Gemini thì demo AI thế nào? | `newAssistant` chọn adapter giả lập khi key trống và in cảnh báo (`backend/cmd/api/main.go:171-175`; adapter ở `infrastructure/gemini/fake.go`). |
| Server có chống request treo, chống Slowloris không? | `ReadHeaderTimeout 5s`, `ReadTimeout 15s`, `WriteTimeout 35s`, `IdleTimeout 60s` (`main.go:82-85`); tắt êm trong 10s (`main.go:40,104-106`). |
| Ảnh Docker chạy bằng root à? | Không, tạo user `app` uid 10001 (`backend/Dockerfile`, stage cuối). |

---

## Tầng 2. Cơ sở dữ liệu (migration, schema, index, ràng buộc)

🎯 **Mục tiêu.** Kể được 21 bảng, bảng nào là "xương sống" (`project`, `board_column`, `task`), ràng buộc nào **CSDL tự giữ** (CHECK, UNIQUE, FK, trigger) và luật nào **chỉ code giữ**. Biết vì sao dùng sqlc thay ORM.

📂 **Đọc theo thứ tự** (`backend/db/migrations/`, theo thời gian)

1. `20261119092421_create_auth_tables.sql` — `role`, `app_user`, `refresh_token`.
2. `20261119192122_create_org_tables.sql` — phòng ban (cây cha-con), chức danh, kỹ năng.
3. `20261120003549_create_project_tables.sql` — `project`, `project_member`, `board_column`, `workflow_transition`.
4. `20261120095746_create_task_tables.sql` — `system_setting`, `label`, `task`, `task_label`, view `task_view`.
5. `20261120204233_add_kanban_wip_version_history.sql` — `wip_limit`, cột `version`, `task_move_history`.
6. `20261127014848_add_subtask_comment_notification.sql` — trigger con 1 cấp, `task_comment`, `notification`.
7. `20261127065443_add_notification_fk_indexes.sql` — index cho FK.
8. `20261127114535_add_time_log.sql` — `time_log`.
9. `20261128004725_add_task_review.sql` rồi `20261128102034_restrict_task_review_column_fks.sql` — nghiệm thu, và **migration sửa sai** đổi CASCADE → RESTRICT.
10. `20261128203246_add_ai_usage_log.sql` — nhật ký gọi AI.
11. `backend/sqlc.yaml` và một file query, ví dụ `backend/db/queries/task.sql`.
12. `docs/review/sql/kiem-tra-toan-ven.sql` — chạy thử trên DB của bạn.

🔎 **Tự kiểm tra**

- Story Point chỉ ở việc cha: CSDL chặn bằng gì?
- Con chỉ 1 cấp: vì sao không dùng được CHECK mà phải dùng trigger?
- `uq_board_column_position` có `DEFERRABLE INITIALLY DEFERRED` để làm gì? (Gợi ý: đổi chỗ 2 cột trong 1 transaction.)
- Vì sao FK của task là cặp `(project_id, column_id)` chứ không chỉ `column_id`?
- Xóa một việc con thì những bảng nào mất dữ liệu theo?
- `make sqlc` sinh code vào đâu? Vì sao không được sửa tay thư mục đó?

💬 **Giáo viên có thể hỏi**

| Câu hỏi | Gợi ý trả lời (căn cứ) |
|---|---|
| Làm sao bảo đảm thẻ không trỏ sang cột của **dự án khác**? | FK ghép `(project_id, column_id) → board_column(project_id, id)` (`20261120095746_create_task_tables.sql:46`), dựa trên UNIQUE `(project_id, id)` của cột (`20261120003549_create_project_tables.sql:55`). Tương tự cho cha-con (`create_task_tables.sql:49`) và luật chuyển (`create_project_tables.sql:69-71`). |
| Story Point chỉ ở cha, ràng buộc ở đâu? | CHECK `parent_task_id IS NULL OR story_point IS NULL` (`create_task_tables.sql:54`) và khoảng 1–100 (`:55`). |
| Con 1 cấp giữ thế nào? | Trigger `fn_task_one_level` (`20261127014848_add_subtask_comment_notification.sql:6-27`), vì CHECK không đọc được dòng khác. |
| Email trùng hoa thường thì sao? | UNIQUE trên `lower(email)` (`create_auth_tables.sql:41`). Tương tự tên dự án (`create_project_tables.sql:23`). |
| Quyển ghi `time_log` là RESTRICT, code là gì? | **CASCADE** theo `task` (`20261127114535_add_time_log.sql:13`). Xóa việc con là mất giờ đã log. Đây là phát hiện L4 (README §5 mục 4, file 07, 12). Trả lời thật: đã biết, chọn sửa code (migration mới đổi sang RESTRICT) hoặc sửa quyển, kèm lý do. |
| Sửa migration đã chạy được không? | Không (`CLAUDE.md:83`, quy tắc 12). Ví dụ thật: `task_review` ban đầu CASCADE theo cột (`20261128004725_add_task_review.sql:20-21`), sửa bằng migration **mới** sang RESTRICT (`20261128102034_restrict_task_review_column_fks.sql:9-10`). |
| Vì sao không dùng ORM? | Bị cấm trong tech stack (`CLAUDE.md:30`). sqlc sinh code Go có kiểu từ SQL thật (`backend/sqlc.yaml`), viết được `FOR UPDATE`, view, CTE mà vẫn an toàn SQL injection vì là câu tham số hóa. |
| Quyển 30 bảng, code 21 bảng? | Xem README §5 mục 7 và file 13. Phần lớn thuộc phạm vi Mở rộng; riêng `activity_log` (YCPCN-15) cần giải thích. |

---

## Tầng 3. Domain (thực thể, trạng thái, luật nghiệp vụ)

🎯 **Mục tiêu.** Domain là **Go thuần**, không biết HTTP hay SQL. Bạn phải chỉ ra được mỗi luật trong `CLAUDE.md` §5 nằm ở hàm nào và có test nào chứng minh.

📂 **Đọc theo thứ tự** (`backend/internal/domain/`)

1. `errors.go` — toàn bộ lỗi nghiệp vụ (đọc lướt, đây là "từ điển").
2. `user.go` — vai trò, trạng thái, chính sách mật khẩu và khóa đăng nhập.
3. `project.go` — `StatusGroup` (todo / in_progress / done), 5 cột mặc định, luật chuyển cột mặc định, kiểm xóa cột.
4. `task.go` — Story Point, giờ ước tính = SP × hệ số × 60.
5. `kanban.go` — `BoardRole`, `CheckMove`, `EntersWIP`, `CheckWIP`.
6. `review.go` — nghiệm thu: ai được duyệt, cột đích.
7. `timelog.go` — cửa sổ 24 giờ, ngày làm việc theo giờ Việt Nam.
8. `report.go` — đúng hạn, quá hạn, mức giờ, công thức tuân thủ, tỷ lệ làm lại.
9. `ai.go` — kiểm đầu ra AI.
10. Test cùng tên `*_test.go`, đặc biệt `tc_design_test.go` (test thiết kế theo kỹ thuật phân lớp tương đương / giá trị biên).

🔎 **Tự kiểm tra**

- Thả thẻ lại **cùng cột** có qua luật chuyển cột không?
- Kéo "In Progress → Chờ nghiệm thu" có làm tăng WIP không? Vì sao?
- Member kéo thẻ vào Done thì gặp lỗi gì, và lỗi đó được kiểm **trước** hay **sau** lỗi "không có luật"?
- Việc Done lúc 23:30 đúng ngày hạn là đúng hạn hay trễ?
- Log giờ vào việc đã Done đúng 24 giờ có được không?
- Một việc Done không có Story Point thì "giờ ước tính" bằng bao nhiêu? Hệ quả lên báo cáo?

💬 **Giáo viên có thể hỏi**

| Câu hỏi | Gợi ý trả lời (căn cứ) |
|---|---|
| Vì sao tách domain riêng? | Luật nghiệp vụ test được bằng unit test nhanh, không cần DB. `golangci` cấm domain/application import `net/http`, `chi` (`backend/.golangci.yml`, mục `depguard.inner-layers`). |
| Ai được kéo thẻ? | `BoardRole` (`domain/kanban.go:32-43`): chỉ Manager và Member; Manager phụ trách dự án được kéo mọi thẻ; Member chỉ kéo thẻ mình được giao. CEO, Admin bị cấm. |
| Chỉ Manager được đưa việc vào Done — ở đâu? | `CheckMove` (`kanban.go:56-68`): role khác Manager mà from/to là `done` → `ErrMemberTransitionToDone`, kiểm trước luật `workflow_transition` để báo đúng lý do. |
| WIP đếm thế nào? | Chỉ tăng khi đi từ ngoài vào nhóm `in_progress` (`kanban.go:71-73`); chặn khi `current >= limit` (`kanban.go:76-80`). Chỉ đếm việc cha (`CLAUDE.md:79`). |
| Khóa log giờ sau Done? | `CheckLogWindow` (`domain/timelog.go:54-63`): quá 24 giờ thì `ErrTimeLogClosed`; bị từ chối nghiệm thu, việc rời Done → mở lại. Ngày làm việc không ở tương lai và không trước ngày tạo việc (`timelog.go:66-77`). |
| Công thức tỷ lệ tuân thủ? | `finish()` (`domain/report.go:191-196`): `onTime / (onTime + late + noDue)`, tức **giữ** việc không hạn trong mẫu số. Quyển 4.2.6 **loại** việc không hạn. Đây là lệch L1, phải chọn một (file 09). |
| Tỷ lệ làm lại? | `Rework.Percent = Rejected / Reviewed` tính theo **số công việc** (`report.go:180-185, 195`), quyển tính theo **số biên bản**. Lệch L2 (file 09). |
| Mật khẩu? | ≥ 8 ký tự, có chữ và số, ≤ 72 byte vì bcrypt cắt phần dư; khóa 15 phút sau 5 lần sai (`domain/user.go:64-91`). |

---

## Tầng 4. Application (service, transaction, phân quyền)

🎯 **Mục tiêu.** Hiểu service **điều phối**: nạp dữ liệu, kiểm quyền, mở transaction, khóa dòng, gọi luật domain, ghi, rồi **sau commit** mới phát realtime. Đây là tầng giáo viên hay hỏi sâu nhất (đồng thời, ghi đè).

📂 **Đọc theo thứ tự** (`backend/internal/application/`)

1. `authz/authz.go` — ma trận vai trò → quyền.
2. `auth/service.go` — đăng nhập, làm mới token xoay vòng, phát hiện dùng lại token.
3. `project/service.go` — tạo dự án kèm cột và luật mặc định.
4. `task/service.go` — tạo, sửa việc cha (chú ý hàm `Update`).
5. `kanban/ports.go` rồi `kanban/service.go` — **đọc kỹ nhất**: `Move`, `moveLocked`, `lockTask`, `checkRules`, `checkWIP`.
6. `kanban/review.go` — nghiệm thu dùng lại `moveLocked`.
7. `subtask/`, `comment/`, `notification/`, `timelog/` — đọc lướt theo cùng khuôn.
8. `report/service.go` — gom số liệu rồi gọi domain.
9. `ai/service.go` — timeout, thử lại, ghi `ai_usage_log`.
10. Phía hạ tầng tương ứng: `infrastructure/postgres/kanban_repo.go:28` (`InTx` = `pgx.BeginFunc`), `db/queries/project.sql:34-41`, `db/queries/task.sql:60-62, 146-149`.

🔎 **Tự kiểm tra**

- Thứ tự khóa trong một lần kéo là gì? Vì sao phải cố định thứ tự?
- `version` được so ở **mấy chỗ**? (Gợi ý: một lần trong Go, một lần trong câu UPDATE.)
- Vì sao `Publish` gọi **sau** khi transaction xong, không gọi bên trong?
- Refresh token bị dùng lại hai lần thì hệ thống làm gì?
- AI trả JSON sai định dạng thì service làm gì? Lần gọi lỗi có được ghi nhật ký không?

💬 **Giáo viên có thể hỏi**

| Câu hỏi | Gợi ý trả lời (căn cứ) |
|---|---|
| Phân quyền nằm ở đâu, có tin giao diện không? | Server là nguồn sự thật (`CLAUDE.md:73`). Quyền theo vai trò ở `authz.go:44-48`; quyền theo dự án (có phải Manager phụ trách / người được giao) ở domain (`BoardRole`) và kiểm lại **trên dữ liệu đã khóa** (`kanban/service.go:150-152`). |
| CEO có quyền gì? | `authz.go:46`: quyền Admin + gán vai trò CEO + xem mọi dự án + Dashboard công ty, **không** có `CreateProject`. Quyển (D06) cho CEO toàn quyền → lệch L6 (file 01). |
| Hai người cùng kéo thẻ khi WIP còn 1 chỗ? | Mỗi lần kéo khóa **dự án rồi đến thẻ** bằng `SELECT … FOR UPDATE` (`kanban/service.go:134-144`; `db/queries/project.sql:41`, `task.sql:62`). Lần thứ hai phải chờ, đọc lại số WIP sau khi lần một commit, nên bị `TASK_WIP_LIMIT`. Thứ tự khóa cố định nên không deadlock. |
| Hai người cùng sửa một thẻ? | Kéo thả: so `version` trong Go (`kanban/service.go:110-112`) và lần nữa trong SQL `WHERE id = @id AND version = @version` (`db/queries/task.sql:146-149`); lệch → HTTP 409 `TASK_VERSION_CONFLICT` (`transport/httpapi/errors.go:123`). **Nhưng** form Sửa (`UpdateTask`, `task.sql:80-85`) chỉ `WHERE id = @id`, tăng version mà không so → người lưu sau thắng (L5, file 04). Thừa nhận và nêu cách sửa. |
| Vì sao phát realtime sau commit? | Client khác chỉ nhận thay đổi đã chắc chắn lưu (`kanban/service.go:76-80`). Nếu phát trong transaction rồi rollback, các máy khác sẽ thấy trạng thái không có thật. |
| Refresh token bị đánh cắp? | Xoay vòng mỗi lần làm mới; token đã thu hồi mà dùng lại → thu hồi cả **họ** token (`auth/service.go:103-105`). Hai request cùng dùng một token: chỉ một `RevokeIfActive` thành công, request kia thu hồi cả họ (`:109-115`). Token lưu dạng hash (`create_auth_tables.sql:54`). |
| AI có tự ghi vào CSDL không? | Không. Kết quả là bản xem trước (`CLAUDE.md:82`, quy tắc 9). Mỗi lần gọi đều ghi `ai_usage_log`, kể cả khi hết giờ (dùng `context.WithoutCancel`), thử lại 1 lần nếu đầu ra sai (`ai/service.go:153-178`). |

---

## Tầng 5. Transport (router, HTTP, WebSocket)

🎯 **Mục tiêu.** Biết một request đi qua middleware nào, lỗi domain được đổi ra mã HTTP + mã chữ + thông điệp tiếng Việt ra sao, WebSocket xác thực và phát sự kiện thế nào.

📂 **Đọc theo thứ tự** (`backend/internal/transport/httpapi/`)

1. `router.go` — middleware chung, nhóm route, rate limit.
2. `auth_middleware.go` — đọc Bearer token, gắn `Principal`.
3. `decode.go`, `dto.go`, `respond.go` — đọc JSON vào, trả JSON ra.
4. `errors.go` — bảng ánh xạ lỗi domain → HTTP.
5. `auth_handler.go` — cookie refresh.
6. `kanban_handler.go` — một handler mẫu, đối chiếu với tầng 4.
7. `ws_handler.go` rồi `infrastructure/realtime/hub.go`.
8. `ratelimit.go`.
9. Test API cùng tên `*_api_test.go`.

🔎 **Tự kiểm tra**

- Route WebSocket có chịu timeout 30 giây như route khác không? Vì sao?
- Một lỗi domain mới chưa có trong `errors.go` thì client nhận gì?
- Client WebSocket đọc chậm thì server xử lý thế nào?
- Khi chạy sau Caddy, rate limit lấy IP từ đâu? Bật bằng biến nào?

💬 **Giáo viên có thể hỏi**

| Câu hỏi | Gợi ý trả lời (căn cứ) |
|---|---|
| Thứ tự middleware? | RequestID → header → log → Recoverer → CORS (`router.go:73-77`); nhóm HTTP thường có Timeout 30s (`router.go:84-85`); nhóm cần đăng nhập dùng `requireAuth` (`:124-125`), một số nhóm thêm `requirePermission` (`:129, 140`). |
| WebSocket xác thực thế nào khi trình duyệt không cho đặt header? | Token đi qua query `?access_token=` (`ws_handler.go:52-56`); kiểm token và quyền xem dự án **trước** khi nâng cấp, kiểm Origin bằng danh sách lấy từ `CORS_ORIGIN` (`ws_handler.go:39-50, 71`). Log request chỉ ghi `r.URL.Path`, không ghi query, nên token không vào log (`middleware.go:30`). |
| Nhiều máy chủ thì realtime còn đúng không? | Chưa. Hub giữ phòng trong bộ nhớ một tiến trình (`realtime/hub.go:22-23`); muốn nhiều máy chủ cần pub/sub ngoài (ví dụ PostgreSQL `LISTEN/NOTIFY` hoặc Redis). Trả lời thẳng: đồ án chạy 1 máy chủ, đã ghi rõ giới hạn. |
| Client chậm làm nghẽn server không? | Mỗi subscriber có hàng đợi 32 tin (`hub.go:20`); đầy thì loại client đó, không chặn người khác (`hub.go:146-153`). Client tự nối lại và tải lại bảng (tầng 6). Ping 25s để phát hiện kết nối chết (`ws_handler.go:25`). |
| Chống dò mật khẩu? | Rate limit đăng nhập 10 lần đầu rồi 1 lần/6s mỗi IP, làm mới 30 rồi 1/2s, AI ~5 lượt/phút/người (`router.go:52-54`); cộng khóa tài khoản 15 phút (tầng 3). |
| Rate limit sau proxy có bị giả IP không? | Chỉ tin `X-Forwarded-For` khi `TRUST_PROXY_HEADERS=true`, lấy phần tử **cuối** do proxy của mình thêm (`ratelimit.go:114-135`); production bật biến này (`deploy/docker-compose.prod.yml:43`) và API **không** mở cổng ra ngoài, chỉ Caddy mở 80/443 (`docker-compose.prod.yml:2, 72-74`). |
| Cookie refresh có an toàn không? | `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/api/v1/auth` (`auth_handler.go:146-155`), đúng B4. |
| Lỗi trả về dạng gì? | Mã HTTP + mã chữ + thông điệp tiếng Việt, ví dụ 409 `TASK_WIP_LIMIT` (`errors.go:124`), đúng B6. |

---

## Tầng 6. Frontend (features, state, realtime)

🎯 **Mục tiêu.** Biết cấu trúc theo **feature**, trạng thái server nằm ở TanStack Query, token nằm ở đâu, kéo thả cập nhật lạc quan rồi hoàn tác khi lỗi, và WebSocket đồng bộ cache.

📂 **Đọc theo thứ tự** (`frontend/src/`)

1. `app/providers.tsx`, `app/router.tsx`, `app/routes.tsx` — khung app, bảo vệ route.
2. `shared/api/http.ts` — hàm `http` dùng chung, tự làm mới token khi 401 (đọc kèm `http.test.ts`).
3. `features/auth/model/session.ts` — access token chỉ trong bộ nhớ, gộp các lần làm mới song song.
4. `features/kanban/model/` — `boardState.ts`, `dropRules.ts` (luật thả phía client chỉ để gợi ý).
5. `features/kanban/api/queries.ts` — mutation kéo thả lạc quan.
6. `features/kanban/hooks/useBoardDrag.ts`, `useProjectSocket.ts`.
7. `features/kanban/components/` — `KanbanBoard`, `TaskCard`, `WipFullDialog`.
8. Lướt `features/reports`, `features/ai`, `features/home` (Trang của tôi).
9. File 11 để biết chi tiết giao diện, design system.

🔎 **Tự kiểm tra**

- F5 trang thì access token mất, vì sao người dùng vẫn đăng nhập?
- 3 request cùng nhận 401 một lúc thì gọi `/auth/refresh` mấy lần?
- Kéo thẻ bị server trả 409 thì thẻ đi đâu?
- Mất mạng 1 phút rồi có lại thì bảng có tự đúng không?
- `dropRules.ts` có thay được kiểm tra ở server không?

💬 **Giáo viên có thể hỏi**

| Câu hỏi | Gợi ý trả lời (căn cứ) |
|---|---|
| Sao không lưu token ở localStorage? | Access token chỉ trong biến closure (`features/auth/model/session.ts:15-21`; `shared/api/http.ts:24`), XSS không đọc lại được sau khi tải trang; refresh token ở cookie HttpOnly. F5 → gọi `/auth/refresh` bằng cookie để lấy token mới. |
| Nhiều request cùng 401? | Dùng chung một promise `inflight` (`session.ts:25, 56-57`), chỉ một lần làm mới; có test (`session.test.ts:40`, `http.test.ts:54-86`). |
| Kéo thả mượt mà vẫn đúng thế nào? | `onMutate` đổi cache ngay; `onError` trả lại bản chụp cũ; thành công thì thay bằng bản server trả (`features/kanban/api/queries.ts:24-55`). Server vẫn là trọng tài. |
| Realtime phía client? | `useProjectSocket` nhận sự kiện, cập nhật cache; nối lại có lùi thời gian, khi nối lại được thì tải lại cả bảng để bù tin bị lỡ (`hooks/useProjectSocket.ts:71-88`). |
| Ẩn nút có phải phân quyền? | Không. `dropRules.ts` chỉ để giao diện báo trước; quyết định ở backend (`CLAUDE.md:73`). |

---

## Tầng 7. Kiểm thử và chất lượng (test, lint, audit)

🎯 **Mục tiêu.** Nói được có bao nhiêu test, chia mấy loại, đo độ phủ thế nào, lint chặn gì, và đã kiểm tra bảo mật ra sao. **Con số phải tự chạy lại**, không đọc thuộc.

📂 **Đọc theo thứ tự**

1. `docs/testing/test-design-standard.md` — chuẩn thiết kế test case.
2. `docs/testing/test-cases.md`, `traceability-matrix.md` — test case ↔ yêu cầu.
3. `docs/testing/test-report.md` — số liệu đã báo cáo (độ phủ 90,3% gói cốt lõi, ngưỡng 70%; tự động hóa 86,3%: dòng 103, 126-128).
4. Ví dụ unit test: `backend/internal/domain/kanban_test.go`, `tc_design_test.go`.
5. Ví dụ integration test có DB thật: `backend/internal/infrastructure/postgres/tc_constraints_integration_test.go`, `kanban_integration_test.go`, `testdb_integration_test.go` (testcontainers).
6. Ví dụ API test: `transport/httpapi/kanban_api_test.go`.
7. Frontend: `features/kanban/components/KanbanBoard.test.tsx`, `shared/api/http.test.ts` (MSW).
8. `backend/.golangci.yml` — linter bật, luật `depguard` giữ kiến trúc.
9. `docs/audit/2026-12-07-bao-cao-kiem-tra.md`, file 14 — kiểm tra bảo mật trên bản deploy.

Số liệu khi rà (10/12): backend 67 file test, 419 hàm `Test…`, trong đó 15 file integration; frontend 36 file test.

🔎 **Tự chạy và ghi lại**

```bash
make test               # unit backend + frontend
make test-integration   # cần Docker cho testcontainers, hoặc TEST_DATABASE_URL
make cover              # độ phủ domain + application
make lint
```

- Độ phủ "gói cốt lõi" là những gói nào? (`Makefile`, biến `CORE_PKGS`.)
- Test nào chứng minh hai người kéo cùng lúc không vượt WIP?

💬 **Giáo viên có thể hỏi**

| Câu hỏi | Gợi ý trả lời (căn cứ) |
|---|---|
| 90% độ phủ có phải tự hào không? | Chỉ đo `domain` + `application` (`Makefile`, `CORE_PKGS`), là nơi có luật. Transport và frontend có test riêng, không tính vào số đó. Nói rõ phạm vi, đừng nói "90% toàn dự án". |
| Test có chạy với DB thật không? | Có, integration test dùng testcontainers PostgreSQL (`go.mod` có `testcontainers-go`), CI chạy cả unit và integration với `-race` (`.github/workflows/ci.yml:35-38`). |
| Kiểm tra ràng buộc CSDL bằng gì? | `tc_constraints_integration_test.go` cố tình chèn dữ liệu sai và kỳ vọng CSDL từ chối. |
| Lint giữ kiến trúc thế nào? | `depguard` cấm domain/application import `net/http`, `chi`; bật `gosec`, `errorlint`, `sqlclosecheck`, `noctx`… (`backend/.golangci.yml`). |
| Test do AI viết thì sao tin được? | Test thiết kế theo chuẩn (phân lớp tương đương, giá trị biên) có ma trận truy vết; bạn cần chỉ ra **ít nhất một test bạn tự sửa hoặc tự thêm** (nối với tầng 9). |

---

## Tầng 8. Triển khai (deploy, CI, VPS)

🎯 **Mục tiêu.** Vẽ được sơ đồ VPS: Caddy (80/443, HTTPS tự động) → `web` (Nginx tĩnh) và `api` → `postgres`; biết migration chạy lúc nào; CI chặn gì trước khi deploy.

📂 **Đọc theo thứ tự**

1. `.github/workflows/ci.yml` — backend (build → lint → unit → integration), frontend, gitleaks, build Docker.
2. `.github/workflows/deploy.yml` — chỉ deploy khi CI trên `main` **thành công** hoặc chạy tay, qua SSH.
3. `deploy/docker-compose.prod.yml` — dịch vụ `migrate` chạy trước `api`, chỉ Caddy mở cổng.
4. `deploy/Caddyfile` — một tên miền cho cả web và API, header bảo mật, CSP.
5. `deploy/deploy.sh`, `deploy/setup-vps.sh`, `deploy/env.production.example`.
6. `docs/deploy.md`, file 00 §9b, file 14.

🔎 **Tự kiểm tra**

- Vì sao dùng chung một tên miền cho web và API thì không cần CORS và cookie refresh chạy được?
- Postgres trên VPS có mở cổng 5432 ra Internet không?
- Deploy lỗi giữa chừng thì làm gì để quay lại bản cũ? (Xem `deploy.sh`, biến `TAG`.)
- Sao lưu dữ liệu ở đâu, bao lâu một lần? (Nếu chưa có, ghi vào "chưa làm".)

💬 **Giáo viên có thể hỏi**

| Câu hỏi | Gợi ý trả lời (căn cứ) |
|---|---|
| HTTPS lấy ở đâu? | Caddy tự xin và gia hạn Let's Encrypt (`deploy/Caddyfile:1`), thêm HSTS. |
| Chống XSS, clickjacking ở tầng triển khai? | CSP `script-src 'self'`, `frame-ancestors 'none'`, `X-Frame-Options DENY`, `nosniff` (`Caddyfile`, khối `header`). React tự escape là lớp 1, CSP là lớp 2. |
| Code lỗi có lên production không? | Deploy chỉ chạy khi workflow CI trên `main` kết luận `success` (`.github/workflows/deploy.yml:5-10, 21`). |
| Migration chạy lúc nào? | Dịch vụ `migrate` dùng ảnh `--target migrate` (goose) chạy trước API (`docker-compose.prod.yml:21-25`; `backend/Dockerfile`, stage `migrate`). |
| Nếu VPS chết? | Trả lời thật: 1 máy, chưa có dự phòng; nêu hướng: sao lưu `pg_dump` định kỳ, hub realtime cần pub/sub ngoài nếu thêm máy (tầng 5). |

---

## Tầng 9. Tài liệu và quy trình AI (decisions, ai-log, CLAUDE.md)

🎯 **Mục tiêu.** Giải thích được **cách bạn dùng AI**: AI làm theo luật nào, mọi commit có AI đều trỏ tới nhật ký, phần nào bạn tự làm và chứng minh bằng gì. Đây là phần dễ bị hỏi "em hiểu code này không hay AI viết hết".

📂 **Đọc theo thứ tự**

1. `CLAUDE.md` §1–§6 — dự án, stack, 13 quy tắc cứng (`CLAUDE.md:68-83`).
2. `docs/decisions.md` — A (đã chốt), B (mặc định tạm B1–B12), C (giả định Claude tự chọn).
3. `CLAUDE.md` §7, §7b, §7d — quy trình nhánh, Human-Edit, giai đoạn rà soát.
4. `docs/ai-log/README.md`, `entry-template.md`, 2–3 entry trong `docs/ai-log/entries/`.
5. `.githooks/commit-msg`, `.githooks/post-commit`, `scripts/fix.sh`, `scripts/ai-log/`.
6. `docs/gates/` — "cổng" nghiệm thu từng nhánh tính năng.
7. `.claude/skills/` — skill đã cấu hình (domain, migration, websocket…).
8. **File 15** — đọc kỹ, còn việc phải làm.

🔎 **Tự kiểm tra**

- Commit có `AI-Assisted` mà thiếu `AI-Log` thì sao?
- Bạn đã có bao nhiêu commit `Human-Edit: yes`? Mỗi cái sửa gì, vì sao?
- Quyết định B2 (quyền CEO) ghi gì, và code thực tế làm gì?
- Có quyết định nào trong mục C mà bạn **không đồng ý**? Nếu có, bạn đã sửa chưa?

💬 **Giáo viên có thể hỏi**

| Câu hỏi | Gợi ý trả lời (căn cứ) |
|---|---|
| Làm sao biết phần nào AI viết? | Hook `commit-msg` bắt mọi commit có `AI-Assisted` hoặc `Co-Authored-By` công cụ AI phải có trailer `AI-Log` trỏ tới file nhật ký có thật (`.githooks/commit-msg`, đầu file). Mỗi entry ghi prompt, kết quả, phần đã sửa. |
| Phần nào em tự làm? | Commit `Human-Edit: yes` qua `./scripts/fix.sh luu`, hook `post-commit` tự ghi vào mục "Phần tôi đã sửa" (file 15 §1.2). **Lúc rà mới có 1 commit Human-Edit thật (`63ac5cf`) và 22/23 entry chưa điền phần này** (README §6). Cần bổ sung **trước** khi bảo vệ. |
| AI tự quyết những gì? | Mục C của `docs/decisions.md`. Bạn nên chọn ra 2–3 mục, nói vì sao giữ hoặc đã đổi. |
| Vì sao quyển và code lệch? | File 13 liệt kê. Câu trả lời tốt: "Em biết lệch ở đâu, lý do, và đã quyết sửa quyển / sửa code theo hướng…", không chối. |

---

## 10. Sợi chỉ xuyên 9 tầng: thao tác kéo thẻ vào "In Progress"

Sau buổi 3, tự kể lại chuỗi này không nhìn tài liệu. Đây là câu "em mô tả luồng xử lý" giáo viên rất hay hỏi.

1. **Frontend:** dnd-kit thả thẻ → `useBoardDrag` gọi mutation → `onMutate` dời thẻ ngay trên cache (`features/kanban/api/queries.ts:36-40`).
2. **HTTP:** `http.ts` gửi `PATCH`/`POST` kèm Bearer token và `version` đang thấy; 401 thì làm mới token một lần.
3. **Transport:** middleware chung → Timeout 30s → `requireAuth` (`router.go:73-125`) → `kanban_handler.go` decode JSON.
4. **Application:** `Move` kiểm quyền sớm (`kanban/service.go:57-60`) → `InTx` (`kanban_repo.go:28-29`) → khóa dự án rồi thẻ (`:134-144`) → so `version` (`:110`) → kiểm luật + WIP trên dữ liệu đã khóa (`:147-183`).
5. **Domain:** `BoardRole`, `CheckMove`, `EntersWIP`, `CheckWIP` (`domain/kanban.go:32-80`).
6. **CSDL:** `UPDATE … WHERE id AND version` (`task.sql:146-149`), FK ghép bảo đảm cột cùng dự án, ghi `task_move_history`.
7. **Sau commit:** `Publish` (`kanban/service.go:77-80`) → hub gửi cho mọi client trong phòng dự án (`hub.go:139-155`).
8. **Client khác:** `useProjectSocket` nhận `task_moved`, cập nhật cache (`useProjectSocket.ts:43-48`).
9. **Nếu lỗi:** domain error → `errors.go` → 409 + mã chữ → `onError` trả thẻ về cột cũ, hiện thông điệp tiếng Việt.

---

## 11. Ba câu phản biện khó nhất (chuẩn bị kỹ)

1. **"Hai người sửa cùng một công việc thì sao?"** Kéo thả và nghiệm thu có khóa dòng + `version` hai lớp, nhưng form Sửa `PUT /tasks/{id}` **không** so version (`db/queries/task.sql:80-85`), người lưu sau thắng. Chuẩn bị: thừa nhận, giải thích cơ chế đúng ở Kanban, và nêu (hoặc làm) cách sửa: thêm `AND version = @version` và trả 409 như `MoveTaskColumn`.
2. **"Số liệu Dashboard có đúng với công thức trong quyển không?"** Không hoàn toàn: tỷ lệ tuân thủ giữ việc không hạn trong mẫu số (`domain/report.go:194`), tỷ lệ làm lại tính theo công việc thay vì biên bản, và R02 chưa chặn việc thiếu Story Point nên việc Done không SP có ước tính 0 giờ, báo cáo hiện "vượt giờ". Chuẩn bị: chọn một công thức, sửa cho quyển và code khớp nhau, có ví dụ số cụ thể (file 09, `docs/testing/kpi3-report-fixture.md`).
3. **"Phần nào em tự làm, chứng minh được không?"** Hiện bằng chứng yếu: mới 1 commit `Human-Edit`, 22/23 entry nhật ký AI chưa điền phần tự sửa. Chuẩn bị: dùng chính các lỗi ở câu 1–2 và lỗi `time_log` CASCADE (`20261127114535_add_time_log.sql:13`) làm việc **tự sửa** qua `./scripts/fix.sh`, mỗi lần một commit có lý do, rồi giải thích được từng dòng mình đổi.

---

## Checklist

- [ ] Tầng 1. Môi trường và cấu hình
- [ ] Tầng 2. Cơ sở dữ liệu
- [ ] Tầng 3. Domain
- [ ] Tầng 4. Application
- [ ] Tầng 5. Transport
- [ ] Tầng 6. Frontend
- [ ] Tầng 7. Kiểm thử và chất lượng (đã tự chạy lại số liệu)
- [ ] Tầng 8. Triển khai
- [ ] Tầng 9. Tài liệu và quy trình AI
- [ ] Kể lại được mục 10 không nhìn giấy
- [ ] Trả lời thành tiếng 3 câu ở mục 11

### Ghi chú của tôi (ngày …)

- Đã hiểu: …
- Chưa hiểu / cần hỏi: …
- Quyết định: sửa quyển | sửa code | giữ nguyên — lý do …
- Commit liên quan: …

---

*Kế hoạch do Claude soạn ngày 10/12/2026 từ mã nguồn nhánh `docs/review-v1-cap-nhat`. Mọi `file:dòng` đã đối chiếu khi soạn; phần nhận định là đề xuất, bạn là người quyết định cuối.*
