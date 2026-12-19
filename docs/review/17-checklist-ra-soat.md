# 17 — Checklist rà soát chi tiết (đi kèm file 16)

> **Cách dùng.** File 16 giải thích **đọc gì và vì sao**. File này là danh sách **việc phải tick**. Mỗi ô là một việc kiểm cụ thể, có `file:dòng` hoặc lệnh để chạy. Đánh `[x]` khi bạn đã **tự làm và tự giải thích được**, không phải khi đã đọc lướt.
>
> - Ô có 🐞 là **lỗi hoặc lệch đã biết** từ các đợt rà soát (mã L/C theo file 13). Với mỗi ô 🐞, ghi quyết định của bạn vào cột cuối file 13: *sửa code*, *sửa quyển* hoặc *ghi hạn chế*.
> - Ô có ▶ là lệnh cần chạy, hãy dán kết quả (con số, ảnh chụp) vào phần ghi chú.
> - Số dòng theo nhánh `docs/review-v1-cap-nhat` ngày 10/12/2026. Lệch vài dòng thì tìm lại bằng `git grep -n "<tên hàm>"`.

---

## Phần A. Việc phải xử lý trước khi bảo vệ (đọc trước tiên)

Đây là các lỗi đã biết. Mỗi lỗi cần **một quyết định** và, nếu sửa code, **một commit `Human-Edit`** qua `./scripts/fix.sh` (file 15).

| # | Lỗi đã biết | Căn cứ | Ưu tiên |
|---|---|---|---|
| A1 | 🐞 L6: `time_log` xóa theo việc (CASCADE), quyển ghi RESTRICT → xóa việc con mất giờ đã log | `backend/db/migrations/20261127114535_add_time_log.sql:13` | P1 |
| A2 | 🐞 L1: tỷ lệ tuân thủ **giữ** việc không hạn trong mẫu số, quyển **loại** ra | `backend/internal/domain/report.go:194` | P1 |
| A3 | 🐞 L2: tỷ lệ làm lại đếm theo **công việc**, quyển đếm theo **biên bản** | `domain/report.go:183-188, 197` | P1 |
| A4 | 🐞 L3: R02 chưa chặn việc cha thiếu Story Point khi vào nhóm đang làm → việc Done không SP có ước tính 0 giờ, báo cáo luôn "vượt giờ" | `application/kanban/service.go:147-170` (không có kiểm SP) | P1 |
| A5 | 🐞 L7: form Sửa công việc không so `version` → người lưu sau ghi đè | `backend/db/queries/task.sql:80-85` (chỉ `WHERE id = @id`) so với `task.sql:146-149` | P2 |
| A6 | 🐞 L4: quyền CEO trong code khác quyển (D06) | `application/authz/authz.go:46`; `docs/decisions.md` B2 | P1 |
| A7 | 🐞 L11: quyển tính chỉ số theo sprint, code không có sprint | file 09 §6.3 | P1 |
| A8 | 🐞 L5, L10: quyển có cột `actual_hours`, `completed_at`; code tính khi đọc | file 07 §7, 08 §6 | P1 (câu hay gặp) |
| A9 | 🐞 L8: R03 "không quá 24 giờ một ngày", code chỉ chặn 24 giờ **mỗi lần ghi** | `20261127114535_add_time_log.sql:17`; file 07 §7 | P2 |
| A10 | 🐞 C1: chưa có vô hiệu hóa tài khoản khi nhân sự nghỉ (YCCN-09) | file 02 §8 | P1 |
| A11 | 🐞 Khóa tài khoản trả **423** → lộ được email có tồn tại (đánh đổi đã ghi ở quyết định C 20/11) | `application/auth/service.go:54-55`; `transport/httpapi/errors.go` (`ErrAccountLocked`) | Chuẩn bị câu trả lời |
| A12 | 🐞 Deploy: bản đang chạy trên VPS (kiểm ngày 07/12) **chưa có** CSP và `X-Frame-Options`; cần deploy lại rồi chạy lại lệnh 1 của file 14 | `docs/review/14-kiem-tra-bao-mat.md:73, 78`; `deploy/Caddyfile` | P1 |
| A13 | 🐞 Kiểm XSS bước 5 trên trình duyệt **chưa xác minh** | `14-kiem-tra-bao-mat.md:77` | P2 |
| A14 | 🐞 Nhật ký AI: mới **1** commit `Human-Edit` thật (`63ac5cf`), **22/23** entry chưa điền "Phần tôi đã sửa" | file 15 §3–4; README §6 | P1 |
| A15 | 🐞 Quyển 30 bảng, code 21 bảng; riêng `activity_log` (YCPCN-15) cần giải thích | file 13 §3 | P2 |

