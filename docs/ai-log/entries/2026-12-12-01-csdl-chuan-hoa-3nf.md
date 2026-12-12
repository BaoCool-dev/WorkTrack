---
title: csdl chuan hoa 3nf
date: 2026-12-12
tool: Claude Code
model: claude-opus-5-5
surface: terminal
type: code
scope: CF-07, CF-08, CF-09, CF-04
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Chuẩn hóa CSDL lên 3NF theo quyết định chốt ngày 2026-12-12 trong `docs/decisions.md`: bỏ cột `project_id` dư thừa (phụ thuộc bắc cầu qua `task_id`) khỏi `time_log`, `task_review`, `task_move_history`, `notification`; lọc theo dự án bằng `JOIN task`. Giữ nguyên hình dạng response API. Liên quan CF-04, CF-07, CF-08, CF-09.

## Prompt đã dùng
> Làm theo quyết định đã chốt ngày 2026-12-12 trong docs/decisions.md: bỏ cột project_id khỏi time_log, task_review, task_move_history, notification; lọc theo dự án bằng JOIN task (đạt 3NF). Không làm FK assignee, đổi RESTRICT time_log hay nhãn. [rút gọn]
> Không sửa migration đã commit, chỉ thêm migration mới; không sửa tay code sqlc sinh ra, dùng make sqlc. Up: bỏ project_id, fk_*_project, ix_*_project; Down: thêm lại cột và backfill từ task.project_id. [rút gọn]
> Sửa query JOIN task → make sqlc → sửa code Go; giữ nguyên hình dạng response API. make lint, make test, make test-integration phải xanh, không tắt hay bỏ qua test. Commit kèm nhật ký AI qua skill ai-usage-log. [rút gọn]

## Nội dung AI tạo ra
- `backend/db/migrations/20261211195654_drop_redundant_project_id.sql` (mới): Up bỏ FK `fk_*_project`, index `ix_*_project` (task_move_history không có index) và cột `project_id` ở 4 bảng; Down thêm lại cột, backfill bằng `UPDATE … FROM task`, đặt NOT NULL, tạo lại FK (ON DELETE CASCADE) và index.
- `backend/db/queries/{task,time_log,notification,task_review}.sql`: INSERT không còn `project_id`; SELECT lấy `t.project_id` qua `JOIN task t`.
- `sqlcgen/` sinh lại bằng `make sqlc` (models.go, notification/task/task_review/time_log .sql.go) — không sửa tay.
- Repository `collab_repo.go`, `kanban_repo.go`, `review_repo.go`, `timelog_repo.go`: bỏ trường `ProjectID` khi gọi các hàm insert.
- Test tích hợp `timelog_boundary_integration_test.go`, `timelog_integration_test.go`, `review_qa_integration_test.go`: INSERT dữ liệu mẫu bỏ `project_id`; `kanban_integration_test.go` đếm lịch sử chuyển cột qua `JOIN task … WHERE t.project_id = $1`.
- `scripts/seed-demo.sql`: INSERT bỏ `project_id`, DELETE/tóm tắt đi qua `JOIN task`.
- `docs/review/sql/kiem-tra-toan-ven.sql`: bỏ kiểm tra 15 (project_id lệch với task) vì cột không còn tồn tại.

## Phần tôi đã sửa / hoàn thiện
**Các lần tự sửa (tự ghi từ commit Human-Edit):**
<!-- human-edits:start -->
- 12/12/2026 `1c0c56c` — **docs(ai-log): ghi phần tự sửa CSDL 3NF**
  File: (không đổi mã)
<!-- human-edits:end -->

(Câu chữ do Claude soạn theo quyết định tôi chốt ngày 2026-12-12 trong docs/decisions.md; tôi đã đọc và duyệt.)

Tôi chọn bỏ hẳn project_id thay cho phương án AI đề xuất (giữ cột + FK ghép), để CSDL đạt 3NF. Đã đọc diff migration và các truy vấn, lọc theo dự án nay đi qua JOIN task.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Lệnh `grep --include=*.go` không chạy (zsh: no matches found) | Claude quên đặt glob trong nháy, zsh tự mở rộng `*.go` | Lệnh báo lỗi ngay | Đặt `'--include=*.go'` trong nháy đơn |
| Build lỗi `unknown field ProjectID` sau `make sqlc` | Claude sinh lại sqlcgen trước khi sửa 4 repository còn truyền `ProjectID` | `go build` / `make lint` báo lỗi biên dịch | Bỏ `ProjectID:` ở collab/kanban/review/timelog repo |

## Kiểm chứng
- `grep -rn project_id` trên các bảng/đoạn liên quan: không còn tham chiếu sót.
- `make lint`: exit 0.
- `make test`: toàn bộ gói Go PASS; Vitest 36 file / 388 test PASS.
- `make test-integration` (testcontainers, chạy cả migration Up mới): exit 0, gồm `internal/infrastructure/postgres` (~35s).
