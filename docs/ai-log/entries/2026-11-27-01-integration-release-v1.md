---
title: Tích hợp từng bước các nhánh vào release/v1
date: 2026-11-27
tool: Claude Code
model: claude-opus-5-5
surface: terminal
type: review
scope: Tích hợp release/v1 (bước 01..12)
---

## Mục tiêu
Gộp lần lượt các nhánh tính năng vào `release/v1` (không phải `main`). Mỗi bước: đọc kết quả test sau gộp, rà cấu hình, dọn code rác (chỉ khi bản cuối `test/test-cases` không còn dùng), chạy lại test, viết báo cáo `docs/integration/<NN>-<nhanh>.md`.

## Prompt đã dùng
### Bước 01 — chore/ai-workflow
> Chế độ tự chạy (CLAUDE.md §7c) — không hỏi người dùng. Đang TÍCH HỢP từng bước vào nhánh release/v1 (KHÔNG phải main). Bước 01/9: vừa gộp nhánh chore/ai-workflow … Việc phải làm: 1. TEST … 2. CẤU HÌNH … 3. CODE RÁC … 4. Chạy lại … 5. BÁO CÁO docs/integration/01-ai-workflow.md … 6. Commit báo cáo qua skill ai-usage-log … [rút gọn]

### Bước 02 — chore/scaffold
> Chế độ tự chạy (CLAUDE.md §7c) — không hỏi người dùng. Đang TÍCH HỢP từng bước vào nhánh release/v1 (KHÔNG phải main). Bước 02/9: vừa gộp nhánh chore/scaffold … Việc phải làm: 1. TEST … 2. CẤU HÌNH … 3. CODE RÁC … 4. Chạy lại … 5. BÁO CÁO docs/integration/02-scaffold.md … 6. Commit báo cáo qua skill ai-usage-log … [rút gọn]

### Bước 03 — feature/auth
> Chế độ tự chạy (CLAUDE.md §7c) — không hỏi người dùng. Đang TÍCH HỢP từng bước vào nhánh release/v1 (KHÔNG phải main). Bước 03/9: vừa gộp nhánh feature/auth … Việc phải làm: 1. TEST … 2. CẤU HÌNH … 3. CODE RÁC … 4. Chạy lại … 5. BÁO CÁO docs/integration/03-auth.md … 6. Commit báo cáo qua skill ai-usage-log … [rút gọn]

### Bước 05 — feature/projects
> Chế độ tự chạy (CLAUDE.md §7c) — không hỏi người dùng. Đang TÍCH HỢP từng bước vào nhánh release/v1 (KHÔNG phải main). Bước 05/9: vừa gộp nhánh feature/projects … Việc phải làm: 1. TEST … 2. CẤU HÌNH … 3. CODE RÁC … 4. Chạy lại … 5. BÁO CÁO docs/integration/05-projects.md … 6. Commit báo cáo qua skill ai-usage-log … [rút gọn]

### Bước 07 — docs/manual-testing
> Chế độ tự chạy (CLAUDE.md §7c) — không hỏi người dùng. Đang TÍCH HỢP từng bước vào nhánh release/v1 (KHÔNG phải main). Bước 07/9: vừa gộp nhánh docs/manual-testing … Việc phải làm: 1. TEST … 2. CẤU HÌNH … 3. CODE RÁC … 4. Chạy lại … 5. BÁO CÁO docs/integration/07-manual-testing.md … 6. Commit báo cáo qua skill ai-usage-log … [rút gọn]
### Bước 08 — feature/kanban
> Chế độ tự chạy (CLAUDE.md §7c) — không hỏi người dùng. Đang TÍCH HỢP từng bước vào nhánh release/v1 (KHÔNG phải main). Bước 08/9: vừa gộp nhánh feature/kanban … Việc phải làm: 1. TEST … 2. CẤU HÌNH … 3. CODE RÁC … 4. Chạy lại … 5. BÁO CÁO docs/integration/08-kanban.md … 6. Commit báo cáo qua skill ai-usage-log … [rút gọn]

### Bước 10 — feature/subtasks
> Chế độ tự chạy (CLAUDE.md §7c) — không hỏi người dùng. Đang TÍCH HỢP từng bước vào nhánh release/v1 (KHÔNG phải main). Bước 10/14: vừa gộp nhánh feature/subtasks … Việc phải làm: 1. TEST … 2. CẤU HÌNH … 3. CODE RÁC … 4. Chạy lại … 5. BÁO CÁO docs/integration/10-subtasks.md … 6. Commit báo cáo qua skill ai-usage-log … [rút gọn]

