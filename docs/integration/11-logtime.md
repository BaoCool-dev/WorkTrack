# Tích hợp bước 11/14 — `feature/logtime` → `release/v1`

- Ngày: 2026-11-29 · Chế độ tự chạy (CLAUDE.md §7c) · Thực hiện: Claude Code (claude-opus-5-5)
- Merge commit: `8a0df3d` (cha: `5a189e0` = HEAD sau bước 10, tag `integ/10-subtasks`). Gộp không xung đột.

## (a) Nhánh gộp

| Mục | Giá trị |
|---|---|
| Số commit mang vào | 16 (`360ffcf` … `97f6475`), cộng merge commit `8a0df3d` |
| Thay đổi | 48 file, +3919 / −36 dòng |
| Chức năng mang vào | **CF-08 Log time**: ghi/xem/xóa log giờ trên công việc cha và con (không âm, 1–1440 phút, không ngày tương lai, chặn việc Done quá 24 giờ — R07), giờ thực tế trong `task_view` (giờ con cộng lên cha), thanh so giờ thực tế/ước lượng và số việc con trên thẻ Kanban, hộp "Log giờ" và lịch sử log trong chi tiết công việc |
| Backend | `domain/timelog.go`, `application/timelog/`, `postgres/timelog_repo.go`, `httpapi/timelog_handler.go`; route mới trong `router.go`; wiring `TimeLogs` trong `cmd/api/main.go`; mã lỗi `TIME_LOG_CLOSED` (409), lỗi validate trả 422 |
| Migration | `20261127114535_add_time_log.sql` (bảng `time_log`, cập nhật `task_view`) |
| Frontend | `tasks/components/{LogTimeDialog,TimeLogSection}.tsx`, `tasks/model/timeLogForm.ts`, API/hook trong `tasks/api`; `HoursLevelMark.tsx`, `hoursTone.ts` chuyển từ `kanban` sang `shared/ui` |
| Dependency mới | Không có |
| Khác | Gate `docs/gates/feature-logtime.md`, entry `2026-11-27-04-feature-logtime.md`, 8 dòng mục C trong `docs/decisions.md`, ma trận truy vết, hướng dẫn kiểm thử tay; sửa nhỏ `scripts/auto-run.sh` (lấy kết quả cuối khác rỗng) |

## (b) Test

| Thời điểm | Tổng | Pass | Fail | Skip | Backend API | Backend Integration | Backend Unit | FE Unit/UI | Độ phủ domain + application |
|---|---|---|---|---|---|---|---|---|---|
| Sau gộp (`.ai-log/integration/11-logtime/after-merge`) | 1516 | 1516 | 0 | 0 | 442 | 7 | 753 | 314 | 89,7% |
| Sau dọn (`.ai-log/integration/11-logtime/after-cleanup`) | 1516 | 1516 | 0 | 0 | 442 | 7 | 753 | 314 | 89,7% |

So với bước 10 (1272): thêm 244 test (API +37, Unit +140, FE +67). Không có test lỗi → không commit `fix(integration)`, không tạo issue mới. `go-integration.json` xác nhận 5 test Postgres thật mới của CF-08 pass: `TestTimeLog_ServiceFlow_CF08`, `TestTimeLog_PermissionMatrix_DB_CF08`, `TestTimeLog_BoundaryValuesStored_DB_CF08`, `TestTimeLog_DoneWithin24h_DB_CF08`, `TestTimeLog_ListPagination_DB_CF08` (cột Integration vẫn 7 — cùng hiện tượng như bước 10).

## (c) Cấu hình

| Vấn đề | Mức | Xử lý | Commit |
|---|---|---|---|
| Bước này không mang thêm biến môi trường | — | Rà `Getenv` trong `backend/cmd/api/config.go`, `import.meta.env` trong `frontend/src`; `.env.example` khớp (đã sửa ở bước 10) | — |
| `docker-compose.yml`, `.github/workflows`, `Makefile`, `.gitignore`, `go.mod`, `package.json` | — | Không đổi ở bước này | — |
| `scripts/auto-run.sh` đổi cách lấy dòng `result` | — | `bash -n scripts/auto-run.sh` OK; đọc lại đoạn Python nhúng: đúng ý định, không ảnh hưởng build/test | — |
| `go mod tidy`, `npm install --package-lock-only`, `make sqlc` | — | `git status` sạch, không khác biệt | — |
| Goose: 8 migration, timestamp tăng dần, không trùng; `goose -dir backend/db/migrations validate` | — | rc=0 | — |
| `.claude/settings.json`, `.mcp.json` | — | JSON hợp lệ | — |
| `gitleaks detect` | — | no leaks found | — |
| `golangci-lint run ./...` | — | 0 issues | — |

