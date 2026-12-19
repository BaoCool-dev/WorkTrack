---
title: Làm các quyết định validation anh chốt 16/12
date: 2026-12-16
tool: Claude Code
model: claude-opus-5-5
surface: terminal (tự chạy role-run.sh)
type: code
scope: CF-03, CF-06, CF-08, CF-09, CF-10, CF-12
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
<!-- 1–2 câu: định làm gì, gắn mã yêu cầu nào -->
Vòng D1 (backend, chế độ tự chạy 16–17/12): cài các quyết định validation đợt 2 cho nhóm "dự án đã đóng và khóa sau Done" — H1, H5, H6, K1 (BE), GV7(d), GV8(d) [CF-03][CF-06][CF-08][CF-09].

## Prompt đã dùng
<!-- Dán NGUYÊN VĂN prompt chính (lấy từ: python3 scripts/ai-log/ai_log.py prompts --since-last-ai-commit).
     Mỗi prompt một dòng bắt đầu bằng ">". Dài quá thì rút gọn và ghi [rút gọn]. Không dán secret. -->
> Chế độ tự chạy (CLAUDE.md §7c): anh không có mặt, KHÔNG hỏi, không chờ xác nhận. Script lo commit/nhánh: KHÔNG commit, KHÔNG push, KHÔNG đổi nhánh, KHÔNG merge. [rút gọn: cách làm bắt buộc — Edit/Write, Read ≤ 40 dòng, không sed/cat/find, không sửa sqlcgen bằng tay, không làm yếu test]
> Vòng D1 — BACKEND, nhóm "dự án đã đóng và khóa sau Done". Làm: H1, H5, H6, K1 (phần backend), khóa đổi người nhận khi Done (GV7 d), khóa đổi hạn khi Done (GV8 d). Mỗi luật: test domain/service + test API + test tích hợp nếu là ràng buộc CSDL hoặc khóa transaction. Câu lỗi tiếng Việt "vì sao + làm gì" trong httpapi/errors.go. [rút gọn]
> Vòng D2 — BACKEND, nhóm "báo cáo và AI". GV8 (b): migration `task.original_due_date`, `task.extension_count`, báo cáo thêm "Đúng hạn theo hạn gốc" và số lần gia hạn, giữ công thức cũ. GV5 (a): không sprint, SP tính vào kỳ việc Done, API báo cáo dự án/công ty nhận `from`/`to`. GV7 (b): "SP được ghi nhận" chia theo tỷ lệ phút log, làm tròn 1 chữ số. GV10 (b): hàm xếp hạng thuần ở domain, tối đa 15 người vào prompt, AI lỗi → top 3 với lý do "Xếp hạng tự động do Trợ lý AI không phản hồi". Test KPI 3 phải khớp bảng tính tay 100%. [rút gọn]
> Vòng D3 — FRONTEND cho các mục đã chốt: S1, H1, H2/H3, H4/H7, H5/H6, K1, GV7/GV8, GV5, GV10. Tái dùng `src/shared/ui`, câu chữ trong `messages.ts`, mỗi hành vi mới có test Vitest/RTL, cột Trạng thái trong audit nối thêm "✅ D3 (frontend)". Lựa chọn UX chưa có trong nguyên tắc thì ghi "Cần anh quyết". [rút gọn]
> Vòng D4 — FRONTEND: Dashboard dạng biểu đồ + bỏ dòng chú thích dưới tiêu đề [CF-10][CF-11]. Bỏ `TaskReportTable` khỏi Báo cáo dự án; thay bảng số bằng donut (đúng hạn/trễ/không hạn; công ty thêm donut dự án theo trạng thái) và cột nhóm giờ dự kiến/thực tế (theo người; theo dự án thay `ProjectsTable`), có chú giải, > 10 mục cuộn ngang hoặc gom "Khác", `aria-label` liệt kê số, tooltip khi hover/focus. Giữ `SummaryCards` và bộ lọc ngày, không đổi API/công thức. Bỏ `<p>` meta dưới `<h1>` ở ProjectList, MyTasksView (giữ chip WIP), ProjectReport, CompanyDashboard; xóa key không dùng. Không thư viện biểu đồ, màu lấy từ token, không commit/push. [rút gọn]

