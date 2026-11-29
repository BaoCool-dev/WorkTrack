# Tích hợp bước 10/14 — `feature/subtasks` → `release/v1`

- Ngày: 2026-11-29 · Chế độ tự chạy (CLAUDE.md §7c) · Thực hiện: Claude Code (claude-opus-5-5)
- Merge commit: `ea1ca71` (cha: `c215505` = HEAD sau bước 09, tag `integ/09-test-cases`). Gộp không xung đột.

## (a) Nhánh gộp

| Mục | Giá trị |
|---|---|
| Số commit mang vào | 10 (`9dc678c` … `1f8e075`), cộng merge commit `ea1ca71` |
| Thay đổi | 59 file, +5028 / −20 dòng |
| Chức năng mang vào | **CF-07**: việc con 1 cấp (tạo/chuyển/xóa, không qua `workflow_transition`, không Story Point), bình luận trên công việc, thông báo (`task_assigned`, `task_commented`, `review_rejected` định nghĩa sẵn) và chuông thông báo trên Topbar |
| Backend | `application/{subtask,comment,notification}`, `domain/collab.go`, `postgres/collab_repo.go`, `httpapi/collab_handler.go`; 10 route mới (`/tasks/{id}/subtasks`, `/tasks/{id}/comments`, `/subtasks/{id}/move`, `DELETE /subtasks/{id}`, `/me/notifications…`) |
| Migration | `20261127014848_add_subtask_comment_notification.sql`, `20261127065443_add_notification_fk_indexes.sql` |
| Frontend | `features/notifications/` (NotificationBell), `tasks/components/{SubtasksSection,CommentsSection}.tsx`, hook/API tương ứng |
| Dependency mới | Không có |
| Khác | Gate `docs/gates/feature-subtasks.md`, entry `2026-11-27-03-feature-subtasks.md`, 11 dòng mục C trong `docs/decisions.md`, ma trận truy vết, hướng dẫn kiểm thử tay, 3 ảnh minh chứng |

## (b) Test

| Thời điểm | Tổng | Pass | Fail | Skip | Backend API | Backend Integration | Backend Unit | FE Unit/UI | Độ phủ domain + application |
|---|---|---|---|---|---|---|---|---|---|
| Sau gộp (`.ai-log/integration/10-subtasks/after-merge`) | 1272 | 1272 | 0 | 0 | 405 | 7 | 613 | 247 | 89,8% |
| Sau dọn (`.ai-log/integration/10-subtasks/after-cleanup`) | 1272 | 1272 | 0 | 0 | 405 | 7 | 613 | 247 | 89,8% |

So với bước 09 (1150): thêm 122 test (API +42, Unit +56, FE +24). Không có test lỗi → không commit `fix(integration)`, không tạo issue mới. Cột Integration giữ 7 vì script đếm theo đơn vị khác số hàm test; `go-integration.json` cho thấy test mới `TestCollab_ServiceFlow_CF07` (Postgres thật) đã chạy và pass.

## (c) Cấu hình

