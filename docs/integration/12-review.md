# Tích hợp bước 12/14 — `feature/review` → `release/v1`

- Ngày: 2026-11-29 · Chế độ tự chạy (CLAUDE.md §7c) · Thực hiện: Claude Code (claude-opus-5-5)
- Merge commit: `21bf4b0` (cha: `cd0430d` = HEAD sau bước 11, tag `integ/11-logtime`). Gộp không xung đột.

## (a) Nhánh gộp

| Mục | Giá trị |
|---|---|
| Số commit mang vào | 11 (`761524c` … `9fc99c5`), cộng merge commit `21bf4b0` |
| Thay đổi | 42 file, +2956 / −17 dòng |
| Chức năng mang vào | **CF-09 Nghiệm thu**: Manager phụ trách dự án Duyệt / Từ chối công việc cha ở cột "Chờ nghiệm thu" (cột cuối nhóm `in_progress`); Duyệt chuyển sang cột đầu nhóm `done`, Từ chối (bắt buộc lý do 1–500 ký tự) trả về cột đầu nhóm `in_progress` và báo người nhận; lịch sử nghiệm thu; cảnh báo (không chặn) khi việc con chưa xong |
| Backend | `domain/review.go`, `application/kanban/review.go` (dùng lại luật chuyển cột, WIP, `version`, lịch sử chuyển của `kanban.Service`), `postgres/review_repo.go`, `httpapi/review_handler.go`; route `POST /review/approve`, `POST /review/reject`, `GET /reviews` trong `router.go`; wiring `Reviews` trong `cmd/api/main.go`; mã lỗi mới `COLUMN_HAS_REVIEWS` (409) khi xóa cột đã có lịch sử nghiệm thu |
| Migration | `20261128004725_add_task_review.sql` (bảng `task_review`), `20261128102034_restrict_task_review_column_fks.sql` (FK cột → `ON DELETE RESTRICT`; cả hai cùng nhánh, không sửa migration của nhánh trước) |
| Frontend | `tasks/components/{ReviewSection,RejectReviewDialog}.tsx`, `tasks/model/review.ts`, API/hook trong `tasks/api`; `TaskDetailDialog` thêm khối Nghiệm thu; `useBoardDrag` cảnh báo việc con khi kéo vào "Chờ nghiệm thu"; `useBoard(id, enabled)`; `Button` thêm biến thể `ok`, `bad`; thông báo tiếng Việt trong `shared/lib/messages.ts` |
| Dependency mới | Không có |
| Khác | Gate `docs/gates/feature-review.md`, entry `2026-11-28-01-feature-review.md`, 8 dòng mục C trong `docs/decisions.md`, 2 dòng `design-system.md`, ma trận truy vết, hướng dẫn kiểm thử tay |

## (b) Test

| Thời điểm | Tổng | Pass | Fail | Skip | Backend API | Backend Integration | Backend Unit | FE Unit/UI | Độ phủ domain + application |
|---|---|---|---|---|---|---|---|---|---|
| Sau gộp (`.ai-log/integration/12-review/after-merge`) | 1650 | 1650 | 0 | 0 | 468 | 7 | 829 | 346 | 89,9% |
| Sau dọn (`.ai-log/integration/12-review/after-cleanup`) | 1650 | 1650 | 0 | 0 | 468 | 7 | 829 | 346 | 89,9% |

So với bước 11 (1516): thêm 134 test (API +26, Unit +76, FE +32). Không có test lỗi → không commit `fix(integration)`, không tạo issue mới. `go-integration.json` xác nhận các test Postgres thật của CF-09 pass: `TestReviewRepo_RejectThenApprove_CF09`, `TestReviewRepo_CheckConstraints_DB_CF09`, `TestReviewRepo_PendingSubtasksDoNotBlock_DB_CF09`, `TestReviewRepo_RoleDecisionTable_DB_CF09`, `TestReviewRepo_StaleVersion_DB_CF09` (cột Integration vẫn 7 — cùng hiện tượng như bước 10, 11).

## (c) Cấu hình

| Vấn đề | Mức | Xử lý | Commit |
|---|---|---|---|
| Bước này không mang thêm biến môi trường | — | `git diff cd0430d..HEAD` không chạm `config.go`, `.env.example`; `.env.example` vẫn khớp (đã sửa ở bước 10) | — |
| `docker-compose.yml`, `.github/workflows`, `Makefile`, `.gitignore`, `go.mod`, `package.json`, `scripts/` | — | Không đổi ở bước này | — |
| `go mod tidy`, `npm install --package-lock-only`, `make sqlc` | — | `git status` sạch, không khác biệt (code sinh `sqlcgen/task_review.sql.go` khớp query) | — |
| Goose: 10 migration, timestamp tăng dần, không trùng; `goose -dir backend/db/migrations validate` | — | rc=0 | — |
| `.claude/settings.json`, `.mcp.json` | — | JSON hợp lệ | — |
| `gitleaks detect` | — | no leaks found | — |
| `golangci-lint run ./...` | — | 0 issues | — |

Không có commit `fix(config)` ở bước này.

## (d) Code rác