## Nội dung AI tạo ra
<!-- Liệt kê theo file/phần: AI viết gì. Có thể kèm git diff --stat của commit AI. -->
Vòng D1 (backend):
- **Lỗi nghiệp vụ** (`domain/errors.go`): `ErrProjectConfigClosed` (bọc `ErrProjectClosed`), `ErrAssigneeLocked`, `ErrDueDateLocked`, `ErrDailyLogLimit`; ánh xạ 409 `PROJECT_CLOSED` (câu riêng cho cấu hình), `TASK_ASSIGNEE_LOCKED`, `TASK_DUE_DATE_LOCKED`, `TIME_LOG_DAILY_LIMIT` trong `httpapi/errors.go`.
- **H1**: `domain.CheckDailyLogTotal` (tổng phút một người một ngày ≤ 1440). `timelog.Service.Create` khóa theo (người, ngày log) bằng `pg_advisory_xact_lock` (query `LockUserLogDay`, `SumUserLogMinutesOnDate` trong `db/queries/time_log.sql`, `make sqlc`), đọc tổng sau khóa trong cùng transaction. Thứ tự khóa: dự án → công việc → ngày của người, nên không deadlock.
- **H5**: `ProjectStatus.EnsureConfigOpen`, `CheckStatusUpdate`; project service chặn sửa thông tin, cột, thành viên, WIP, luật chuyển cột khi dự án completed/cancelled, chỉ cho đổi trạng thái để mở lại (giữ nguyên trường khác); label service chặn nhãn dự án.
- **H6**: timelog `lockTask` gọi `EnsureOpen` (chặn ghi/xóa log); nghiệm thu đã bị chặn qua `kanban.lockTask`, thêm test; bình luận vẫn cho.
- **GV7(d)/GV8(d)**: `domain.CheckAssigneeChange`, `domain.CheckDueDateLocked`, gọi trong `task.Service.Update` cạnh `CheckStoryPointChange`.
- **K1**: migration `20261216212923_add_project_status_to_task_view.sql` (CREATE OR REPLACE VIEW, thêm `project_status` cuối view), `domain.Task.ProjectStatus`, DTO `projectStatus` cho danh sách Công việc của tôi và chi tiết.
- **Test**: bảng biên H1, bảng quyết định GV7/GV8, test service H1/H5/H6/GV7/GV8, hàng test HTTP cho 4 mã lỗi mới, test tích hợp `validation_d1_integration_test.go` (2 log song song 400 phút sau khi đã có 840 → đúng 1 thành công; đóng dự án khóa log và cấu hình, mở lại giữ tên), kiểm `projectStatus` trong `task_integration_test.go`, `task_api_test.go`.

Vòng D2 (backend, báo cáo và AI):
- **GV8 (b)**: migration `20261216213358_task_original_due_date.sql` (thêm `original_due_date` backfill = `due_date`, `extension_count` mặc định 0). `CreateTask` ghi hạn gốc; `UpdateTask` chỉ ghi hạn gốc lần đầu (COALESCE) và tăng `extension_count` khi `domain.IsDeadlineExtension`. Báo cáo thêm `OriginalCompliance` ("Đúng hạn theo hạn gốc", cùng mẫu số) và `Extensions` theo người; công thức cũ giữ nguyên.
- **GV5 (a)**: `report.Period{From,To}`; `domain.FilterDoneBetween` lọc việc theo ngày Done (giờ VN). API báo cáo dự án/công ty nhận `from`/`to`, thiếu = như cũ, sai định dạng hoặc `from` > `to` → 400 `PERIOD_INVALID`.
- **GV7 (b)**: query `ListProjectLogShares` (phút log theo việc gốc × người, gồm việc con); `domain.CreditStoryPoints` chia SP việc gốc Done theo tỷ lệ phút, làm tròn 1 chữ số, không ai log → trọn cho người nhận; cột `creditedStoryPoints` trong báo cáo theo người.
- **GV10 (b)**: hàm thuần `domain.RankCandidates` (`domain/ai_rank.go`): điểm = 10 × số kỹ năng khớp (từ nguyên, không phân biệt hoa thường với tiêu đề + nhãn) − tải (3 × việc đang làm + việc todo + SP còn mở + phút tuần này/240). Query ứng viên thêm `todo_tasks`, `open_story_points`. `ai.Service.SuggestAssignees` gửi tối đa 15 người vào prompt; Gemini timeout/không phản hồi/sai định dạng → top 3 xếp hạng với lý do "Xếp hạng tự động do Trợ lý AI không phản hồi", vẫn ghi `ai_usage_log`. Prompt Gemini thêm số việc chưa bắt đầu và SP còn mở.
- **Test**: domain (GV5/GV7/GV8/GV10, KPI 3 giữ nguyên), service báo cáo theo kỳ và SP ghi nhận, service AI dự phòng + top 15, API `from`/`to` và trường mới, tích hợp (GV8 hạn gốc/số lần gia hạn, log shares, lọc kỳ, `todo_tasks`/`open_story_points`).

