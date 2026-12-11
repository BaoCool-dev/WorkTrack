---
title: manager member role fk
date: 2026-12-12
tool: Claude Code
model: claude-opus-5-5
surface: terminal
type: code
scope: CF-03, CF-05
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Theo quyết định chốt ngày 2026-12-12: chặn ở CSDL trường hợp Manager phụ trách không là thành viên dự án (FK ghép hoãn kiểm tra, CF-03), và cho `workflow_transition.role` tham chiếu bảng `role` (CF-05). Ghi thêm quyết định giữ `task.project_id`.

## Prompt đã dùng
> Thêm 2 dòng vào docs/decisions.md … Migration A: FK ghép project(id, manager_id) → project_member(project_id, user_id) DEFERRABLE INITIALLY DEFERRED; trước khi thêm FK, khối DO kiểm tra và RAISE EXCEPTION liệt kê vi phạm, không tự sửa dữ liệu; đảm bảo luồng tạo dự án, seed, fixture chèn trong cùng transaction; test tích hợp. Migration B: FK workflow_transition(role) → role(code), giữ CHECK ck_workflow_transition_role và thêm COMMENT; test. Chạy sqlc/lint/test/test-integration, chưa migrate CSDL dev. Dừng, không commit, báo cáo, chờ "duyệt". Chỉ thêm migration mới, không sửa migration đã commit, không sửa tay code sqlc. KHÔNG đọc nguyên file lớn … [rút gọn]
> Duyệt. Làm theo thứ tự: 1. Thêm 1 dòng vào bảng … (giữ task.project_id: phi chuẩn hóa có kiểm soát) 2. Chạy make migrate-up, báo goose status. 3. Tạo entry nhật ký AI và COMMIT phần bạn làm … kèm trailer AI-Assisted và AI-Log. 4. Sau commit đó, điền mục "Phần tôi đã sửa / hoàn thiện" … chỉ git add file entry, KHÔNG commit. [rút gọn]

## Nội dung AI tạo ra
- `backend/db/migrations/20261211204323_project_manager_must_be_member.sql`: khối `DO` đếm dự án có Manager không là thành viên, `RAISE EXCEPTION` kèm DETAIL liệt kê `project_id`/`manager_id` và HINT; sau đó thêm `fk_project_manager_member` (DEFERRABLE INITIALLY DEFERRED). Down: bỏ FK.
- `backend/db/migrations/20261211204324_workflow_transition_role_fk.sql`: thêm `fk_workflow_transition_role` tới `role(code)`; giữ CHECK `ck_workflow_transition_role` và gắn COMMENT giải thích đó là luật nghiệp vụ (chỉ manager/member kéo thẻ). Down: xóa comment, bỏ FK.
- `backend/internal/infrastructure/postgres/project_manager_member_integration_test.go`: 3 test tích hợp
  - tạo dự án qua service vẫn commit; INSERT thô thiếu thành viên lỗi lúc COMMIT; xóa Manager khỏi `project_member` bị chặn (service vẫn trả `ErrCannotRemoveProjectManager`); xóa dự án vẫn CASCADE;
  - migration dừng (P0001) khi có dữ liệu vi phạm, DETAIL liệt kê đúng cặp, không tự thêm thành viên, không tạo FK;
  - CHECK vẫn chặn `admin`; FK chặn vai trò không có trong bảng `role`.
- `docs/decisions.md`: 3 dòng trong mục "Chỉnh CSDL sau rà soát (người dùng chốt 2026-12-12)".
- Luồng tạo dự án, `scripts/seed-demo.sql` và fixture test được kiểm tra bằng grep: đều chèn `project` và `project_member` của Manager trong cùng transaction, không cần sửa.

## Phần tôi đã sửa / hoàn thiện
**Các lần tự sửa (tự ghi từ commit Human-Edit):**
<!-- human-edits:start -->
- 12/12/2026 `613a25a` — **docs(ai-log): duyệt phần tự chốt Manager là thành viên, vai trò ở bảng role**
  File: (không đổi mã)
<!-- human-edits:end -->

(Câu chữ do Claude soạn theo quyết định tôi chốt ngày 2026-12-12 trong docs/decisions.md; tôi đã đọc và duyệt.) Tôi quyết định chặn ở CSDL việc Manager phụ trách không là thành viên dự án, vì dự án mới tạo luôn có Manager là thành viên đầu tiên; và để danh sách vai trò chỉ nằm ở bảng role. Tôi yêu cầu migration dừng khi gặp dữ liệu vi phạm thay vì tự sửa.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Không có lỗi đáng kể trong lần này | — | Chạy lint, test, test tích hợp | — |

## Kiểm chứng
- `make lint`: 0 issues (golangci-lint, eslint, tsc).
- `make test`: Go ok; Vitest 36 file, 388 test pass.
- `make test-integration`: ok, gồm 3 test mới.
- `make migrate-up` trên CSDL dev: áp dụng 20261211204323 và 20261211204324, không có dữ liệu vi phạm; goose status ở version 20261211204324, không còn migration chờ.