- [ ] Đã ghi quyết định cho cả 15 dòng A1–A15 vào cột "Quyết định của tôi" ở file 13
- [ ] Mỗi lỗi chọn "sửa code" đã có nhánh `fix/<tên>` và commit `Human-Edit: yes`
- [ ] Mỗi lỗi chọn "sửa quyển" đã sửa đúng mục trong quyển TLCN (ghi số trang vào ghi chú)
- [ ] Mỗi lỗi chọn "ghi hạn chế" đã có trong mục Hạn chế / Hướng phát triển của quyển

---

## Phần B. Checklist theo 9 tầng

### Tầng 1. Môi trường và cấu hình

**Chạy được**
- [ ] ▶ `make dev-local` (hoặc `make dev`) chạy lên, mở được `http://localhost:5173`
- [ ] ▶ `make seed` in ra tài khoản 4 vai trò; đăng nhập được bằng mỗi vai trò
- [ ] ▶ `make seed-demo` tạo 150 nhân sự, 23 dự án, ~410 việc; đếm lại bằng SQL
- [ ] ▶ `curl localhost:8080/readyz` trả OK; tắt PostgreSQL rồi gọi lại thì thấy lỗi

**Cấu hình**
- [ ] Đọc `.env.example`, giải thích được từng biến
- [ ] Đặt `JWT_SECRET` 20 ký tự → API không khởi động (`backend/cmd/api/config.go:13, 68`)
- [ ] Đặt `AI_TIMEOUT=30s` → API không khởi động (`config.go:18, 88-91`)
- [ ] Để trống `GEMINI_API_KEY` → log cảnh báo, AI chạy bằng adapter giả lập (`cmd/api/main.go:171-175`)
- [ ] Giải thích 4 timeout của HTTP server và tắt êm 10 giây (`main.go:40, 82-85, 104-106`)
- [ ] `docker-compose.yml:31` dừng nếu thiếu `JWT_SECRET`
- [ ] Dockerfile: build nhiều stage, stage `migrate`, chạy bằng user uid 10001 (`backend/Dockerfile`)
- [ ] `.env` có trong `.gitignore`; ▶ `git log --all -- .env` không ra kết quả
- [ ] Liệt kê thư viện trực tiếp trong `backend/go.mod:5-15` và `frontend/package.json`, nói được mỗi cái để làm gì
- [ ] Biết thư viện nào bị cấm và vì sao (`CLAUDE.md:30`)

### Tầng 2. Cơ sở dữ liệu

**Sơ đồ**
- [ ] Vẽ được 21 bảng và các FK chính (vẽ tay, chụp ảnh lưu vào ghi chú)
- [ ] ▶ `psql "$DATABASE_URL" -c '\dt'` ra đúng 21 bảng (cộng bảng `goose_db_version`)
- [ ] Đọc lần lượt 11 migration trong `backend/db/migrations/` theo thời gian