Vòng D3 (frontend):
- **S1**: câu hộp xác nhận đổi hệ số Story Point thống nhất với câu giới thiệu (chỉ áp dụng cho việc đặt SP sau khi đổi), `messages.ts`, test SettingsPanel.
- **H1**: hộp Log giờ hiện câu lỗi server vượt 24 giờ/ngày dưới ô giờ (`LogTimeDialog`, `TimeLogSection`, test TimeLog).
- **H2/H3**: `TaskFormDialog` cảnh báo `warn` khi hạn đã qua hoặc sau ngày kết thúc dự án (chỉ khi đặt/đổi hạn), không chặn lưu.
- **H4/H7**: `ProjectFormDialog` hỏi lại khi đóng dự án (nêu số việc chưa xong) và khi mở lại; dự án đã đóng thì ô thông tin readOnly.
- **H5/H6/K1**: `ProjectDetail`, `ProjectDetailPage`, `ProjectLabelsPanel`, `WipLimitControl`, `KanbanBoard` khóa/ẩn thao tác cấu hình kèm lý do khi dự án đóng; `TaskDetailDialog` đọc `projectStatus` của chính công việc (mở từ "Công việc của tôi" cũng khóa Log giờ, Nghiệm thu, Sửa).
- **GV7/GV8 (d)**: ô người nhận (disabled) và ô hạn (readOnly) khóa khi việc Done, kèm lý do; bảng theo người thêm cột "SP được ghi nhận", "Đúng hạn gốc", "Số lần gia hạn" (`ReportTables`, types, test-data).
- **GV5**: `PeriodFilter` + `model/period.ts` (`usePeriod`, `isPeriodInvalid`); Báo cáo dự án và Dashboard công ty gửi `from`/`to`, from > to báo lỗi dưới ô "Đến ngày" và không gọi API, server trả `PERIOD_INVALID` cũng hiện cùng câu.
- **GV10**: `messages.ai.suggest.fallbackReason` trùng câu của server; test giao diện hiện lý do dự phòng cho cả 3 người và vẫn giao được.
- **Audit**: nối "✅ D3 (frontend)" vào 13 dòng; thêm D3-1..D3-7 vào "Cần anh quyết".

