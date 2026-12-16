---
title: Làm các quyết định validation anh chốt 16/12
date: 2026-12-16
tool: Claude Code
model: 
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

## Phần tôi đã sửa / hoàn thiện
[NGƯỜI DÙNG ĐIỀN]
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

## Kiểm chứng
<!-- Lệnh đã chạy và kết quả thật: make lint, make test, test nào, kiểm thử tay luồng nào. -->
Vòng D1 (17/12):
- `make sqlc`, `make migrate-up` (DB dev lên 20261216212923): OK.
- `gofmt -l ./internal ./cmd`: rỗng. `go vet ./...`: sạch. `go vet -tags=integration ./internal/infrastructure/postgres/`: sạch.
- `go test -count=1 ./internal/transport/httpapi/ ./internal/domain/ ./internal/application/...`: tất cả ok.
- `go test -tags=integration -count=1 ./internal/infrastructure/postgres/`: ok; `-v` xác nhận PASS thật (không skip) cho `TestTimeLog_DailyLimitConcurrent_DB_H1`, `TestClosedProject_LocksLogAndConfig_DB_H5_H6`, `TestTaskRepo_ServiceFlow_CF06` (kiểm `projectStatus`).
- Chưa chạy `make lint`/`make test` toàn repo và typecheck frontend (script chạy sau phiên). Phần FE của K1 (truyền `projectStatus` vào `TaskDetailDialog`) thuộc vòng sau.