| Vấn đề | Mức | Xử lý | Commit |
|---|---|---|---|
| `.env.example` lệch `backend/cmd/api/config.go`: `SMTP_USER` (code đọc `SMTP_USERNAME`), `MAIL_FROM` (code đọc `SMTP_FROM`), thiếu `APP_BASE_URL`; thừa `REFRESH_TOKEN_TTL` (không code nào đọc, kể cả bản cuối `feature/ai`). Có sẵn từ bước 03 (issue #13) | Trung bình | Đổi tên, thêm `APP_BASE_URL`, bỏ `REFRESH_TOKEN_TTL`. `SMTP_FROM` đặt trong ngoặc kép vì `scripts/dev-local.sh`/`seed.sh` `source .env` (ký tự `<` `>` không ngoặc sẽ thành chuyển hướng shell). Đã thử `source .env.example` OK. Bình luận vào issue #13, không tự đóng | `58565c3` |
| `JWT_SECRET` mẫu `change-me-at-least-32-bytes` chỉ 27 byte, trong khi `config.go` bắt buộc ≥ 32 → chép nguyên `.env.example` thì API không khởi động | Trung bình | Đổi thành chuỗi giữ chỗ 46 byte | `58565c3` |
| `GEMINI_API_KEY`, `GEMINI_MODEL`, `AI_TIMEOUT` chưa có code đọc ở HEAD | — | Giữ — bản cuối `feature/ai` đọc trong `config.go` | — |
| Bước này không mang thêm biến môi trường | — | Rà `Getenv`/`getenv` trong `backend`, `import.meta.env` trong `frontend/src` | — |
| `docker-compose.yml`, `.github/workflows`, `Makefile`, `.gitignore`, `scripts/`, `.claude/`, `go.mod`, `package.json` | — | Không đổi ở bước này | — |
| `go mod tidy`, `npm install --package-lock-only`, `sqlc generate` | — | `git status` sạch, không khác biệt | — |
| Goose: 7 migration, timestamp tăng dần, không trùng; `goose -dir backend/db/migrations validate` | — | rc=0 | — |
| `.claude/settings.json`, `.mcp.json` | — | JSON hợp lệ | — |
| `gitleaks detect` | — | no leaks found | — |
| `golangci-lint run ./...` | — | 0 issues | — |

## (d) Code rác

| Mục | Bằng chứng | Xử lý | Commit |
|---|---|---|---|
| `deadcode.txt` | Rỗng | Không có gì | — |
| knip — mục mới: `notificationKeys` (`notifications/api/queries.ts:5`), `AppNotification`, `NotificationType` (`notifications/index.ts`, `model/types.ts`) | Dùng trong chính module (`queries.ts:7,8,13,23,31`; `notificationsApi.ts:3`, `NotificationBell.test.tsx`); chỉ là `export` thừa. Bản cuối `feature/ai` vẫn có | Giữ — dùng ở bước sau / còn ở bản cuối | — |
| knip — các mục cũ (`adminKeys`, `useSession`, `useCanAccess`, `ForbiddenState`, `healthKeys`, `fetchHealth`, `useHealth`, `backoffDelay`, `applyBoardEvent`, `UNASSIGNED`, `entersWip`, `useProject`, `afterTaskWrite`, `TOAST_DURATION_MS`, các type/`*Props`) | Đã xét ở bước 03–09 | Giữ (lý do như các bước trước) | — |
| knip — dependency không dùng | Không báo | Không có gì | — |
| TODO/FIXME, `console.log`, `fmt.Print*` trong diff bước này | `grep` diff `backend frontend scripts`: không trúng | Không có gì | — |
| Code bị comment-out | Rà diff: không có | Không có gì | — |
| Đường dẫn nhắc trong `docs/gates/feature-subtasks.md`, `docs/testing/manual-test-guide.md`, entry `2026-11-27-03` | Đều tồn tại | Không có gì | — |
| Test, migration, nhật ký AI, báo cáo gate, tài liệu kiểm thử | Thuộc loại cấm xóa | Giữ | — |

Không có commit `chore(cleanup)` → không có gì phải revert.

## (e) Việc người dùng tự kiểm

```bash
git diff integ/09-test-cases..HEAD --stat
git diff integ/09-test-cases..HEAD -- backend/db/migrations backend/db/queries
git diff integ/09-test-cases..HEAD -- backend/internal/domain/collab.go backend/internal/application/subtask backend/internal/application/comment backend/internal/application/notification
git diff integ/09-test-cases..HEAD -- backend/internal/transport/httpapi/collab_handler.go backend/internal/transport/httpapi/router.go
git diff integ/09-test-cases..HEAD -- frontend/src/features/notifications frontend/src/features/tasks/components
git diff integ/09-test-cases..HEAD -- .env.example docs/decisions.md
make migrate-up && make seed
make dev-local
cd backend && go test -tags integration ./internal/infrastructure/postgres/ -run Collab -v   # cần TEST_DATABASE_URL
```
Màn hình (1366×768): chi tiết dự án → mở một công việc cha (hộp chi tiết) → mục "Việc con", "Bình luận"; chuông trên Topbar.
- **Member là người nhận việc cha**: tạo việc con, chuyển cột (kể cả Hoàn thành), xóa (xác nhận ngay trong hàng, Esc hủy); không có ô Story Point ở con.
- **Member khác** (không nhận việc cha): không tạo/chuyển/xóa được con (API trả lỗi quyền).
- **Manager**: bình luận → người nhận và người tạo nhận thông báo; giao lại việc cha cho người khác → người mới nhận `task_assigned`, chuông tăng số trong ≤ 30 giây; "Đánh dấu đã đọc tất cả".
- **CEO / Admin**: xem được việc con và bình luận, không có ô viết bình luận.
- Sao chép `.env.example` thành `.env` mới (thử ở thư mục tạm) để chắc API khởi động với giá trị mẫu.

## (f) Không chắc chắn — để người dùng quyết

1. **Bỏ `REFRESH_TOKEN_TTL` khỏi `.env.example`**: không code nào đọc (thời hạn refresh token đang cố định trong code). Nếu định cho cấu hình được thì thêm lại cùng lúc sửa `config.go`.
2. **Issue #13** đã được xử lý trên `release/v1` nhưng AI không tự đóng; đóng khi `release/v1` vào `main`.
3. **Cột Integration của `summary.md` không tăng** dù có thêm `TestCollab_ServiceFlow_CF07` (đã xác minh test này chạy và pass trong `go-integration.json`). Cách script đếm cột này chưa rõ; AI không sửa script vì script thuộc quy trình tích hợp.
4. **Độ phủ domain + application giảm 90,4% → 89,8%** do gói mới. Vẫn trên ngưỡng gate, nhưng nên xem các nhánh lỗi của `subtask`/`comment` chưa test.
5. Các giả định mục C của nhánh (chuông polling 30 giây, thông báo cũ còn hiện sau khi bị gỡ khỏi dự án, kiểm vai trò ở `domain.CheckSubtaskActor` chưa gom vào `authz`, con không khóa sau nghiệm thu) — người dùng xác nhận khi chỉnh sửa (commit `Human-Edit: yes`).
