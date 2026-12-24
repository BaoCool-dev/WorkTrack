---
title: Giao lại việc cha thì việc con theo người nhận mới
date: 2026-12-19
tool: Claude Code
model: claude-opus-5-5
surface: terminal
type: code
scope: CF-03, CF-06, CF-07
---

## Mục tiêu
Lỗi DUAN-1 (rà soát chốt backend): giao lại việc cha nhưng việc con vẫn tên người cũ, nên không gỡ được người đó khỏi dự án (409 `PROJECT_MEMBER_HAS_TASKS`). Cho việc con luôn theo người nhận của việc cha.

## Prompt đã dùng
> chốt xong, gửi plan DUAN-1
> Duyệt plan DUAN-1, gồm migration sửa dữ liệu lệch và phần làm mới danh sách việc con ở giao diện (1 dòng + 1 test Vitest) trên cùng nhánh.
> 1. Migration phải chạy lại được an toàn (idempotent) và xử lý cả trường hợp việc cha không có người nhận → việc con cũng để trống. Trong test migration kiểm cả ca này.
> 2. Ghi một dòng nhật ký hoạt động trên VIỆC CHA (không phải từng việc con) kiểu "đã chuyển N việc con sang <người mới>", nếu activity log hiện có sẵn hàm ghi trong cùng transaction; nếu phải thêm loại sự kiện mới hoặc đổi schema thì BỎ QUA yêu cầu này và báo lại.

## Nội dung AI tạo ra
**Kế hoạch đã duyệt:** đồng bộ người nhận việc con khi sửa việc cha hoặc khi Member tự nhận việc; một migration sửa dữ liệu lệch; làm mới danh sách việc con ở giao diện. Không đổi API hay quyền.

- `backend/db/queries/task.sql`: `SyncSubtaskAssignee` (sinh lại sqlc); `task_repo.go`, `application/task/ports.go`: hàm cùng tên trả số việc con đã đổi.
- `application/task/service.go`: `syncSubtasks` gọi trong `Update` và `Claim`, cùng transaction. `activity.go`: `logSubtasksReassigned` ghi một dòng `assign` trên việc cha.
- `backend/db/migrations/20261219170000_sync_subtask_assignee.sql`: gán lại người nhận việc con đang lệch, chạy lại an toàn, không đổi `updated_at`.
- `subtask_assignee_sync_integration_test.go`: 3 test (giao lại, bỏ người nhận rồi tự nhận, migration chạy 2 lần).
- `frontend/src/features/tasks/api/queries.ts` (1 dòng) và `queries.test.tsx`.

## Phần tôi đã sửa / hoàn thiện
Các quyết định tôi đã chốt với Claude (ghi theo yêu cầu của tôi):
- Duyệt kế hoạch DUAN-1, gồm migration sửa dữ liệu lệch và phần làm mới danh sách việc con ở giao diện.
- Yêu cầu migration chạy lại an toàn, xử lý cả việc cha không có người nhận, và có test cho ca này.
- Yêu cầu ghi một dòng nhật ký trên việc cha, nhưng bỏ qua nếu phải thêm loại sự kiện hoặc đổi schema.
- Tôi không tự sửa tay dòng code nào. Khi có lỗi, tôi nêu ý tưởng để Claude sửa và chạy lại, đọc kết quả test thấy ổn mới chốt. Tôi đã đọc hết diff.
- Sau đó tôi có chạy lại, kết quả đúng như đã báo.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Việc con chép người nhận của cha lúc tạo nhưng không cập nhật khi giao lại (code AI viết trước đây) | Chỉ chuyển quyền theo việc cha, quên dữ liệu người nhận và khóa ngoại thêm sau đó | Rà soát chốt backend, test tích hợp đỏ | Đồng bộ trong cùng transaction, migration sửa dữ liệu cũ |
| Plan ghi "không đổi interface `Store`" nhưng khi làm phải thêm một hàm | Plan viết trước yêu cầu ghi số việc con vào nhật ký, service cần nhận con số đó | Lúc viết code theo yêu cầu bổ sung | Thêm `SyncSubtaskAssignee` vào `Store`, báo lại người dùng |

## Kiểm chứng
- Trước khi sửa: 3 test tích hợp và 1 test Vitest ĐỎ (test migration đỏ vì chưa có file).
- Sau khi sửa: `go vet`, `go test ./...`, `-race` cho `application/task`, toàn bộ test tích hợp gói `postgres`, Vitest `features/tasks` + `features/kanban` (286 test) xanh; `make lint` 0 lỗi.
- `goose up → down → up` trên schema tạm chạy được.
- CSDL dev: 0/249 việc con bị lệch trước migration. Chưa chạy migration trên CSDL dev, chưa bấm tay.
- Skill `code-review` (mức low): 1 góp ý nhỏ, `SyncSubtaskAssignee` không tăng `version`. Không sửa: việc con không có luồng sửa nào so `version` hay ghi `assignee_id` từ request.
