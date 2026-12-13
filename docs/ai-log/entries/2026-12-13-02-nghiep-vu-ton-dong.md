---
title: Khóa thao tác trên dự án đã kết thúc và chặn đổi nhóm trạng thái cột còn việc
date: 2026-12-13
tool: Claude Code
model: claude-opus-5-5
surface: terminal
type: code
scope: "#6, #17, CF-04, CF-06, CF-07"
---

## Mục tiêu
Sửa hai lỗi nghiệp vụ tồn đọng trên nhánh `fix/nghiep-vu-ton-dong`:
- #6: dự án đã hoàn thành hoặc đã hủy thì không cho tạo/sửa/chuyển việc (409 `PROJECT_CLOSED`, câu báo tiếng Việt).
- #17: không cho đổi `status_group` của cột khi cột còn việc (409 như khi xóa cột còn việc), để báo cáo không lệch.

## Prompt đã dùng
> Theo CLAUDE.md §7d: ./scripts/fix.sh moi nghiep-vu-ton-dong. [rút gọn] Sửa 2 mục, mỗi mục 1 commit fix(...) kèm trailer AI-Assisted và AI-Log (tạo 1 entry mới cho nhánh này), mỗi mục có test:
> 1. #6: dự án ở trạng thái đã hủy hoặc hoàn thành thì không cho tạo/sửa/chuyển việc (409, mã lỗi rõ ràng, câu báo tiếng Việt ở frontend). Theo skill worktrack-domain nếu có quy định khác thì làm theo skill.
> 2. #17: không cho đổi status_group của cột khi cột còn việc (409 giống khi xóa cột còn việc), để báo cáo không lệch.
> Chạy make lint, make test, make test-integration. Điền "Phần tôi đã sửa / hoàn thiện" của entry [...] git add file entry, KHÔNG commit, dừng báo ngắn tên entry.

## Nội dung AI tạo ra
**#6 — dự án đã kết thúc**
- `domain/project.go`: `ProjectStatus.Closed()` (completed hoặc cancelled; "Tạm dừng" vẫn ghi được — skill `worktrack-domain` không quy định khác).
- `domain/kanban.go`: `LockedProject` mang thêm `Status`, hàm `EnsureOpen()`; `domain/errors.go`: `ErrProjectClosed`.
- `db/queries/project.sql`: `LockProjectBoard` đọc thêm `status` (cùng câu `FOR UPDATE`, nên kiểm tra trên bản đã khóa, không tranh chấp); `make sqlc`.
- `postgres/kanban_repo.go`: trả `Status`.
- Use case: `task` (Create khóa dự án trước, Update/Claim qua `lockForWrite`), `kanban` (Move qua `lockTask`), `subtask` (Create/Move/Delete qua `lockTask`) đều gọi `EnsureOpen`.
- `httpapi/errors.go`: 409 `PROJECT_CLOSED` "Dự án đã hoàn thành hoặc đã hủy, không thể thay đổi công việc".
- Frontend không cần đổi code: lỗi 4xx đã hiện câu của server; thêm test `useBoardDrag.test.tsx` khóa hành vi này.
- Test: `TestProjectStatusClosed_6`, `TestClosedProject_BlocksTaskWrites_6`, `TestPausedProject_StillWritable_6`, `TestMove_ClosedProjectRejected_6`, `TestClosedProject_BlocksSubtaskWrites_6`, dòng ánh xạ lỗi trong `project_api_test.go`.

**#17 — đổi nhóm trạng thái cột còn việc**
- `domain/errors.go`: `ErrColumnGroupHasTasks`; `domain/project.go`: `CheckColumnGroupChange(c, group)` — đổi nhóm khi `TaskCount > 0` thì lỗi, đổi tên giữ nhóm vẫn được.
- `application/project/service.go` `UpdateColumn`: gọi `CheckColumnGroupChange` trước khi gán tên/nhóm mới (trong `lockedManage`, cùng chỗ đã đọc `TaskCount`).
- `httpapi/errors.go`: 409 `COLUMN_HAS_TASKS` (cùng mã với xóa cột còn việc) "Cột còn công việc, hãy chuyển công việc sang cột khác trước khi đổi nhóm trạng thái".
- Test: `TestCheckColumnGroupChange_17`, `TestUpdateColumn_GroupLockedWhileHasTasks_17`, dòng ánh xạ lỗi trong `project_api_test.go`.

## Phần tôi đã sửa / hoàn thiện
**Các lần tự sửa (tự ghi từ commit Human-Edit):**
<!-- human-edits:start -->
- 13/12/2026 `1b04c36` — **docs(ai-log): duyệt sửa nghiệp vụ tồn đọng**
  File: (không đổi mã)
<!-- human-edits:end -->

(Câu chữ do Claude soạn theo quyết định tôi chốt ngày 2026-12-13; tôi đã đọc và duyệt.) Tôi quyết định dự án đã kết thúc thì khóa thao tác trên công việc, và không cho đổi nhóm trạng thái của cột đang có việc để báo cáo luôn đúng.

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|

## Kiểm chứng
- Commit: `e968090` (#6), `e65884a` (#17).
- `make lint`: golangci-lint 0 issues; eslint, `tsc --noEmit`, prettier đều sạch.
- `make test`: toàn bộ gói Go ok; vitest 39 file / 413 test đều qua.
- `make test-integration` (`go test -tags=integration ./...`): mọi gói ok, gồm `infrastructure/postgres` (45.9s).