**Ràng buộc (mỗi ô: tự thử chèn dữ liệu sai bằng SQL và thấy bị từ chối)**
- [ ] Vai trò chỉ 4 giá trị (`20261119092421_create_auth_tables.sql:9`)
- [ ] Tài khoản `active` phải có mật khẩu (`create_auth_tables.sql:36`)
- [ ] Email không trùng kể cả khác hoa thường (`create_auth_tables.sql:41`)
- [ ] Phòng ban không tự làm cha của chính nó (`20261119192122_create_org_tables.sql:11`)
- [ ] Ngày kết thúc dự án ≥ ngày bắt đầu (`20261120003549_create_project_tables.sql:20`)
- [ ] Tối đa 8 cột, vị trí không trùng, ràng buộc trễ (`create_project_tables.sql:51, 53`)
- [ ] Thẻ không trỏ được sang cột của dự án khác: FK ghép (`20261120095746_create_task_tables.sql:46`, dựa trên `create_project_tables.sql:55`)
- [ ] Việc con không có Story Point (`create_task_tables.sql:54`); SP trong 1–100 (`:55`)
- [ ] Con chỉ 1 cấp bằng trigger (`20261127014848_add_subtask_comment_notification.sql:6-27`); giải thích vì sao CHECK không làm được
- [ ] WIP trong 1–20 (`20261120204233_add_kanban_wip_version_history.sql:8`); cột `version` (`:13`)
- [ ] Bình luận 1–2000 ký tự (`add_subtask_comment_notification.sql:38`)
- [ ] Log giờ 1–1440 phút, ghi chú 1–500 ký tự (`20261127114535_add_time_log.sql:17-18`)
- [ ] Từ chối nghiệm thu bắt buộc có lý do (`20261128004725_add_task_review.sql:24`)
- [ ] AI lỗi phải có mã lỗi (`20261128203246_add_ai_usage_log.sql:18`)

**Xóa dữ liệu (CASCADE / RESTRICT)**
- [ ] Lập bảng: xóa `project` thì bảng nào mất theo; xóa `task` thì bảng nào mất theo
- [ ] 🐞 A1: thử xóa một việc con có log giờ, xác nhận dòng `time_log` mất
- [ ] Giải thích vì sao `task_review` đổi FK cột sang RESTRICT bằng **migration mới** (`20261128102034_restrict_task_review_column_fks.sql:9-10`), không sửa migration cũ (`CLAUDE.md:83`)

**Index, view, sqlc**
- [ ] Kể được 5 index và câu truy vấn nào dùng chúng (ví dụ `ix_task_project_column`, `ix_notification_user_unread`)
- [ ] Đọc `task_view` (`create_task_tables.sql:74-86` và bản tạo lại ở `add_time_log.sql`)
- [ ] ▶ `make sqlc` không tạo thay đổi nào (`git status` sạch)
- [ ] Giải thích vì sao không sửa tay `sqlcgen/` (`CLAUDE.md:82`)
- [ ] ▶ Chạy `docs/review/sql/kiem-tra-toan-ven.sql`, mọi truy vấn trả 0 dòng vi phạm

### Tầng 3. Domain