| Mục | Bằng chứng | Xử lý | Commit |
|---|---|---|---|
| `deadcode.txt` | Rỗng | Không có gì | — |
| knip — export/type không dùng | Giống hệt bước 11 (19 export + 18 type), chỉ lệch số dòng `afterTaskWrite` (40 → 41) | Giữ (lý do như các bước 03–11: dùng nội bộ hoặc dùng ở bước sau) | — |
| knip — export mới `reviewColumnId`, `hasPendingSubtasks` trong `tasks/index.ts` | knip không báo → có nơi dùng (`useBoardDrag`) | Không có gì | — |
| knip — dependency không dùng | Không báo | Không có gì | — |
| TODO/FIXME, `console.log`, `fmt.Print*`, `debugger` trong diff bước này | `git diff cd0430d..HEAD -- backend frontend scripts` + grep: không trúng | Không có gì | — |
| Code bị comment-out | Rà diff: không có | Không có gì | — |
| Đường dẫn nhắc trong gate, entry `2026-11-28-01`, `manual-test-guide.md` | Đều tồn tại; `subtask_repo.go` chỉ xuất hiện trong bảng lỗi AI của entry (ghi lại việc AI đoán sai tên file) — đúng ý định | Giữ | — |
| Test, migration, nhật ký AI, báo cáo gate, tài liệu kiểm thử | Thuộc loại cấm xóa | Giữ | — |

Không có commit `chore(cleanup)` → không có gì phải revert.

## (e) Việc người dùng tự kiểm

```bash
git diff integ/11-logtime..HEAD --stat
git diff integ/11-logtime..HEAD -- backend/db/migrations backend/db/queries
git diff integ/11-logtime..HEAD -- backend/internal/domain/review.go backend/internal/application/kanban/review.go
git diff integ/11-logtime..HEAD -- backend/internal/infrastructure/postgres/review_repo.go backend/internal/infrastructure/postgres/project_repo.go
git diff integ/11-logtime..HEAD -- backend/internal/transport/httpapi backend/cmd/api/main.go
git diff integ/11-logtime..HEAD -- frontend/src/features/tasks frontend/src/features/kanban frontend/src/shared
git diff integ/11-logtime..HEAD -- docs/decisions.md docs/design/design-system.md
make migrate-up && make seed
make dev-local
cd backend && go test -tags integration ./internal/infrastructure/postgres/ -run Review -v   # cần TEST_DATABASE_URL
```
Màn hình (1366×768): Kanban của một dự án → kéo thẻ vào "Chờ nghiệm thu" → mở chi tiết công việc → khối Nghiệm thu, hộp "Từ chối".
- **Member là người nhận việc**: kéo thẻ có việc con chưa xong vào "Chờ nghiệm thu" → toast cảnh báo nhưng vẫn chuyển được; không thấy nút Duyệt/Từ chối; sau khi bị từ chối nhận thông báo và thấy lý do trong lịch sử.
- **Manager phụ trách dự án**: Duyệt → thẻ sang cột đầu nhóm Done; Từ chối với lý do rỗng/chỉ khoảng trắng/> 500 ký tự → bị chặn; lý do hợp lệ → thẻ về cột đầu nhóm Đang làm. Thử xóa cột đã có lịch sử nghiệm thu → báo lỗi 409 `COLUMN_HAS_REVIEWS`. Mở hai tab, cùng duyệt → tab sau báo xung đột phiên bản.
- **Manager khác dự án / CEO**: không có nút; gọi API trực tiếp → 403. CEO vẫn xem được lịch sử nghiệm thu.
- **Admin**: API trả 404 như Kanban.

## (f) Không chắc chắn — để người dùng quyết

1. **Cột "Chờ nghiệm thu" xác định theo vị trí** (cột cuối nhóm `in_progress`), không có cờ riêng. Nếu Manager thêm cột sau "Chờ nghiệm thu" trong nhóm `in_progress` thì cột nghiệm thu bị đổi theo (mục C 2026-11-28). Nên biết khi vấn đáp.
2. **Hai lệch so với artboard 13** (bỏ checkbox trong hộp Từ chối; dùng toast thay hộp thoại "Để sau / Vẫn chuyển") — đã ghi mục C; người dùng xác nhận hoặc làm lại theo artboard.
3. **FK `ON DELETE RESTRICT`** làm Manager không xóa được cột đã có lịch sử nghiệm thu. Giữ bằng chứng tính tỷ lệ làm lại, nhưng có thể gây khó chịu khi chỉnh bảng; người dùng quyết có giữ không.
4. **Cột Integration của `summary.md` vẫn 7** dù có thêm test Postgres thật CF-09 (đã xác minh pass trong `go-integration.json`). Không sửa script tích hợp.
5. **Biến thể `Button` `ok`/`bad` dùng `text-white` và `hover:opacity-90`** thay vì token màu riêng — `ui-reviewer` nên soát lại theo `docs/design/design-system.md` (nhánh đã thêm 2 dòng vào design-system).
6. Các giả định mục C còn lại của nhánh (Nghiệm thu không lưu lý do; việc con chưa xong chỉ cảnh báo; tỷ lệ làm lại để CF-10/11 tính) — người dùng xác nhận khi chỉnh sửa (commit `Human-Edit: yes`).
