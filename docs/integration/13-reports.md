# Tích hợp bước 13/14 — `feature/reports` → `release/v1`

- Ngày: 2026-11-29 · Chế độ tự chạy (CLAUDE.md §7c) · Thực hiện: Claude Code (claude-opus-5-5)
- Merge commit: `81e1671` (cha: `25506a9` = HEAD sau bước 12, tag `integ/12-review`). Gộp không xung đột.

## (a) Nhánh gộp

| Mục | Giá trị |
|---|---|
| Số commit mang vào | 6 (`3ee218e` … `7713264`), cộng merge commit `81e1671` |
| Thay đổi | 44 file, +3377 / −4 dòng |
| Chức năng mang vào | **CF-10 Báo cáo hiệu suất dự án** (thẻ chỉ số, bảng theo người, bảng từng việc gốc, biểu đồ giờ theo người; tỷ lệ tuân thủ hạn, độ lệch giờ, tỷ lệ làm lại) và **CF-11 Dashboard công ty** cho CEO, chỉ xem; widget "Giờ của tôi tuần này" (mục tiêu 40 giờ) ở sidebar cho Manager/Member |
| Backend | `domain/report.go` (công thức), `application/report` (quyền: Manager dự án + CEO; Member 403; Admin/ngoài dự án 404; Dashboard chỉ CEO), `postgres/report_repo.go`, query `db/queries/report.sql` + code sinh `sqlcgen/report.sql.go`, `httpapi/report_handler.go`; 3 route **chỉ GET**: `GET /projects/{id}/reports`, `GET /reports/company`, `GET /me/week-hours`; wiring `Reports` trong `cmd/api/main.go` |
| Migration | Không có migration mới (dùng lại `task_view`, `time_log`, `task_review`) |
| Frontend | `features/reports/**` (`ProjectReport`, `CompanyDashboard`, `HoursByAssignee`, `ReportTables`, `SummaryCards`, `StatCard`, `WeekHours`), trang `ReportsPage`, `CompanyPage`, route + mục sidebar; `projects/index.ts` xuất thêm `useProjects`, `projectStatusTone`, `PROJECT_STATUSES`, `ProjectStatus`, `ProjectListParams`; thông báo tiếng Việt trong `shared/lib/messages.ts`; handler MSW trong `test/server.ts` |
| Dependency mới | Không có (biểu đồ tự dựng bằng div/SVG) |
| Khác | Gate `docs/gates/feature-reports.md` (ĐẠT), entry `2026-11-28-02-feature-reports.md`, 12 dòng mục C trong `docs/decisions.md`, `docs/testing/kpi3-report-fixture.md` (32 việc gốc tính tay), ma trận truy vết, hướng dẫn kiểm thử tay §4.8 |

## (b) Test

| Thời điểm | Tổng | Pass | Fail | Skip | Backend API | Backend Integration | Backend Unit | FE Unit/UI | Độ phủ domain + application |
|---|---|---|---|---|---|---|---|---|---|
| Sau gộp (`.ai-log/integration/13-reports/after-merge`) | 1709 | 1709 | 0 | 0 | 479 | 7 | 860 | 363 | 90,4% |
| Sau dọn (`.ai-log/integration/13-reports/after-cleanup`) | 1709 | 1709 | 0 | 0 | 479 | 7 | 860 | 363 | 90,4% |

So với bước 12 (1650): thêm 59 test (API +11, Unit +31, FE +17). Không có test lỗi → không commit `fix(integration)`, không tạo issue mới. `go-integration.json` xác nhận test Postgres thật `TestReport_RepoAndService_CF10_CF11` pass (cột Integration vẫn 7 — cùng hiện tượng như các bước 10–12).

## (c) Cấu hình

| Vấn đề | Mức | Xử lý | Commit |
|---|---|---|---|
| Biến môi trường code đọc so với `.env.example` | — | Bước này không thêm biến (không chạm `config.go`). So toàn bộ: chỉ có ở code `TEST_DATABASE_URL` (biến của test integration, không thuộc app — giữ như các bước trước); chỉ có ở `.env.example` `GEMINI_API_KEY`, `GEMINI_MODEL`, `AI_TIMEOUT` (dùng ở bước 14 `feature/ai`) và `VITE_API_BASE_URL` (frontend đọc `import.meta.env`) → không thừa | — |
| `docker-compose.yml`, `.github/workflows`, `Makefile`, `.gitignore`, `go.mod`, `package.json`, `scripts/` | — | Không đổi ở bước này | — |
| `go mod tidy`, `npm install --package-lock-only`, `make sqlc` | — | `git status` sạch, không khác biệt (code sinh `sqlcgen/report.sql.go`, `querier.go` khớp `report.sql`) | — |
| Goose: 10 migration, timestamp tăng dần, không trùng; `goose -dir backend/db/migrations validate` | — | rc=0 | — |
| `.claude/settings.json`, `.mcp.json` | — | JSON hợp lệ | — |
| `gitleaks detect` | — | no leaks found | — |
| `golangci-lint run ./...` | — | 0 issues | — |

Không có commit `fix(config)` ở bước này.

## (d) Code rác

