---
title: task assignee member fk
date: 2026-12-12
tool: Claude Code
model: claude-opus-5-5
surface: terminal
type: code
scope: CF-03, CF-06
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
<!-- 1–2 câu: định làm gì, gắn mã yêu cầu nào -->
Theo quyết định người dùng chốt ngày 2026-12-12 (docs/decisions.md): chặn người nhận việc ngoài dự án ngay ở CSDL bằng FK ghép task(project_id, assignee_id) → project_member(project_id, user_id) ON DELETE RESTRICT; gỡ thành viên đang nhận việc trả 409 với mã lỗi riêng thay vì 500 (CF-03, CF-06).

## Prompt đã dùng
<!-- Dán NGUYÊN VĂN prompt chính (lấy từ: python3 scripts/ai-log/ai_log.py prompts --since-last-ai-commit).
     Mỗi prompt một dòng bắt đầu bằng ">". Dài quá thì rút gọn và ghi [rút gọn]. Không dán secret. -->
> Làm theo quyết định tôi đã chốt trong docs/decisions.md ngày 2026-12-12.
> Đọc CLAUDE.md. Tạo MỘT migration mới thêm FK ghép task(project_id, assignee_id) -> project_member(project_id, user_id) ON DELETE RESTRICT (assignee_id NULL thì không kiểm). Trước khi thêm FK, kiểm tra dữ liệu cũ vi phạm và xử lý rõ ràng trong migration (ghi chú lý do).
> Trong code: gỡ thành viên đang nhận việc phải trả lỗi domain rõ ràng (409, mã lỗi riêng) thay vì lỗi 500; thêm test tích hợp cho cả giao việc cho người ngoài dự án và gỡ thành viên đang nhận việc.
> Chạy make lint, make test, make test-integration. Commit phần bạn làm kèm nhật ký AI theo skill ai-usage-log (trailer AI-Assisted và AI-Log). [rút gọn: phần hướng dẫn điền nhật ký sau commit]

## Nội dung AI tạo ra
<!-- Liệt kê theo file/phần: AI viết gì. Có thể kèm git diff --stat của commit AI. -->
- `backend/db/migrations/20261211201219_task_assignee_must_be_member.sql` (mới): bước 1 bổ sung vào `project_member` các cặp (project_id, assignee_id) còn thiếu (giữ lịch sử giao việc/giờ đã log thay vì đặt NULL; CSDL dev có 0 dòng vi phạm); bước 2 thêm `fk_task_assignee_member` ON DELETE RESTRICT; bước 3 index một phần `ix_task_project_assignee`. Down gỡ index + FK, không hoàn tác dòng đã bổ sung (có ghi lý do).
- `internal/domain/errors.go`: thêm `ErrProjectMemberHasTasks`.
- `internal/transport/httpapi/errors.go`: ánh xạ sang HTTP 409, mã `PROJECT_MEMBER_HAS_TASKS`, thông báo tiếng Việt.
- `internal/infrastructure/postgres/convert.go`: hằng `fkTaskAssigneeMember`.
- `project_repo.go` (RemoveMember): vi phạm FK → `ErrProjectMemberHasTasks`.
- `task_repo.go` (Create/Update/SetAssignee), `collab_repo.go` (SubtaskRepo.Create): vi phạm FK → `ErrInvalidAssignee`.
- `task_assignee_member_integration_test.go` (mới): 6 subtest — ghi thẳng CSDL bị chặn, repo trả ErrInvalidAssignee, assignee NULL hợp lệ, gỡ thành viên đang nhận việc trả ErrProjectMemberHasTasks, chuyển việc rồi gỡ thành công, xóa dự án vẫn cascade.

## Phần tôi đã sửa / hoàn thiện
**Các lần tự sửa (tự ghi từ commit Human-Edit):**
<!-- human-edits:start -->
- 12/12/2026 `89ed911` — **fix(db): migration dừng khi có người nhận việc ngoài dự án, không tự cấp lại quyền**
  File: backend/db/migrations/20261211201219_task_assignee_must_be_member.sql · 1 file changed, 38 insertions(+), 22 deletions(-)
<!-- human-edits:end -->

(Câu chữ do Claude soạn theo quyết định tôi chốt ngày 2026-12-12 trong docs/decisions.md; tôi đã đọc và duyệt.)
Prompt 2: Tôi quyết định chặn người nhận việc ngoài dự án ngay ở CSDL thay vì chỉ ở code.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Khai báo const trong `errors.go` lệch căn chỉnh gofmt | Claude thêm dòng mới không chạy gofmt | `make lint` báo gofmt | `gofmt -w` |
| File test có import `github.com/google/uuid` thừa kèm dòng `_ = uuid.Nil` để "che" lỗi unused | Claude viết sẵn import không dùng tới rồi chống lỗi biên dịch bằng mẹo | Rà lại file test trước khi chạy | Xóa import và dòng `_ = uuid.Nil` |
| Bản đầu migration tự `INSERT` người nhận việc vào `project_member` để dữ liệu cũ thỏa FK — có thể âm thầm cấp lại quyền cho người mà Manager đã gỡ khỏi dự án | Claude ưu tiên cho migration chạy qua, không xét ý nghĩa phân quyền của việc thêm thành viên | Người dùng phát hiện khi review migration | Sửa thành dừng migration (`RAISE EXCEPTION`) kèm danh sách vi phạm, không tự sửa dữ liệu; thêm test `TestIntegration_TaskAssigneeMemberMigration_HaltsOnViolations` |

## Kiểm chứng
<!-- Lệnh đã chạy và kết quả thật: make lint, make test, test nào, kiểm thử tay luồng nào. -->
- `make migrate-up`: không còn migration chờ; `goose status` hiện version 20261211201219 (`task_assignee_must_be_member`) đã áp dụng (bản đã sửa theo hướng dừng khi có vi phạm).
- `make lint`: exit 0.
- `make test`: exit 0 (mọi gói Go ok; Vitest 36 file, 388 test pass).
- `make test-integration`: exit 0; chạy lại không cache `go test -tags=integration -count=1 -run TaskAssignee -v ./internal/infrastructure/postgres/`: `TestIntegration_TaskAssigneeMustBeMember_CF03_CF06` 6/6 subtest PASS, `TestIntegration_TaskAssigneeMemberMigration_HaltsOnViolations` PASS.