### Bước 11 — feature/logtime
> Chế độ tự chạy (CLAUDE.md §7c) — không hỏi người dùng. Đang TÍCH HỢP từng bước vào nhánh release/v1 (KHÔNG phải main). Bước 11/14: vừa gộp nhánh feature/logtime … Việc phải làm: 1. TEST … 2. CẤU HÌNH … 3. CODE RÁC … 4. Chạy lại … 5. BÁO CÁO docs/integration/11-logtime.md … 6. Commit báo cáo qua skill ai-usage-log … [rút gọn]

### Bước 12 — feature/review
> Chế độ tự chạy (CLAUDE.md §7c) — không hỏi người dùng. Đang TÍCH HỢP từng bước vào nhánh release/v1 (KHÔNG phải main). Bước 12/14: vừa gộp nhánh feature/review … Việc phải làm: 1. TEST … 2. CẤU HÌNH … 3. CODE RÁC … 4. Chạy lại … 5. BÁO CÁO docs/integration/12-review.md … 6. Commit báo cáo qua skill ai-usage-log … [rút gọn]

## Nội dung AI tạo ra
### Bước 01 — chore/ai-workflow
- `.gitignore`: thêm `.playwright-mcp/` (trước đó chỉ được bỏ qua nhờ `.git/info/exclude` cục bộ).
- `docs/integration/01-ai-workflow.md`: báo cáo bước 01 (test, cấu hình, code rác, việc người dùng tự kiểm, điểm không chắc chắn).
- Entry nhật ký này.

### Bước 02 — chore/scaffold
- Phân loại test lỗi `TestNewPool_RealPostgres_Pings` là lỗi có sẵn (không Docker, B12) → tạo GitHub issue #12, không sửa.
- Rà cấu hình (env, compose, CI, Makefile, tidy, lockfile, sqlc, goose, gitignore, JSON, gitleaks, golangci-lint): không cần commit `fix(config)`.
- Rà code rác (deadcode, knip, grep): mọi mục giữ lại vì dùng ở bước sau hoặc bản cuối giữ nguyên; không có commit `chore(cleanup)`.
- `docs/integration/02-scaffold.md`: báo cáo bước 02.

### Bước 03 — feature/auth
- Đọc kết quả test sau gộp: 228/228 pass, không có lỗi do gộp → không commit `fix(integration)`. Ghi bình luận vào issue #12 (test Ping đã pass khi có `TEST_DATABASE_URL`).
- Rà cấu hình: `.env.example` lệch tên biến so với `backend/cmd/api/config.go` (SMTP_USER/MAIL_FROM, thiếu APP_BASE_URL…); không sửa được vì settings chặn `Edit(./.env*)` → tạo issue #13. Các mục khác sạch, không có commit `fix(config)`.
- Rà code rác (deadcode rỗng; knip chỉ báo export/type chưa dùng, đều còn dùng ở bước sau hoặc bản cuối) → không có commit `chore(cleanup)`.
- `docs/integration/03-auth.md`: báo cáo bước 03.

### Bước 04 — feature/org
- Đọc kết quả test sau gộp: 513/513 pass, không lỗi do gộp → không commit `fix(integration)`, không tạo issue.
- Rà cấu hình: bước này không đổi file cấu hình, không thêm biến môi trường; tidy/lockfile/sqlc/goose/gitleaks/golangci-lint sạch → không commit `fix(config)`.
- Rà code rác: deadcode rỗng; knip chỉ báo export/type (`adminKeys`, `Ref`, `PaginationProps`, `SelectProps`…) giữ nguyên ở bản cuối → không commit `chore(cleanup)`.
- Ghi điểm không chắc: CEO có quyền ghi cơ cấu tổ chức (`ManageOrg`).
- `docs/integration/04-org.md`: báo cáo bước 04.

### Bước 05 — feature/projects
- Đọc kết quả test sau gộp: 693/693 pass, không lỗi do gộp → không commit `fix(integration)`, không tạo issue.
- Rà cấu hình: bước này không đổi file cấu hình, không thêm biến môi trường; tidy/lockfile/sqlc/goose (3 migration)/gitleaks/golangci-lint sạch → không commit `fix(config)`.
- Rà code rác: deadcode rỗng; knip báo thêm `projectKeys` — bản cuối `test/test-cases` dùng ở `features/kanban` → giữ; không commit `chore(cleanup)`.
- Ghi điểm không chắc: Admin 403/404, Manager phụ trách cố định, độ phủ giảm còn 90,3%, tồn đọng issue #4.
- `docs/integration/05-projects.md`: báo cáo bước 05.