Vòng D4 (17/12) — Dashboard dạng biểu đồ:
- **`src/shared/ui/charts/`** (mới, không thư viện): `DonutChart` (SVG, `strokeDasharray`, chú giải) và `GroupedBarChart` (cột nhóm bằng div, cuộn ngang khi nhiều mục). Mỗi biểu đồ là một phần tử `role="img"` focus được, `aria-label` liệt kê mọi số; mũi tên trái/phải và hover đổi mục đang xem, tooltip `aria-hidden` (`useChartCursor`). Màu qua `chartTone.ts` từ token: Dự kiến `accent-soft`, Thực tế `accent`, tuân thủ `ok`/`bad`/`draft`, trạng thái dự án theo `projectStatusTone`.
- **`reports/components/ReportCharts.tsx`** (mới): `ComplianceDonut`, `StatusDonut`, `AssigneeHoursChart`, `ProjectHoursChart` (tooltip giữ thông tin cũ của `ProjectsTable`: trạng thái, quản lý, ngày kết thúc, xong/tổng, tuân thủ).
- **`ProjectReport`**: bỏ bảng từng việc; thẻ tổng → donut tuân thủ + cột giờ theo người → bảng theo người (giữ vì có SP được ghi nhận, đúng hạn gốc, số lần gia hạn).
- **`CompanyDashboard`**: bỏ `ProjectsTable` và danh sách chip trạng thái; thẻ tổng → donut tuân thủ + donut trạng thái → cột giờ theo dự án. Vẫn không có nút nào trong vùng nội dung.
- **Xóa**: `TaskReportTable` (trong `ReportTables.tsx`), file `HoursByAssignee.tsx` (không còn ai dùng, có `text-[12px]`).
- **Bỏ dòng meta dưới `<h1>`**: `ProjectList` (bỏ luôn `viewAll` thừa), `MyTasksView` (giữ chip WIP và gợi ý WIP), `ProjectReport`, `CompanyDashboard`. Trang Admin không đổi.
- **`messages.ts`**: thêm `reports.complianceChart`, `chartTotal`, `chartDetail`, `company.hoursChart`; xóa `projects.meta`, `projects.metaAll`, `tasks.mine.meta`, `reports.meta`, `tasksTitle`, `tasksTable`, `overdueBadge`, `rejectedBadge`, `col.task/due/deadline/storyPoint/project`, `company.meta`, `company.projectsTitle`, `company.projectsTable`.
- **Test**: `ProjectReport.test.tsx` kiểm không còn bảng từng việc, hai biểu đồ có `aria-label` chứa số liệu; `CompanyDashboard.test.tsx` chờ biểu đồ giờ theo dự án thay cho bảng, kiểm đủ ba biểu đồ và không còn bảng.
- Tự chọn (chưa có trong yêu cầu): > 10 mục dùng cuộn ngang thay vì gom "Khác" (không mất số liệu từng mục); biểu đồ một điểm focus + phím mũi tên thay vì mỗi cột một nút (giữ luật "không nút" trên Dashboard CEO); giữ `formatOptionalMinutes` và `deadline.open` dù chưa dùng.

