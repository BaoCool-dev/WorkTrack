---
title: feature reports
date: 2026-11-28
tool: Claude Code
model: claude-opus-5-5
surface: terminal
type: code
scope: CF-10, CF-11
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Làm CF-10, CF-11: báo cáo tỷ lệ tuân thủ thời hạn và độ lệch giờ (chỉ công việc gốc, giờ con cộng lên cha), Dashboard dự án cho Manager, Dashboard toàn công ty cho CEO chỉ xem; test so khớp 100% với bảng tính tay trên bộ dữ liệu mẫu ≥ 30 công việc (KPI 3).

## Prompt đã dùng
> Chế độ tự chạy (CLAUDE.md §7c) — không hỏi người dùng, người dùng không có mặt. Nhánh hiện tại: feature/reports (mọc từ feature/review). PR sẽ tạo với --base feature/review --draft. [...] Phạm vi nhánh này: CF-10, CF-11. Báo cáo tỷ lệ tuân thủ thời hạn và độ lệch giờ (chỉ công việc gốc; giờ con cộng lên cha) theo công thức worktrack-domain; Dashboard dự án cho Manager (artboard 07/08); Dashboard toàn công ty cho CEO CHỈ XEM (artboard 09, không endpoint ghi); test so khớp 100% với bảng tính tay trên bộ dữ liệu mẫu ≥ 30 công việc (KPI 3). [...] [rút gọn]

## Nội dung AI tạo ra
- Domain `internal/domain/report.go` + `report_test.go` (test viết trước):
  - `ReportTask.Deadline()` (đúng hạn / trễ / không hạn / chưa xong, so theo ngày lịch giờ VN), `Overdue(now)`.
  - `HoursLevelOf` (ok / warn ≤ 20% / bad, tính bằng phút nguyên, khớp `hoursLevel.ts` ở FE).
  - `SummarizeTasks`, `BuildProjectReport` (tổng + theo người + từng dòng), `BuildCompanyReport` (tổng tính lại từ toàn bộ việc, không lấy trung bình các dự án), `WeekRange` (thứ Hai–Chủ nhật giờ VN).
  - Bộ dữ liệu mẫu KPI 3: 32 công việc gốc, 3 người + chưa giao; kỳ vọng tính tay cho tổng, từng người, từng dòng.
- Truy vấn `db/queries/report.sql` (sqlc): công việc gốc của dự án / toàn công ty kèm tổng giờ cha + con, ngày Done, cờ bị trả lại; danh sách dự án kèm tên Manager; tổng phút của một người trong khoảng ngày.
- Application `internal/application/report`: port `Store`/`Projects`, `Service` với luật quyền (Admin/ngoài dự án → 404, Member → 403, Dashboard công ty chỉ CEO), `MyWeek` (mục tiêu 40 giờ/tuần); test bảng cho từng vai trò.
- Repository `postgres/report_repo.go` + integration test (việc cha + con, log 90 + 30 phút, Duyệt → Done; chỉ việc gốc, giờ 120, giờ tuần, quyền).
- HTTP `report_handler.go`: `GET /projects/{id}/reports`, `GET /reports/company`, `GET /me/week-hours` — chỉ GET; test API 200/400/401/403/404 và test POST/PUT/PATCH/DELETE bị từ chối (CEO chỉ xem).
- Frontend `features/reports`: `api/` (reportsApi + hook TanStack Query), `model/` (type DTO, định dạng tỷ lệ "—" khi mẫu số 0), component `SummaryCards`, `StatCard`, `ReportTables`, `HoursByAssignee`, `ProjectReport` (Manager/CEO), `CompanyDashboard` (CEO, khối "chỉ để theo dõi", không nút ghi), `WeekHoursWidget` ở sidebar (chỉ Manager/Member); trang `ReportsPage`, `CompanyPage`, route + menu; test RTL + MSW cho tải/rỗng/lỗi/thành công và ẩn theo vai trò.
- Sửa sau review: mẫu số tuân thủ = tổng việc Done; giờ tổng chỉ cộng việc Done; test biên (chỉ việc không hạn → 0%, Done thiếu `DoneAt` → đúng hạn, giờ việc đang mở không vào tổng); `SummaryCards.test.tsx`.
- Tài liệu: `docs/testing/kpi3-report-fixture.md` (bảng tính tay KPI 3), dòng mục C trong `docs/decisions.md`, §4.8 trong `manual-test-guide.md`, mục CF-10/CF-11 trong `traceability-matrix.md`.