### Bước 06 — feature/tasks
- Đọc kết quả test sau gộp: 831/831 pass, không lỗi do gộp → không commit `fix(integration)`, không tạo issue.
- Rà cấu hình: không thêm biến môi trường; tidy/lockfile/sqlc/goose (4 migration)/gitleaks/golangci-lint sạch → không commit `fix(config)`.
- Rà code rác: deadcode báo `domain.StoryPointScale` — không ai gọi ở cả HEAD lẫn bản cuối `test/test-cases` (FE dùng hằng `STORY_POINTS` riêng) → xóa (`chore(cleanup)`). knip báo thêm `taskKeys`, `Ref` (tasks) — bản cuối dùng ở `features/kanban` → giữ.
- `docs/integration/06-tasks.md`: báo cáo bước 06.

### Bước 07 — docs/manual-testing
- Nhánh chỉ có tài liệu (5 file trong `docs/`). Test sau gộp/sau dọn 831/831 → không `fix(integration)`, không issue mới.
- Rà cấu hình: không file cấu hình nào đổi; đối chiếu mọi target `make`, script, đường dẫn, endpoint và trường JSON trong `manual-test-guide.md` với `Makefile`/`router.go`/sqlc → khớp. Không commit `fix(config)`.
- Rà code rác: deadcode rỗng, knip giống bước 06 → giữ; không commit `chore(cleanup)`.
- `docs/integration/07-manual-testing.md`: báo cáo bước 07.

### Bước 08 — feature/kanban
- 16 commit CF-04/CF-05 (Kanban kéo thả, WIP, WebSocket, KPI 1) + chuẩn kiểm thử và script test. Test sau gộp/sau dọn 974/974 → không `fix(integration)`, không issue mới.
- Rà cấu hình: không biến môi trường mới; dependency mới (`coder/websocket`, `@dnd-kit/core`) khớp CLAUDE.md; tidy/lockfile/sqlc sạch; 5 migration validate OK. Không commit `fix(config)`.
- Rà code rác: deadcode rỗng; export knip báo đều dùng nội bộ và còn ở bản cuối → giữ. Không commit `chore(cleanup)`.
- `docs/integration/08-kanban.md`: báo cáo bước 08.

### Bước 10 — feature/subtasks
- 10 commit CF-07 (việc con, bình luận, thông báo, chuông Topbar) + 2 migration. Test sau gộp/sau dọn 1272/1272 → không `fix(integration)`, không issue mới.
- `fix(config)` `.env.example`: `SMTP_USER`→`SMTP_USERNAME`, `MAIL_FROM`→`SMTP_FROM` (đặt trong ngoặc kép vì script `source .env`), thêm `APP_BASE_URL`, bỏ `REFRESH_TOKEN_TTL` (không code nào đọc), `JWT_SECRET` mẫu đủ 32 byte. Bình luận vào issue #13, không đóng.
- Rà code rác: deadcode rỗng; knip báo thêm `notificationKeys`, `AppNotification`, `NotificationType` — dùng nội bộ, còn ở bản cuối `feature/ai` → giữ. Không commit `chore(cleanup)`.
- `docs/integration/10-subtasks.md`: báo cáo bước 10.

### Bước 11 — feature/logtime
- 16 commit CF-08 (bảng `time_log`, giờ thực tế trong `task_view`, API ghi/xem/xóa log, hộp Log giờ, thanh giờ trên thẻ Kanban) + 1 migration. Test sau gộp/sau dọn 1516/1516 → không `fix(integration)`, không issue mới.
- Rà cấu hình: không biến môi trường mới, không khác biệt sau `go mod tidy`/lockfile/`sqlc`; không commit `fix(config)`.
- Rà code rác: deadcode rỗng; knip không có mục mới so với bước 10; không TODO/debug/comment-out; không còn đường dẫn cũ của `HoursLevelMark`/`hoursTone`. Không commit `chore(cleanup)`.
- `docs/integration/11-logtime.md`: báo cáo bước 11.

### Bước 12 — feature/review
- 11 commit CF-09 (bảng `task_review`, use case Duyệt/Từ chối dùng lại luật chuyển cột Kanban, API `/review/approve|reject`, `/reviews`, giao diện khối Nghiệm thu và hộp Từ chối) + 2 migration. Test sau gộp/sau dọn 1650/1650 → không `fix(integration)`, không issue mới.
- Rà cấu hình: không biến môi trường mới, không đổi file cấu hình; tidy/lockfile/`sqlc`/goose/gitleaks/golangci-lint sạch → không commit `fix(config)`.
- Rà code rác: deadcode rỗng; knip giống bước 11 (chỉ lệch số dòng `afterTaskWrite`); không TODO/debug/comment-out trong diff → không commit `chore(cleanup)`.
- `docs/integration/12-review.md`: báo cáo bước 12.