- [ ] Đọc `domain/errors.go`, đếm số lỗi theo nhóm (auth, org, project, task…)
- [ ] Mật khẩu: ≥ 8 ký tự, có chữ và số, ≤ 72 byte (`domain/user.go:64-91`); thử mật khẩu tiếng Việt dài
- [ ] Khóa 15 phút sau 5 lần sai (`user.go:66-67`)
- [ ] 5 cột mặc định, 2 cột "Chờ nghiệm thu" thuộc nhóm `in_progress` (`domain/project.go:140-147`)
- [ ] Không xóa được cột Done cuối cùng (`project.go:340-360`)
- [ ] Giờ ước tính = SP × hệ số × 60 (`domain/task.go:98`); hệ số mặc định 4 (B1)
- [ ] `BoardRole`: ai được kéo thẻ (`domain/kanban.go:32-43`)
- [ ] `CheckMove`: thứ tự kiểm "Member vào/ra Done" trước "không có luật" (`kanban.go:56-68`)
- [ ] `EntersWIP` và `CheckWIP` (`kanban.go:71-80`)
- [ ] Nghiệm thu: ai được duyệt, cột đích khi từ chối (`domain/review.go:53-96`); 🐞 L14 cột đích khác UC07
- [ ] Cửa sổ log giờ 24 giờ sau Done (`domain/timelog.go:54-63`)
- [ ] Ngày làm việc: không tương lai, không trước ngày tạo việc, theo giờ VN (`timelog.go:66-77`)
- [ ] Ai được log giờ, ai được xóa log (`timelog.go:88-107`)
- [ ] Đúng hạn / trễ / không hạn / quá hạn theo ngày VN (`domain/report.go:43-59`)
- [ ] Mức giờ vàng < 20%, đỏ ≥ 20% (`report.go:82`, B5)
- [ ] 🐞 A2, A3: tự tính tay tỷ lệ tuân thủ và làm lại cho fixture `docs/testing/kpi3-report-fixture.md` theo **cả hai** công thức (code và quyển)
- [ ] Kiểm đầu ra AI (`domain/ai.go`)
- [ ] ▶ `cd backend && go test ./internal/domain/... -v` pass; mở `tc_design_test.go`, chọn 3 test, giải thích kỹ thuật thiết kế (phân lớp tương đương, giá trị biên)
- [ ] Lập bảng "13 quy tắc cứng (`CLAUDE.md:73-83`) → hàm → test" (đầu ra buổi 2)

### Tầng 4. Application

**Phân quyền**
- [ ] Ma trận vai trò → quyền (`application/authz/authz.go:44-48`); vẽ lại thành bảng
- [ ] 🐞 A6: liệt kê việc CEO **không** làm được trong code, so với D06
- [ ] Quyền theo dự án: Manager phụ trách (`authz.go:76-80`), người được giao

**Xác thực**
- [ ] Đọc `Login` (`application/auth/service.go:43-90`), tìm 3 chỗ `dummyHash` và giải thích chống đo thời gian
- [ ] 🐞 A11: chuẩn bị câu trả lời cho việc trả 423 khi khóa
- [ ] Đếm sai và khóa trong **một câu SQL** (▶ `git grep -n RegisterLoginFailure backend/db/queries`)
- [ ] Làm mới xoay vòng, dùng lại token → thu hồi cả họ (`auth/service.go:103-126`)
- [ ] Token kích hoạt 72 giờ, chỉ lưu hash (B7; `application/securetoken/`)

**Kanban và đồng thời**
- [ ] Đọc `Move` từ đầu đến cuối (`application/kanban/service.go:52-82`)
- [ ] Thứ tự khóa project → task (`service.go:134-144`; `db/queries/project.sql:41`, `task.sql:62`)
- [ ] `version` so 2 lớp (`service.go:110-112` và `task.sql:146-149`)
- [ ] WIP đếm trên dữ liệu đã khóa, áp cả khi Manager kéo hộ (`service.go:172-183`)
- [ ] Phát realtime **sau** commit (`service.go:76-80`)
- [ ] Nghiệm thu dùng lại `moveLocked` (`application/kanban/review.go:49-60, 126-160`)
- [ ] 🐞 A4: chỉ ra chỗ nên thêm kiểm Story Point (trong `checkRules`)
- [ ] 🐞 A5: mở `task/service.go:293` (`Update`), xác nhận không nhận `version`

**Các service khác**
- [ ] Việc con: Member tự tạo, tự chuyển, không qua `workflow_transition` (`application/subtask/`)
- [ ] Bình luận tạo thông báo cho ai (`application/comment/`, `notification/`)
- [ ] Log giờ: giờ con cộng lên cha trong báo cáo (`application/timelog/`, `CLAUDE.md:80`)
- [ ] Báo cáo chỉ tính việc gốc (`application/report/`, `CLAUDE.md:81`)
- [ ] AI: timeout, thử lại 1 lần, ghi `ai_usage_log` mỗi lần kể cả khi lỗi (`application/ai/service.go:153-178`)
- [ ] AI không ghi CSDL nào ngoài `ai_usage_log` (`CLAUDE.md:82`)
- [ ] `InTx` dùng `pgx.BeginFunc` (`infrastructure/postgres/kanban_repo.go:28-29`)