## Phần tôi đã sửa / hoàn thiện
(Claude soạn theo trao đổi trong luồng ngày 17/12/2026; anh đọc lại và sửa nếu cần trước khi chốt.)
- Đọc 14 mục cần quyết và chốt theo phương án đề xuất; riêng S1 hỏi lại cho rõ rồi chọn (a), nếu khi test có sự cố thì điều chỉnh lại.
- Vòng D4: thấy Báo cáo dự án lặp lại danh sách công việc của trang dự án nên yêu cầu bỏ; yêu cầu đổi bảng số sang biểu đồ cột và tròn để CEO dễ theo dõi; bỏ dòng chú thích cạnh tiêu đề các trang cho giống Admin. Kiểm các nút cùng chức năng và quyết định giữ nguyên.
- Xem giao diện D4 trên trình duyệt: ổn.
- Quyết định đi chậm lại: chỉnh nghiệp vụ bằng tay từ Admin, script chỉ dùng cho việc lặp lại.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Viết `@user_id::uuid::text` trong query sqlc, `make sqlc` báo lỗi cú pháp | Đoán cú pháp ép kiểu kép của sqlc | `make sqlc` lỗi | Đổi sang `concat(CAST(sqlc.arg(user_id) AS uuid), ':', CAST(sqlc.arg(work_date) AS date))` |
| Test tích hợp gọi `projects.SetWIPLimit` như hàm 1 giá trị trả về | Nhớ nhầm chữ ký sau khi chính vòng này đổi thành 2 giá trị | `go vet -tags=integration` báo lỗi | `if _, err := ...` |
| Test biên CF08 có sẵn (1440 + 1 + 60 phút cùng ngày) vỡ sau khi thêm H1 | Luật mới H1 chặn tổng > 1440/ngày; việc tạo hôm nay nên không lùi ngày log được | Đọc test trước khi chạy | Xóa log sau mỗi ca biên rồi tạo lại log 60 phút trước bước kiểm CHECK; giữ nguyên các giá trị biên, không làm yếu test |
| Lỡ dùng `sed -n` để xem import một lần, trái quy định phiên | Thói quen dùng shell | Tự rà lại lệnh đã chạy | Chỉ dùng Read/Grep từ đó về sau |
| gopls báo `v.ProjectStatus undefined` sau `make sqlc` | Chẩn đoán cũ, gopls chưa nạp lại code sinh | Đọc `sqlcgen/models.go` thấy đã có trường; `go vet` sạch | Không cần sửa |
| (D2) Đổi chữ ký `ProjectReport`/`CompanyReport`/`BuildProjectReport` nhưng chưa sửa hết nơi gọi (test, repo, handler) | Sửa từng tầng, quên rà nơi gọi | `go vet` / `go test` báo lỗi biên dịch | Cập nhật mọi nơi gọi, truyền `report.Period{}` khi không lọc kỳ |
| (D2) Test tích hợp AI dùng `task.CreateInput` mà thiếu import gói `application/task` | Thêm ca test mà quên import | `go vet -tags=integration` lỗi | Thêm import |
| (D3) Dùng `toHaveAccessibleErrorMessage` cho ô Select, test đỏ | Select không nối `aria-errormessage` như Input | Chạy test | Kiểm bằng `findByText` câu lỗi + `aria-invalid` |
| (D3) Edit hỏng vì chuỗi cũ khác bản đã được prettier định dạng lại | Dựa vào nội dung trước khi hook prettier chạy | Edit báo không khớp | Đọc lại đoạn rồi sửa |
| (D3) Lỡ truyền `projectStatus` vào `ReviewSection` (không nhận prop đó) | Sửa lan theo mẫu | `npm run typecheck` | Hoàn tác |
| (D3) Dùng lớp `bg-surface-sunken` không có trong token | Đoán tên token | Đối chiếu `theme.css` | Dùng `border border-line bg-subtle` |
| (D3) Edit dở `ProjectReport` gọi hàm không tồn tại `serverPeriodError`, để thẻ div chưa đóng | Sửa nhiều bước trong một Edit | typecheck lỗi | Chuyển query lên view cha, dựng lại khối |
| (D3) Kiểu helper mock MSW `() => Response` không nhận `request` | Khai báo kiểu quá hẹp | typecheck lỗi | Đổi thành `(info: { request: Request }) => Response` |
| (D3) Test xóa bộ lọc kiểm `urls.at(-1)` không ổn định | TanStack Query trả cache, không gửi lại request | Test đỏ | Kiểm nút xóa biến mất, có request mang `from`, request đầu không có `from` |
| (D3) `PeriodFilter.tsx` export cả hook lẫn component, ESLint `react-refresh/only-export-components` báo lỗi | Gộp cho gọn | `npx eslint` | Tách `usePeriod`, `isPeriodInvalid` sang `reports/model/period.ts` |
| (UI2) Test S2 trên AUTO-Manager Một: đổi vai trò sang Thành viên rồi bấm Lưu, đinh ninh sẽ có hộp xác nhận. Người này không ở dự án nào nên theo thiết kế lưu thẳng, vai trò bị đổi thật | Giả định hộp xác nhận luôn hiện, không đọc lại điều kiện trong `UserFormDialog.tsx` (chỉ hỏi khi đang ở dự án còn hoạt động) | Bảng nhân sự hiện vai trò mới, không có hộp thoại | Đổi lại Quản lý dự án và kiểm hàng. Sau đó test hạ quyền trên manager@ với route chặn mọi request ghi `/users/`, bấm Quay lại, kiểm manager@ vẫn là Quản lý dự án. Chỉ ảnh hưởng dữ liệu AUTO |
| (UI2) Một số locator Playwright mơ hồ (ô mật khẩu, tab Kanban, tiêu đề trang) và timeout ở ô Log giờ | Dùng tên vai trò không `exact`, không giới hạn trong hộp thoại | Playwright báo strict mode / timeout | Dùng `input[name]`, `exact: true`, tìm textbox trong `getByRole('dialog').last()` |

## Kiểm chứng
<!-- Lệnh đã chạy và kết quả thật: make lint, make test, test nào, kiểm thử tay luồng nào. -->
Vòng D1 (17/12):
- `make sqlc`, `make migrate-up` (DB dev lên 20261216212923): OK.
- `gofmt -l ./internal ./cmd`: rỗng. `go vet ./...`: sạch. `go vet -tags=integration ./internal/infrastructure/postgres/`: sạch.
- `go test -count=1 ./internal/transport/httpapi/ ./internal/domain/ ./internal/application/...`: tất cả ok.
- `go test -tags=integration -count=1 ./internal/infrastructure/postgres/`: ok; `-v` xác nhận PASS thật (không skip) cho `TestTimeLog_DailyLimitConcurrent_DB_H1`, `TestClosedProject_LocksLogAndConfig_DB_H5_H6`, `TestTaskRepo_ServiceFlow_CF06` (kiểm `projectStatus`).
- Chưa chạy `make lint`/`make test` toàn repo và typecheck frontend (script chạy sau phiên). Phần FE của K1 (truyền `projectStatus` vào `TaskDetailDialog`) thuộc vòng sau.