## Phần tôi đã sửa / hoàn thiện
**Các lần tự sửa (tự ghi từ commit Human-Edit):**
<!-- human-edits:start -->
- 13/12/2026 `bc4e0ba` — **docs(ai-log): duyệt phần tự sửa 2026-11-27-01-integration-release-v1**
  File: (không đổi mã)
<!-- human-edits:end -->

(Câu chữ do Claude tổng hợp từ lịch sử git ngày 2026-12-13; tôi đã đọc và duyệt.)
Tôi đã đọc và dùng nguyên bản AI tạo, không chỉnh sửa riêng.

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Bước 01: commit `fix(config)` đầu tiên bị hook `commit-msg` chặn vì trailer `AI-Log` trỏ tới entry chưa tạo | Viết commit trước khi tạo entry nhật ký | Hook báo "file không tồn tại" | Tạo entry rồi commit lại kèm entry |
| Bước 01: commit `8712025` đặt `Co-Authored-By` thành đoạn riêng sau `AI-Log`, nên git chỉ coi đoạn cuối là trailer → `ai_log.py check` báo thiếu `AI-Log` | Không để ý cách git phân tích trailer (chỉ đoạn cuối) | Chạy `ai_log.py check` sau commit | Không amend (cấm); các commit sau gộp mọi trailer vào một đoạn; ghi ở báo cáo mục f |

## Kiểm chứng
### Bước 01
- Test sau gộp và sau dọn: 0 test (chưa có backend/frontend ở bước này).
- `bash -n` các script/hook, `py_compile` các file Python: OK.
- `gitleaks detect`: no leaks found (85 commit).
- JSON hợp lệ: `.claude/settings.json`, `.mcp.json`, `.vscode/*.json`.