### Tầng 5. Transport

- [ ] Thứ tự middleware (`transport/httpapi/router.go:73-77`)
- [ ] WebSocket nằm ngoài nhóm Timeout 30s (`router.go:79-85`)
- [ ] Nhóm cần đăng nhập và cần quyền (`router.go:124-140`)
- [ ] Liệt kê toàn bộ route từ `router.go:113-226`, đánh dấu route nào chỉ Manager
- [ ] Bảng ánh xạ lỗi → HTTP (`errors.go`); 409 `TASK_VERSION_CONFLICT`, `TASK_WIP_LIMIT` (`errors.go:123-124`)
- [ ] Gửi lỗi domain chưa có trong bảng → client nhận gì?
- [ ] Body JSON tối đa 1 MB (`decode.go`); ▶ gửi body 2 MB thì nhận lỗi gì
- [ ] Cookie refresh `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth` (`auth_handler.go:146-155`)
- [ ] WebSocket: token qua query, kiểm trước khi nâng cấp, kiểm Origin (`ws_handler.go:39-56, 71`)
- [ ] Log không ghi query nên không lộ token (`middleware.go:30`)
- [ ] Hub: hàng đợi 32 tin, client chậm bị loại (`infrastructure/realtime/hub.go:20, 139-155`)
- [ ] Hub chỉ 1 tiến trình (`hub.go:23`): chuẩn bị câu "nhiều máy chủ thì sao"
- [ ] Rate limit 3 loại (`router.go:52-54`); lấy IP sau proxy (`ratelimit.go:114-135`)
- [ ] ▶ Đăng nhập sai 11 lần liên tiếp → thấy 429; sai 5 lần một tài khoản → thấy 423
- [ ] ▶ `cd backend && go test ./internal/transport/... ` pass

### Tầng 6. Frontend

- [ ] Cấu trúc `src/app`, `src/features/*`, `src/shared`; mỗi feature có `api/`, `model/`, `components/`
- [ ] Bảo vệ route theo đăng nhập và vai trò (`app/routes.tsx`)
- [ ] Access token chỉ trong bộ nhớ (`features/auth/model/session.ts:15-25`); ▶ DevTools → Application → localStorage trống
- [ ] F5 vẫn đăng nhập nhờ `/auth/refresh`; ▶ xem trong tab Network
- [ ] 401 → làm mới 1 lần → gửi lại (`shared/api/http.ts`, test `http.test.ts:54-86`)
- [ ] Nhiều request song song chỉ 1 lần làm mới (`session.ts:56-57`)
- [ ] Kéo thả lạc quan và hoàn tác khi lỗi (`features/kanban/api/queries.ts:24-55`)
- [ ] ▶ Mở 2 trình duyệt, kéo thẻ ở bên A, bên B thấy ngay
- [ ] ▶ Tắt mạng bên B 30 giây rồi bật, bảng tự đúng lại (`hooks/useProjectSocket.ts:71-88`)
- [ ] ▶ Mở cùng một thẻ ở 2 bên, kéo ở cả hai → bên sau thấy thông báo xung đột
- [ ] ▶ Kéo thẻ khi người nhận đã đủ WIP → thấy hộp `WipFullDialog`
- [ ] 🐞 A5 trên giao diện: mở form Sửa ở 2 bên, lưu cả hai → bên đầu bị ghi đè **không báo**
- [ ] `dropRules.ts` chỉ gợi ý, server mới quyết
- [ ] Mỗi cột 20 thẻ + "Xem thêm", cảnh báo khi bảng chạm 500 việc (README §7)
- [ ] Trang của tôi theo vai trò, Quản trị 6 mục sidebar (file 11)
- [ ] Mọi chữ hiển thị bằng tiếng Việt (`CLAUDE.md:83`, quy tắc 13); ▶ duyệt nhanh mọi màn
- [ ] ▶ `cd frontend && npm run typecheck && npm run lint && npm test` pass