Không có commit `fix(config)` ở bước này.

## (d) Code rác

| Mục | Bằng chứng | Xử lý | Commit |
|---|---|---|---|
| `deadcode.txt` | Rỗng | Không có gì | — |
| knip — export/type không dùng | Danh sách giống hệt bước 10 (19 export + 18 type), bước này không thêm mục mới | Giữ (lý do như các bước 03–10) | — |
| knip — dependency không dùng | Không báo | Không có gì | — |
| TODO/FIXME, `console.log`, `fmt.Print*`, `debugger` trong diff bước này | `git diff 5a189e0..HEAD -- backend frontend scripts` + grep: không trúng | Không có gì | — |
| Code bị comment-out | Rà diff: không có | Không có gì | — |
| Commit `e35978b wip(logtime)` | Phần dở đã được hoàn thiện ở `0fbd014`; không còn file/đoạn tạm | Không có gì (không sửa lịch sử) | — |
| Đường dẫn cũ sau khi chuyển `HoursLevelMark`/`hoursTone` sang `shared/ui` | `git grep 'kanban/components/HoursLevelMark\|kanban/model/hoursTone'`: không trúng | Không có gì | — |
| Đường dẫn nhắc trong `docs/gates/feature-logtime.md`, entry `2026-11-27-04`, `docs/testing/manual-test-guide.md` | Đều tồn tại | Không có gì | — |
| Test, migration, nhật ký AI, báo cáo gate, tài liệu kiểm thử | Thuộc loại cấm xóa | Giữ | — |

Không có commit `chore(cleanup)` → không có gì phải revert.

## (e) Việc người dùng tự kiểm

```bash
git diff integ/10-subtasks..HEAD --stat
git diff integ/10-subtasks..HEAD -- backend/db/migrations backend/db/queries
git diff integ/10-subtasks..HEAD -- backend/internal/domain/timelog.go backend/internal/application/timelog
git diff integ/10-subtasks..HEAD -- backend/internal/transport/httpapi/timelog_handler.go backend/internal/transport/httpapi/router.go backend/cmd/api/main.go
git diff integ/10-subtasks..HEAD -- frontend/src/features/tasks frontend/src/features/kanban frontend/src/shared/ui
git diff integ/10-subtasks..HEAD -- docs/decisions.md scripts/auto-run.sh
make migrate-up && make seed
make dev-local
cd backend && go test -tags integration ./internal/infrastructure/postgres/ -run TimeLog -v   # cần TEST_DATABASE_URL
```
Màn hình (1366×768): Kanban của một dự án (thanh giờ thực tế/ước lượng, số việc con trên thẻ) → mở chi tiết công việc → mục Log time, hộp "Log giờ".
- **Member là người nhận việc**: log "1,5" giờ (dấu phẩy) → hiện 1 giờ 30 phút; thử 0, số âm, > 24 giờ, ngày mai → bị chặn với thông báo tiếng Việt; log vào việc con → giờ cộng lên việc cha trên thẻ; xóa log của chính mình.
- **Member khác**: không log được vào việc không nhận.
- **Manager**: log bù cho việc trong dự án; không xóa được log của người khác. Chuyển việc sang Done, chỉnh mốc > 24 giờ (hoặc chờ) → hộp Log giờ thành khối khóa, API trả 409 `TIME_LOG_CLOSED`.
- **CEO / Admin**: xem lịch sử log, không có nút Log giờ.

## (f) Không chắc chắn — để người dùng quyết

1. **Mốc "Done lúc"** lấy từ lần chuyển vào nhóm done gần nhất; nếu Manager đổi `status_group` của cột sau khi đã có việc thì mốc có thể lệch (mục C ngày 2026-11-28). Chấp nhận được với đồ án, nhưng nên biết khi vấn đáp.
2. **`main.go` truyền `time.Now` trực tiếp cho `timelog.NewService`** thay vì biến `now` dùng chung như các service khác. Hành vi như nhau; bản cuối `feature/ai` cũng giữ nguyên nên AI không sửa. Muốn đồng nhất thì đổi thành `now`.
3. **Cột Integration của `summary.md` vẫn 7** dù có thêm 5 test Postgres thật (đã xác minh pass trong `go-integration.json`). Cách script đếm chưa rõ; không sửa script tích hợp.
4. **Độ phủ domain + application 89,8% → 89,7%**: vẫn trên ngưỡng gate.
5. Các giả định mục C của nhánh (ô số giờ nhận dấu phẩy, ngày theo UTC+7, luật 24 giờ áp cả việc con, Manager không xóa log người khác, chưa có sửa log, khối "Giờ của tôi tuần này" dời sang CF-10) — người dùng xác nhận khi chỉnh sửa (commit `Human-Edit: yes`).