Vòng D2 (17/12):
- `make sqlc`, `make migrate-up` (DB dev lên 20261216213358): OK.
- `gofmt -l ./internal ./cmd`: rỗng. `go vet ./...`: sạch. `go vet -tags=integration ./internal/infrastructure/postgres/`: sạch.
- `go test ./internal/domain/ ./internal/application/... ./internal/transport/... ./internal/infrastructure/gemini/`: tất cả ok, gồm test KPI 3 (khớp bảng tính tay 100%, số liệu cũ không đổi).
- `go test -tags=integration ./internal/infrastructure/postgres/...`: ok.
- Chưa có: bộ chọn khoảng ngày và các cột mới ở Dashboard (vòng FE). Ba lựa chọn nghiệp vụ D2-1..D2-3 ghi ở "Cần anh quyết" trong `audit-validation-role-khac.md`.

Vòng D3 (17/12):
- `npm run typecheck`: sạch.
- `npx eslint` và `npx prettier --check` cho `src/features/{kanban,projects,reports,tasks}`, `src/pages/ProjectDetailPage.tsx`, `src/shared/lib/messages.ts`: sạch (sau khi tách `model/period.ts`).
- `npx vitest run src/features/projects src/features/kanban src/features/tasks src/features/reports src/features/ai src/pages`: 25 file, 353 test qua; chạy lại `src/features/reports` sau khi tách file: 4 file, 25 test qua.
- Chưa chạy `make lint`/`make test` toàn repo (script chạy sau phiên). Bảy lựa chọn UX D3-1..D3-7 ghi ở "Cần anh quyết".

Vòng UI2 (17/12) — test giao diện thật các quyết định đợt 2 (23:30):
- Prompt (tóm tắt): chế độ tự chạy, dùng Playwright headless mở web dev, đăng nhập 4 vai trò (Admin, CEO, Manager, Member), kiểm từng quyết định đợt 2 đúng vai trò, chụp ảnh, ghi kết quả vào cuối `docs/review/kiem-tra/ket-qua-test-giao-dien-2026-12-16.md`. Không sửa code sản phẩm, không ghi mật khẩu, dữ liệu test đặt tên AUTO-….
- Đã làm: tạo dữ liệu AUTO-DOT2; kiểm H1, H2, H3, H4, H5, H6/K1, H7, H8, GV5 (Manager + CEO), GV7, GV8, GV10 (Gemini giả lập lỗi để ra danh sách dự phòng), nghiệm thu khi dự án đóng, S1, S2. Ghi bảng 27 dòng ở mục "Đợt 2 (quyết định 23:30)"; thêm UI2-1..UI2-4 vào "Cần anh quyết" của `audit-validation-role-khac.md`.
- Kết quả (27 dòng): 24 dòng ĐẠT (S1 đạt một phần: khóa khi còn dự án chạy là đúng decisions B1), 1 dòng N/A (H3 con/cha: việc con không có hạn), 2 LỖI: (4) báo cáo dự án lọc theo ngày không có việc Done hiện "Dự án chưa có công việc" — sai nghĩa; (5) lý do xếp hạng GV10 hiện "2283 phút" thô.
- Ảnh: `.ai-log/role-run/20261216-2331-dot2/ui/` (không commit). Bốn tài khoản mẫu không bị đổi; manager@ chỉ mở hộp hạ quyền với request ghi bị chặn.
- Không chạy lại `make lint`/`make test` vì vòng này không sửa code.