### Tầng 7. Kiểm thử và chất lượng

- [ ] ▶ `make test` pass; ghi số test backend và frontend
- [ ] ▶ `make test-integration` pass (cần Docker cho testcontainers)
- [ ] ▶ `make cover`; so với 90,3% trong `docs/testing/test-report.md:103`
- [ ] Biết độ phủ chỉ đo `domain` + `application` (`Makefile`, `CORE_PKGS`)
- [ ] ▶ `make lint` sạch
- [ ] `depguard` cấm domain/application import `net/http`, `chi` (`backend/.golangci.yml`)
- [ ] Tìm test chứng minh 2 người kéo cùng lúc không vượt WIP (▶ `git grep -n "WIP" backend/internal/infrastructure/postgres/*_integration_test.go`)
- [ ] `tc_constraints_integration_test.go`: mỗi ràng buộc CSDL có test
- [ ] Đọc `docs/testing/test-design-standard.md`, `traceability-matrix.md`; chọn 1 yêu cầu, lần tới test case và test code
- [ ] Đọc `docs/testing/test-report.md`; mọi con số bạn nói ra phải tự chạy lại được
- [ ] Đọc `docs/audit/2026-12-07-bao-cao-kiem-tra.md`
- [ ] 🐞 A13: chạy bước 5 (XSS) của file 14 trên trình duyệt, ghi kết quả
- [ ] Chỉ ra **ít nhất một test do bạn tự sửa hoặc thêm** (nối với phần A14)

### Tầng 8. Triển khai

- [ ] Vẽ sơ đồ VPS: Caddy (80/443) → web, api → postgres; chỉ Caddy mở cổng (`deploy/docker-compose.prod.yml:2, 72-74`)
- [ ] CI: build → lint → unit → integration `-race`, frontend, gitleaks, Docker build (`.github/workflows/ci.yml`)
- [ ] Deploy chỉ chạy khi CI trên `main` thành công (`.github/workflows/deploy.yml:5-10, 21`)
- [ ] Migration chạy trước API bằng dịch vụ `migrate` (`docker-compose.prod.yml:21-25`)
- [ ] HTTPS tự động, HSTS, CSP, chống clickjacking (`deploy/Caddyfile`)
- [ ] `TRUST_PROXY_HEADERS=true` ở production (`docker-compose.prod.yml:43`), giải thích vì sao an toàn
- [ ] Quay lại bản trước bằng `TAG` (`deploy/deploy.sh:32, 48`)
- [ ] ▶ `./deploy/deploy.sh backup` tạo được bản `pg_dump`, giữ 14 bản (`deploy.sh:9`); thử khôi phục vào DB local
- [ ] Sao lưu đã chạy tự động định kỳ chưa? Nếu chưa, ghi vào hạn chế
- [ ] 🐞 A12: deploy lại, rồi ▶ `curl -sI https://<tên miền>` thấy `Content-Security-Policy` và `X-Frame-Options`
- [ ] ▶ Chạy lại toàn bộ lệnh kiểm tra trong file 14 trên bản deploy mới, cập nhật bảng kết quả
- [ ] Postgres không mở cổng 5432 ra Internet; ▶ thử kết nối từ máy ngoài, bị từ chối
- [ ] Chuẩn bị câu "VPS chết thì sao?"
- [ ] Đọc `docs/deploy.md`, `deploy/setup-vps.sh`, `deploy/env.production.example`

### Tầng 9. Tài liệu và quy trình AI