| Mục | Bằng chứng | Xử lý | Commit |
|---|---|---|---|
| `deadcode.txt` | Rỗng | Không có gì | — |
| knip — 19 export + 18 type giống bước 12 | Chỉ lệch số dòng (`projects/index.ts` được viết lại nhiều dòng) | Giữ (lý do như các bước 03–12: dùng nội bộ hoặc dùng ở bước sau) | — |
| knip — mới: `reportKeys` (`reports/api/queries.ts`, `reports/index.ts`) | Dùng nội bộ trong `queries.ts`; `git grep` trên `feature/ai` vẫn còn cả export ở `index.ts` | Giữ — dùng ở bước sau (khóa cache để vô hiệu hóa khi log time) | — |
| knip — mới: `makeTaskRow` (`reports/test-data.ts`) | Dùng nội bộ trong file dữ liệu test; còn ở `feature/ai` | Giữ — dữ liệu test, dùng ở bước sau | — |
| knip — mới: type `HoursLevel`, `DeadlineState` (`reports/model/types.ts`) | Dùng trong cùng file; còn ở `feature/ai` (`HoursLevel` chuyển sang `shared/lib/hoursLevel.ts`) | Giữ — dùng ở bước sau | — |
| knip — mới: type `ProjectListParams` (`projects/index.ts`) | Dùng trong `projectsApi.ts`; export ở `index.ts` vẫn còn trên `feature/ai` | Giữ — dùng ở bước sau | — |
| knip — dependency không dùng | Không báo | Không có gì | — |
| TODO/FIXME, `console.log`, `fmt.Print*`, `debugger` trong diff bước này | `git diff 25506a9..HEAD -- backend frontend scripts` + grep: không trúng | Không có gì | — |
| Code bị comment-out | Rà diff: không có | Không có gì | — |
| Đường dẫn nhắc trong gate, entry `2026-11-28-02`, `kpi3-report-fixture.md` | Đều tồn tại | Giữ | — |
| `docs/design/artboards/` CLAUDE.md nhắc tới | Không có ở repo và cả `feature/ai` (đã nêu từ bước 01; mục C của nhánh ghi rõ) | Giữ vì lý do khác — tài liệu thiết kế người dùng cần bổ sung | — |
| Test, migration, nhật ký AI, báo cáo gate, tài liệu kiểm thử | Thuộc loại cấm xóa | Giữ | — |

Không có commit `chore(cleanup)` → không có gì phải revert.

## (e) Việc người dùng tự kiểm

```bash
git diff integ/12-review..HEAD --stat
git diff integ/12-review..HEAD -- backend/db/queries/report.sql
git diff integ/12-review..HEAD -- backend/internal/domain/report.go backend/internal/application/report
git diff integ/12-review..HEAD -- backend/internal/infrastructure/postgres/report_repo.go backend/internal/transport/httpapi backend/cmd/api/main.go
git diff integ/12-review..HEAD -- frontend/src/features/reports frontend/src/features/projects/index.ts frontend/src/app frontend/src/pages
git diff integ/12-review..HEAD -- docs/decisions.md docs/testing/kpi3-report-fixture.md
make migrate-up && make seed
make dev-local
cd backend && go test ./internal/domain -run KPI3 -v
cd backend && go test -tags integration ./internal/infrastructure/postgres/ -run Report -v   # cần TEST_DATABASE_URL
```
Màn hình (1366×768): sidebar → Báo cáo của một dự án; Dashboard công ty; widget "Giờ của tôi tuần này" ở sidebar.
- **Manager phụ trách dự án**: mở báo cáo dự án → đối chiếu tỷ lệ tuân thủ, lệch giờ, tỷ lệ làm lại với bảng tính tay trong `kpi3-report-fixture.md` (sau khi nạp dữ liệu tương ứng); dự án chưa có việc Done → các tỷ lệ hiện "—". Log time vào việc con → giờ cộng lên dòng việc cha. Widget giờ tuần hiện.
- **Manager khác dự án / Admin**: mở URL báo cáo dự án → 404. Admin không thấy widget giờ tuần.
- **Member của dự án**: không có mục báo cáo; gọi `GET /projects/{id}/reports` → 403; widget giờ tuần hiện đúng số phút đã log tuần này (thứ Hai–Chủ nhật giờ VN).
- **CEO**: xem được báo cáo mọi dự án và Dashboard công ty; không có nút ghi nào; tổng công ty = tính lại từ toàn bộ việc gốc (không phải trung bình các dự án).

## (f) Không chắc chắn — để người dùng quyết

1. **Việc Done không có Story Point** có dự kiến 0 → mọi giờ thực tế bị tính "vượt" và đẩy lệch tổng lên (mục C 2026-11-29). Đúng công thức nhưng có thể làm báo cáo trông xấu khi demo — nên đặt SP cho mọi việc cha trong dữ liệu mẫu.
2. **Done không có thời điểm → coi là đúng hạn**; ngày Done lấy từ lần chuyển sang nhóm Done gần nhất (việc bị mở lại rồi Done lại sẽ tính theo lần sau). Người dùng xác nhận khi vấn đáp.
3. **Mục tiêu 40 giờ/tuần cố định**, không cấu hình được — giả định do đề bài thiếu.
4. **Số test FE**: gate ghi 364/364, `summary.md` tích hợp ghi 363. Không có test lỗi/skip; có thể khác do cách đếm của script tích hợp — AI không xác minh nguyên nhân, không ảnh hưởng kết luận.
5. **Cột Integration của `summary.md` vẫn 7** dù có thêm `TestReport_RepoAndService_CF10_CF11` (đã xác minh pass trong `go-integration.json`). Không sửa script tích hợp.
6. Gate còn tồn đọng do người dùng làm: điền "Phần tôi đã sửa" trong entry `2026-11-28-02-feature-reports.md`; chạy luồng curl §4.8 trong `manual-test-guide.md` (cần mật khẩu tài khoản mẫu trong `.env`); issue #21 (giao diện + test bổ sung, không chặn).