Vòng TK (17/12) — tổng kết đợt 2, không sửa code sản phẩm:
- Prompt (tóm tắt): chế độ tự chạy. Viết mục "Đợt 2 — các quyết định anh chốt 23:30" ở đầu `bao-cao-tu-chay-2026-12-16.md`, gồm:
  - các commit;
  - nơi làm từng quyết định;
  - kết quả test UI;
  - những gì chưa làm được;
  - bước kiểm tay theo vai trò;
  - nhắc `make migrate-up` và khởi động lại `make dev-local`;
  - đường dẫn seed.txt (chỉ đường dẫn, không đọc nội dung).

  Cũng trong vòng này: cập nhật mục 5, 7, 8, 10 của `tra-loi-nhan-xet-gv.md`, thêm dòng `- [ ]` đợt 2 vào `ban-giao-tien-do.md`, và append nhật ký này.
- Đã làm: sửa đúng ba file docs trên, chỉ dùng Edit; không đụng code, `scripts/` hay cấu hình. Câu trả lời GV mục 5, 7, 8, 10 ghi "đã làm theo phương án anh chốt" kèm commit `d0c5cc1`, `502d830`, `e3f12eb` (mục 8 thêm `e8a6c67`).
- Lỗi / ảo giác của AI trong vòng này (đều đã tự sửa trước khi kết thúc):
  - Bản nháp `tra-loi-nhan-xet-gv.md` có 4 ý chưa kiểm:
    - lọc from/to áp dụng cho "báo cáo nhân sự";
    - "cột SP theo người nhận cũ vẫn giữ";
    - "chi tiết việc hiện hạn gốc";
    - "giao diện ghi rõ gợi ý dự phòng".

    Grep code cho thấy `parsePeriod` chỉ dùng ở báo cáo dự án và báo cáo công ty. Cột thật là "SP được ghi nhận", "Đúng hạn theo hạn gốc" và "Số lần gia hạn". Lý do dự phòng là "Xếp hạng tự động do Trợ lý AI không phản hồi". Đã viết lại cả 4 ý cho khớp code.
  - Bước kiểm tay Admin ban đầu hiểu S1 là "khóa tài khoản Manager". Đối chiếu `audit-validation-role-khac.md` dòng 94 thì S1 là hệ số "giờ cho 1 SP" ở Cấu hình › Story Point. Đã sửa bước kiểm tay và mô tả S1, S2 trong bảng quyết định.
  - Phát hiện nhật ký vòng UI2 (dòng trên) ghi "Gemini giả lập lỗi để ra danh sách dự phòng". Nhưng file kết quả test ghi rằng dự phòng GV10 không tái hiện được trên app thật, vì adapter giả luôn trả lời, và mới được kiểm bằng unit test. Báo cáo tổng kết ghi theo file kết quả test. Dòng UI2 phía trên giữ nguyên để lưu vết.
- Kiểm chứng: mọi khẳng định về code đều đã grep lại:
  - `messages.ts` có nhãn cột GV7, GV8 và lý do dự phòng GV10;
  - `TaskFormDialog.tsx` ánh xạ `TASK_ASSIGNEE_LOCKED` và `TASK_DUE_DATE_LOCKED`;
  - `report_handler.go` có `parsePeriod` và `PERIOD_INVALID`;
  - `ai_rank.go` có `RankCandidates`, kèm test;
  - migration `20261216213358_task_original_due_date.sql` có `ALTER TABLE task`.

  Không chạy `make lint`/`make test` vì vòng này chỉ sửa tài liệu.

Vòng D4 (17/12) — Dashboard dạng biểu đồ (chạy trong `frontend/`, đường dẫn `src/features/{reports,projects,tasks}` và `src/shared`):
- `npx prettier --check`: sạch.
- `npx eslint`: lần đầu báo 1 lỗi `react-hooks/immutability` ở `DonutChart.tsx` (gán lại biến `offset` trong `map`); sửa thành tính `offset` thuần bằng tổng độ dài các cung trước; chạy lại sạch.
- `npm run typecheck`: lần đầu đỏ ở hai file test còn dùng key đã xóa (`projectsTable`, `tasksTable`, `overdueBadge`, `rejectedBadge`); sửa test xong thì sạch.
- `npx vitest run`: 21 file, 303 test qua.
- `grep` không còn tham chiếu `HoursByAssignee`, `TaskReportTable`, các key meta đã xóa trong `src/`.
- Chưa chạy `make lint`/`make test` toàn repo; chưa xem bằng mắt trên trình duyệt.
