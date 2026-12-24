---
title: Chặn người bị hạ vai trò dùng quyền Manager phụ trách (kéo thẻ, việc con, ghi giờ)
date: 2026-12-19
tool: Claude Code
model: claude-opus-5-5
surface: terminal
type: code
scope: CF-04, CF-07, CF-08
---

## Mục tiêu
Lỗi KANBAN-2: Manager bị hạ xuống Member nhưng còn đứng tên phụ trách dự án vẫn kéo được việc của người khác sang Done qua API, trái CLAUDE.md §5.5. Sửa cùng lúc hai hàm kiểm quyền có cùng điều kiện thiếu: việc con (CF-07) và ghi giờ (CF-08).

## Prompt đã dùng
> Anh duyệt: sửa KANBAN-2, DUAN-1, VANHANH-1 (kèm VANHANH-3), QUYEN-1 phương án (a) […] Mỗi lỗi: (1) plan ngắn, chờ anh duyệt; (2) chép test đỏ […] chạy thấy ĐỎ; (3) sửa tối thiểu đến khi XANH, không refactor […] [rút gọn]
> Sửa luôn CheckSubtaskActor (collab.go:28) và CheckTimeLogActor (timelog.go:105) cùng nhánh, cùng điều kiện role == RoleManager && actorID == managerID, để khớp RequireProjectManager (authz.go:84). Mỗi hàm thêm 2 ca unit test (người bị hạ vai trò: việc người khác bị từ chối, việc của mình theo luật Member).

## Nội dung AI tạo ra
**Kế hoạch đã duyệt:** chỉ sửa tầng domain, không đổi API, SQL, migration, giao diện; viết test đỏ trước.

- `backend/internal/domain/kanban.go` (`BoardRole`), `collab.go` (`CheckSubtaskActor`), `timelog.go` (`CheckTimeLogActor`): luật người phụ trách chỉ áp dụng khi vai trò là Manager.
- `kanban_test.go`, `collab_test.go`, `timelog_test.go`: mỗi hàm thêm 2 ca cho người bị hạ xuống Member.
- `backend/internal/infrastructure/postgres/kanban_integration_test.go`: `TestKanban_DemotedManagerCannotMoveToDone_CF04`.

## Phần tôi đã sửa / hoàn thiện
Các quyết định tôi đã chốt với Claude (ghi theo yêu cầu của tôi):
- Duyệt sửa KANBAN-2, yêu cầu test đỏ trước và sửa tối thiểu, không refactor.
- Yêu cầu sửa luôn hai hàm kiểm quyền của việc con và ghi giờ trong cùng nhánh, mỗi hàm thêm 2 ca unit test.
- Tôi không tự sửa tay dòng code nào. Khi có lỗi, tôi nêu ý tưởng để Claude sửa và chạy lại, đọc kết quả test thấy ổn mới chốt. Tôi đã đọc hết diff.
- Sau đó tôi có chạy lại, kết quả đúng như đã báo.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| `BoardRole`, `CheckSubtaskActor`, `CheckTimeLogActor` (code AI viết trước đây) chỉ so id người phụ trách, không xét vai trò | Ngầm coi người phụ trách luôn là Manager, trong khi đổi vai trò không bị chặn | Rà soát chốt backend, test tích hợp đỏ | Thêm điều kiện `role == RoleManager` |

## Kiểm chứng
- Trước khi sửa: 4 ca unit và test tích hợp mới ĐỎ; 2 ca "việc của mình" của việc con và ghi giờ xanh sẵn (giữ làm test hồi quy).
- Sau khi sửa: `go vet`, `go test ./...`, `-race` (domain, kanban, subtask, timelog), test tích hợp gói `postgres` đều xanh; `make lint` 0 lỗi.
- Skill `code-review` (mức low) trên diff: không trả về phát hiện nào.
- Chưa bấm tay trên giao diện.