### Bước 02
- Test sau gộp và sau dọn: 10 test, pass 9, fail 1 (cùng test, lỗi môi trường không Docker — issue #12).
- `go mod tidy`, `npm install --package-lock-only`: không khác biệt. `goose validate`: OK. `sqlc generate`: chưa có query (đúng ở bước này).
- `golangci-lint run`: 0 issues. `deadcode -test ./...`: rỗng. `gitleaks detect`: no leaks found (87 commit).

### Bước 03
- Test sau gộp và sau dọn: 228 test, pass 228 (API 67, Unit 86, FE 75); coverage 94.0%.
- `go mod tidy`, lockfile, `sqlc generate`: không khác biệt. `goose validate`: OK. `golangci-lint run`: 0 issues. `gitleaks detect`: no leaks found.

### Bước 04
- Test sau gộp và sau dọn: 513 test, pass 513 (API 216, Unit 190, FE 107); coverage 92.4%.
- `go mod tidy`, lockfile, `sqlc generate`: không khác biệt. `goose validate` (2 migration): OK. `golangci-lint run`: 0 issues. `gitleaks detect`: no leaks found.

### Bước 05
- Test sau gộp và sau dọn: 693 test, pass 693 (API 271, Unit 289, FE 133); coverage 90.3%.
- `go mod tidy`, lockfile, `sqlc generate`: không khác biệt. `goose validate` (3 migration): OK. `golangci-lint run`: 0 issues. `gitleaks detect`: no leaks found.

### Bước 06
- Test sau gộp: 831 test, pass 831 (API 328, Unit 332, FE 171); coverage 90.3%.
- `go mod tidy`, lockfile, `sqlc generate`: không khác biệt. `goose validate` (4 migration): OK. `golangci-lint run`: 0 issues. `gitleaks detect`: no leaks found.

### Bước 07
- Test sau gộp và sau dọn: 831 test, pass 831 (API 328, Unit 332, FE 171); coverage 90.4%.
- `go mod tidy`, lockfile, `sqlc generate`: không khác biệt. `goose validate` (4 migration): OK. `golangci-lint run`: 0 issues. `gitleaks detect`: no leaks found. JSON `.claude/settings.json`, `.mcp.json`: hợp lệ.

### Bước 08
- Test sau gộp và sau dọn: 974 test, pass 974 (API 363, Unit 391, FE 220); coverage 90.2%.
- `go mod tidy`, lockfile, `sqlc generate`: không khác biệt. `goose validate` (5 migration): OK. `golangci-lint run`: 0 issues. `gitleaks detect`: no leaks found. JSON `.claude/settings.json`, `.mcp.json`: hợp lệ.

### Bước 09
- Gộp `test/test-cases` (không xung đột). Test sau gộp và sau dọn: 1150 test, pass 1150 (API 363, Integration 7, Unit 557, FE 223); coverage 90.4%.
- `go mod tidy`, lockfile, `sqlc generate`: không khác biệt. `goose validate` (5 migration): OK. `golangci-lint run`: 0 issues. `gitleaks detect`: no leaks found. JSON `.claude/settings.json`, `.mcp.json`: hợp lệ.
- Không có commit `fix(integration)`/`fix(config)`/`chore(cleanup)`. Ghi chú: `deny` `.env*` trong settings bị thu hẹp — để người dùng quyết (báo cáo §f).

### Bước 10
- Gộp `feature/subtasks` (không xung đột). Test sau gộp và sau dọn: 1272 test, pass 1272 (API 405, Integration 7, Unit 613, FE 247); coverage 89.8%. `TestCollab_ServiceFlow_CF07` (Postgres thật) pass.
- `source .env.example` OK. `go mod tidy`, lockfile, `sqlc generate`: không khác biệt. `goose validate` (7 migration): OK. `golangci-lint run`: 0 issues. `gitleaks detect`: no leaks found. JSON `.claude/settings.json`, `.mcp.json`: hợp lệ.

### Bước 11
- Gộp `feature/logtime` (không xung đột). Test sau gộp và sau dọn: 1516 test, pass 1516 (API 442, Integration 7, Unit 753, FE 314); coverage 89.7%. 5 test Postgres thật `TestTimeLog_*_CF08` pass.
- `go mod tidy`, lockfile, `sqlc generate`: không khác biệt. `goose validate` (8 migration): OK. `golangci-lint run`: 0 issues. `gitleaks detect`: no leaks found. JSON `.claude/settings.json`, `.mcp.json`: hợp lệ. `bash -n scripts/auto-run.sh`: OK.

### Bước 12
- Gộp `feature/review` (không xung đột). Test sau gộp và sau dọn: 1650 test, pass 1650 (API 468, Integration 7, Unit 829, FE 346); coverage 89.9%. Test Postgres thật `TestReviewRepo_*_CF09` pass.
- `go mod tidy`, lockfile, `sqlc generate`: không khác biệt. `goose validate` (10 migration): OK. `golangci-lint run`: 0 issues. `gitleaks detect`: no leaks found. JSON `.claude/settings.json`, `.mcp.json`: hợp lệ.

### Bước 13
- Gộp `feature/reports` (không xung đột). Test sau gộp và sau dọn: 1709 test, pass 1709 (API 479, Integration 7, Unit 860, FE 363); coverage 90.4%. Test Postgres thật `TestReport_RepoAndService_CF10_CF11` pass.
- `go mod tidy`, lockfile, `sqlc generate`: không khác biệt. `goose validate` (10 migration): OK. `golangci-lint run`: 0 issues. `gitleaks detect`: no leaks found. JSON `.claude/settings.json`, `.mcp.json`: hợp lệ.
- knip mới (`reportKeys`, `makeTaskRow`, `HoursLevel`, `DeadlineState`, `ProjectListParams`): giữ vì còn ở bản cuối `feature/ai`. Không có commit `fix(integration)`/`fix(config)`/`chore(cleanup)`. Báo cáo: `docs/integration/13-reports.md`.

### Bước 14
- Gộp `feature/ai` (không xung đột). Test sau gộp và sau dọn: 1831 test, pass 1831 (API 499, Integration 7, Unit 945, FE 380); coverage 90.7%. Test Postgres thật `TestAIRepo_LogUsageAndCandidates_CF12` pass.
- `go mod tidy`, lockfile, `sqlc generate`: không khác biệt. `goose validate` (11 migration): OK. `golangci-lint run`: 0 issues. `gitleaks detect`: no leaks found. JSON `.claude/settings.json`, `.mcp.json`: hợp lệ.
- `fix(config)` `ded8b98`: `docker-compose.yml` chưa truyền `GEMINI_API_KEY`/`GEMINI_MODEL`/`AI_TIMEOUT` cho service `api` → thêm; `.env.example` thêm chú thích mặc định. Chưa chạy `docker compose up` thật (máy không có Docker) — để người dùng xác nhận.
- knip mới (`Timed`, `AiDecomposeDialogProps`, `AiSuggestAssigneesProps`, `AssigneeSuggestion`, `DecomposeItem`): giữ vì dùng nội bộ / là API công khai của feature. Không có commit `fix(integration)`/`chore(cleanup)`. Báo cáo: `docs/integration/14-ai.md`.