- [ ] Đọc `CLAUDE.md` §1–§6; thuộc 13 quy tắc cứng (`CLAUDE.md:73-83`)
- [ ] Đọc `docs/decisions.md` mục A, B (B1–B12), C
- [ ] Chọn 2–3 quyết định trong mục C, nói vì sao giữ hoặc đã đổi
- [ ] Hook `commit-msg` bắt commit AI phải có `AI-Log` (`.githooks/commit-msg`); ▶ thử commit thiếu trailer, thấy bị chặn
- [ ] Hook `post-commit` + `fix.sh luu` tự ghi "Phần tôi đã sửa" (file 15 §1.2)
- [ ] ▶ `git config core.hooksPath` trả `.githooks`
- [ ] ▶ `git log --format='%h %s' --grep='Human-Edit: yes'` đếm commit Human-Edit; 🐞 A14 hiện chỉ 1
- [ ] Điền "Phần tôi đã sửa" cho 22 entry còn trống trong `docs/ai-log/entries/`
- [ ] Đọc 3 entry tiêu biểu: `2026-11-19-05-feature-auth.md`, `2026-11-21-02-feature-kanban.md`, `2026-11-29-01-feature-ai.md`
- [ ] Đọc `docs/gates/README.md` và 1 file cổng, ví dụ `feature-kanban.md`
- [ ] Lướt `.claude/skills/`, biết skill `worktrack-domain` chứa công thức gì
- [ ] Biết nghĩa B của Human Edit: AI chỉ đề xuất, Manager duyệt (file 15)
- [ ] ▶ Chạy xuất nhật ký AI theo file 15, kiểm dòng "Commit người dùng hoàn thiện sau AI"

---

## Phần C. Thử trên giao diện theo vai trò

Đăng nhập lần lượt từng vai trò sau `make seed`. Mỗi ô: làm được điều phải được, **bị chặn** điều không được.

| Vai trò | Phải làm được | Phải bị chặn |
|---|---|---|
| Admin | [ ] tạo tài khoản, phòng ban, chức danh, kỹ năng · [ ] sửa hệ số SP → giờ | [ ] tạo dự án · [ ] kéo thẻ · [ ] tạo tài khoản CEO |
| CEO | [ ] xem mọi dự án · [ ] Dashboard công ty · [ ] tạo tài khoản CEO | [ ] tạo dự án · [ ] giao việc · [ ] nghiệm thu (🐞 A6) |
| Manager | [ ] tạo dự án, cột, luật chuyển · [ ] tạo việc cha, giao việc · [ ] kéo vào Done · [ ] nghiệm thu duyệt / từ chối · [ ] dùng Trợ lý AI · [ ] xem báo cáo dự án | [ ] xem dự án của Manager khác |
| Member | [ ] nhận việc · [ ] kéo việc của mình · [ ] tạo việc con · [ ] bình luận · [ ] log giờ | [ ] kéo vào Done · [ ] kéo việc người khác · [ ] log giờ vào việc Done quá 24 giờ · [ ] giao việc |

- [ ] ▶ Với mỗi ô "bị chặn", gọi thẳng API bằng `curl` (không qua giao diện) và xác nhận server trả 403 hoặc 404

---

## Phần D. Chuẩn bị vấn đáp

- [ ] Kể lại đường đi kéo thẻ qua 9 tầng không nhìn giấy (file 16 mục 10)
- [ ] Trả lời thành tiếng 3 câu khó nhất (file 16 mục 11)
- [ ] Trả lời thành tiếng mọi câu 💬 ở file 16 (khoảng 45 câu), đánh dấu câu còn lúng túng
- [ ] Đọc lại mục 💬 của file 01–10, mỗi file chọn 2 câu luyện
- [ ] Có số liệu thật trong tay: số bảng, số test, độ phủ, số commit, số entry nhật ký AI
- [ ] Có sẵn bản demo chạy được ở local **và** trên VPS (phòng mạng hỏng)
- [ ] Quyển TLCN và code đã khớp nhau ở mọi chỗ trong phần A, hoặc có ghi hạn chế

---

### Ghi chú của tôi (ngày …)

- Tầng đã xong: …
- Lỗi đã sửa (commit): …
- Còn lúng túng: …

*Checklist do Claude soạn ngày 10/12/2026 từ mã nguồn nhánh `docs/review-v1-cap-nhat` và các file rà soát 00–16. Bạn là người quyết định cuối với mọi mục 🐞.*