## Phần tôi đã sửa / hoàn thiện
**Các lần tự sửa (tự ghi từ commit Human-Edit):**
<!-- human-edits:start -->
- 13/12/2026 `b3f0f70` — **docs(ai-log): duyệt phần tự sửa 2026-11-28-02-feature-reports**
  File: (không đổi mã)
<!-- human-edits:end -->

(Câu chữ do Claude tổng hợp từ lịch sử git ngày 2026-12-13; tôi đã đọc và duyệt.)
Tôi đã đọc và dùng nguyên bản AI tạo, không chỉnh sửa riêng.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Bảng tính tay ghi việc 22 (ước 480, thực 600 phút, vượt 25%) ở mức `warn` | Tính nhẩm sai ngưỡng 20% | Test KPI 3 đỏ ở dòng việc 22 | Sửa kỳ vọng sang `bad`; code đúng |
| Fixture sinh ID bằng `byte(r.n)` | Viết nhanh, không để ý gosec G115 | `golangci-lint` báo G115 | Dùng `strconv.Itoa(r.n)` |
| Dùng hằng `domain.StatusGroupTodo` không tồn tại | Đoán tên hằng thay vì tra code | `go build` báo undefined | Đổi sang `domain.GroupTodo` đã có |
| Khai báo lại `uuidString` trong `report_handler.go` | Không kiểm tra helper sẵn có trong gói | `go build` báo redeclared | Xóa bản trùng, dùng hàm ở `collab_handler.go` |
| Ghép số vào template string không qua `String()` (10 chỗ) | Quen viết JS lỏng, quên rule `restrict-template-expressions` | `eslint` báo 10 lỗi | Bọc `String()` |
| 9 file FE sai định dạng | Không chạy Prettier sau khi viết | `prettier --check` đỏ | `prettier --write` |
| Import `PROJECT_STATUSES` từ `features/projects` nhưng `index.ts` chưa export | Giả định barrel đã export | `tsc` báo lỗi | Thêm export vào `features/projects/index.ts` |
| Dữ liệu test FE lệch type DTO | Viết fixture trước khi chốt type | `tsc` báo lỗi | Sửa fixture theo type |
| `report_test.go` dẫn tới tài liệu bảng tính tay chưa tồn tại | Viết comment tham chiếu trước khi tạo file | Rà lại tham chiếu | Tạo `docs/testing/kpi3-report-fixture.md` |
| Bản nháp SQL kiểm tay §4.8 JOIN `time_log` theo cha + con, có thể đếm trùng giờ của cha | Không đọc kỹ view có sẵn | Đối chiếu migration `task_view` | Dùng `task_view.actual_minutes` |
| Mẫu số tỷ lệ tuân thủ = đúng hạn + trễ, trái công thức skill `worktrack-domain` (÷ tổng việc Done) | Không đối chiếu skill, tự đặt giả định mục C | Agent `go-reviewer` báo chặn | Đổi mẫu số sang tổng Done, tính lại bảng KPI 3 (tổng 60,0%, An/Chi 50,0%), sửa ghi chú UI hiện cả số việc không hạn |
| Test FE ban đầu kỳ vọng `60,0%` | Đoán định dạng thay vì đọc `formatNumber` | Vitest đỏ | Sửa kỳ vọng thành `60%` |

## Kiểm chứng
- Domain: `go test ./internal/domain/...` ok; `golangci-lint run ./internal/domain/...` 0 issues.
- Backend: `go test ./...` ok; `golangci-lint run ./...` 0 issues (kể cả `--build-tags=integration` cho gói postgres).
- Integration: `TEST_DATABASE_URL=… go test -tags=integration ./internal/infrastructure/postgres/ -run TestReport_` ok trên Postgres cục bộ.
- Toàn bộ (ngày 2026-11-28): `make lint` xanh (golangci-lint 0 issues, eslint, `tsc -b --noEmit`, prettier); `make test` xanh (mọi gói Go ok; Vitest 33 file, 362 test pass).
