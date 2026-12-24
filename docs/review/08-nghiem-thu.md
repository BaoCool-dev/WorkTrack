# 08 — Nghiệm thu: Duyệt / Từ chối (CF-09)

## 1. Truy vết

| Cam kết | Use case | Yêu cầu / quy tắc | Quyết định |
|---|---|---|---|
| CF-09: Member đưa sang chờ nghiệm thu; Manager duyệt hoặc từ chối kèm lý do | UC07; UC05 6c | YCCN-26, 27, 38; R12, R18 | Quyết định C ngày 28/11 nhánh `feature/review` (xác định cột theo vị trí, lý do 1–500, FK RESTRICT, bỏ checkbox và hộp thoại của artboard 13) |

## 2. Bản đồ code

| Tầng | File | Nội dung |
|---|---|---|
| Domain | `internal/domain/review.go` | `ReviewDecision`, `TaskReview`, `ReviewTargets(cols)` (tìm 3 cột: chờ nghiệm thu / duyệt / từ chối), `NormalizeReviewReason`, `CanReview` |
| Application | `internal/application/kanban/review.go` | `ReviewService`: `Approve`, `Reject`, `Reviews`, `decide`, `decideLocked`, **gọi lại `Service.moveLocked` của Kanban** |
| Infrastructure | `infrastructure/postgres/review_repo.go`; `db/queries/task_review.sql` | |
| Transport | `transport/httpapi/review_handler.go` | `POST /tasks/{id}/review/approve`, `/review/reject`, `GET /tasks/{id}/reviews` |
| CSDL | `…004725_add_task_review.sql`, `…102034_restrict_task_review_column_fks.sql` | Bảng `task_review`, CHECK lý do, FK cột → RESTRICT |
| Frontend | `features/tasks/components/ReviewSection.tsx`, `RejectReviewDialog.tsx`, `model/review.ts`; toast cảnh báo trong `features/kanban/hooks/useBoardDrag.ts` | |

## 3. Đường đi của request

### 3.1. Member gửi nghiệm thu

Không có endpoint riêng. Member **kéo thẻ** vào cột "Chờ nghiệm thu" bằng `POST /tasks/{id}/move` bình thường (file 05). Cột này thuộc nhóm `in_progress`, nên Member được phép kéo vào.

Còn việc con chưa xong thì frontend hiện **toast cảnh báo** sau khi chuyển (`useBoardDrag`, khoảng dòng 175–200). Server **không chặn** (R18).

### 3.2. Manager Duyệt / Từ chối

`ReviewService.decide`:
1. `view`: việc cha, xem được dự án.
2. `CanReview`: **chỉ Manager phụ trách**. Manager khác, Member, CEO nhận 403; Admin nhận 404.
3. Từ chối thì `NormalizeReviewReason`: bắt buộc, 1–500 ký tự. Kiểm **sau** quyền, để Member gửi lý do rỗng nhận 403 chứ không phải 422.
4. Transaction `decideLocked`:
   - `lockTask` (khóa dự án → việc). `CanReview` lại trên bản đã khóa.
   - `ReviewTargets(cols)`:
     - Cột chờ = cột `in_progress` có **vị trí lớn nhất**.
     - Duyệt → cột `done` **đầu tiên**.
     - Từ chối → cột `in_progress` **đầu tiên**.
     - Bảng có ít hơn 2 cột `in_progress` thì không có bước nghiệm thu.
   - So `version` → 409 nếu lệch.
   - Việc phải **đang ở đúng cột chờ**, nếu không thì `ErrTaskNotInReview`.
   - **`moveLocked`**: dùng lại **toàn bộ luật Kanban** (luật chuyển, version, lịch sử chuyển cột, WIP), đặt thẻ ở đầu cột đích.
   - `InsertReview`: một dòng `task_review` gồm quyết định, lý do, cột đi, cột đến.
   - Ghi thông báo cho người nhận việc và người tạo, trừ người nghiệm thu (`notifyDecision`), **cùng transaction**: từ chối là `review_rejected`, duyệt là `review_approved` (thêm 24/12/2026).
5. Commit, rồi phát `task.moved`.

## 4. Quy tắc nghiệp vụ

| Quy tắc | Cài đặt | Test |
|---|---|---|
| Chỉ Manager phụ trách nghiệm thu | `CanReview` (kiểm 2 lần: trước và sau khóa) | `TestReview_OnlyResponsibleManager_CF09`, `TestReview_ManagerChangedBeforeLock_CF09`, `TestReviewRepo_RoleDecisionTable_DB_CF09` |
| Lý do bắt buộc khi Từ chối, 1–500; Duyệt không có lý do | `NormalizeReviewReason` + CHECK `ck_task_review_reason` | `TestNormalizeReviewReason_CF09`, `TestReviewRepo_CheckConstraints_DB_CF09` |
| Nghiệm thu dùng đúng luật Kanban | `moveLocked` | `TestReview_UsesKanbanTransitionRules_CF09` |
| Bấm Duyệt hai lần không tạo hai biên bản | `version` + kiểm đang ở cột chờ | `TestApprove_DoubleSubmit_CF09` |
| R18: con chưa xong chỉ cảnh báo, không chặn | Không kiểm ở server; toast ở FE | `TestReviewRepo_PendingSubtasksDoNotBlock_DB_CF09` |
| Thông báo lỗi thì rollback cả nghiệm thu | Cùng transaction | `TestReject_NotificationFailureRollsBack_CF09` |
| Vòng đầy đủ: từ chối → sửa → gửi lại → duyệt | | `TestReview_RejectThenResubmitThenApprove_CF09` |
| Xóa cột đã có biên bản bị chặn | FK `RESTRICT` + 409 `COLUMN_HAS_REVIEWS` | migration `…102034` |

> 💡 **Vì sao dùng lại `moveLocked` mà không tự `UPDATE task SET column_id`?**
> Nghiệm thu bản chất là **một lần chuyển cột do Manager làm**. Nếu viết lại thì có hai bộ luật, rất dễ lệch nhau: sửa luật ở Kanban mà quên ở nghiệm thu. Đây là ví dụ đẹp cho nguyên tắc DRY và cho giá trị của tầng domain dùng chung.

## 5. Dữ liệu

```sql
-- Lịch sử nghiệm thu của một dự án
SELECT r.created_at, t.title, u.full_name AS nguoi_nghiem_thu, r.decision, r.reason,
       f.name AS tu_cot, c.name AS den_cot
FROM task_review r
JOIN task t ON t.id = r.task_id
JOIN app_user u ON u.id = r.reviewer_id
JOIN board_column f ON f.id = r.from_column_id
JOIN board_column c ON c.id = r.to_column_id
WHERE r.project_id = (SELECT id FROM project WHERE name = 'Tên dự án của bạn')
ORDER BY r.created_at DESC;

-- Việc đang Done nhưng CHƯA từng có biên bản Duyệt (Manager kéo thẳng vào Done, bỏ qua bước nghiệm thu)
SELECT v.title, v.column_name FROM task_view v
WHERE v.parent_task_id IS NULL AND v.status_group = 'done'
  AND NOT EXISTS (SELECT 1 FROM task_review r WHERE r.task_id = v.id AND r.decision = 'approved');
```

## 6. Đối chiếu thiết kế

| Thiết kế | Code | Đánh giá |
|---|---|---|
| UC07 luồng chính, 4a (lý do), 5a (đã xử lý bởi người khác) | Đúng | ✅ |
| UC07 4b: yêu cầu bổ sung thông tin bằng bình luận, giữ nguyên cột | Dùng bình luận (CF-07); thẻ đứng yên | ✅ |
| **UC07 4a: Từ chối → về "cột liền trước"** | Về **cột `in_progress` đầu tiên** (thường là "In Progress") | ⚠️ Với 5 cột mặc định, cột liền trước "Chờ nghiệm thu" chính là "In Progress", nên kết quả như nhau. Khác nhau khi Manager thêm cột. 👉 Sửa câu chữ UC07 cho khớp code |
| **Xác định cột chờ nghiệm thu** | Theo **vị trí** (cột cuối nhóm `in_progress`), không có cờ riêng | ⚠️ Manager thêm cột sau "Chờ nghiệm thu" trong nhóm `in_progress` thì cột nghiệm thu đổi theo (báo cáo gộp bước 12, mục f). Cách chắc hơn: migration thêm `board_column.is_review boolean` (file 12, công thức 2) |
| R12: vào nhóm done mới ghi mốc hoàn thành; kéo ngược thì xóa mốc | Không có cột `completed_at`. Mốc **suy ra** từ lần vào done gần nhất trong `task_move_history`. Rời done thì `CheckLogWindow` và báo cáo bỏ qua | ⚠️ Cùng hiệu quả; sửa R12 trong quyển |
| Bảng 4.25 `comment varchar(1000)`, `reviewed_at` | `reason` (≤ 500), `created_at`; thêm `from_column_id`, `to_column_id`, `project_id` | ⚠️ Đổi tên, thêm cột để truy vết |
| UC05 6c: cảnh báo **trước**, chuyển **nếu Nhân viên xác nhận** | Chuyển luôn, cảnh báo **sau** bằng toast (có nút Hoàn tác) | ⚠️ Lệch artboard 13 và câu chữ UC05. Quyết định C 28/11 giữ thao tác một bước. 👉 Chọn: sửa UC05 6c, hoặc thêm hộp xác nhận trong `useBoardDrag` (chỉ frontend) |
| Hộp Từ chối của artboard 13 có checkbox "trả về và thông báo" | Bỏ checkbox (server luôn trả về và luôn báo) | ⚠️ Đúng logic; nêu trong phần "khác biệt với bản thiết kế giao diện" |
| Chỉ Manager chuyển sang nhóm hoàn thành | Đúng. Nhưng Manager **cũng kéo thẳng** vào Done được (luật mặc định Manager đi mọi cặp cột), **không** tạo biên bản | ⚠️ Câu SQL thứ hai ở mục 5 tìm được các việc này. Ảnh hưởng tỷ lệ làm lại (file 09). 👉 Hoặc chấp nhận và giải thích, hoặc bỏ luật Manager `* → done` trừ từ cột chờ |

## 7. Tự kiểm tra

- 🔎 Đọc `ReviewTargets`. Với bảng 5 cột mặc định, xác định 3 cột trả về. Thêm thử cột "Kiểm thử" (in_progress) **sau** "Chờ nghiệm thu" rồi xác định lại. Bạn sẽ thấy cột chờ nghiệm thu đổi thành "Kiểm thử".
- 🔎 Chạy test:
  ```bash
  cd backend && go test ./internal/application/kanban -run 'Review|Approve|Reject' -v
  ```
- 🔎 Kịch bản đầy đủ trên giao diện, theo `manual-test-guide.md` §4.7:
  1. Member kéo vào Chờ nghiệm thu.
  2. Manager Từ chối với lý do. Member thấy thông báo và lý do.
  3. Member sửa, gửi lại. Manager Duyệt.
  4. Mở tab Lịch sử nghiệm thu.
- 🔎 Chạy câu SQL thứ hai ở mục 5. Nếu có dòng, quyết định cách xử lý.

## 8. Câu hỏi phản biện

💬 **Manager bấm Duyệt hai lần liên tiếp (mạng chậm, bấm đúp) thì sao?**
Lần hai nhận 409. Có hai lý do: `version` đã tăng, và việc đã không còn ở cột chờ. Xem `TestApprove_DoubleSubmit_CF09`.

💬 **Từ chối một việc mà người nhận đang đủ WIP thì sao?**
Không bị chặn, vì đi từ cột chờ (in_progress) về In Progress (in_progress) là **cùng nhóm**, không "vào" WIP mới. Xem `TestReview_WIPFullDoesNotBlock_CF09`.

💬 **Vì sao lưu cả `from_column_id`, `to_column_id` trong biên bản?**
Để truy vết được biên bản kể cả khi cột bị đổi tên. FK `RESTRICT` giữ cột không bị xóa mất. Tỷ lệ làm lại tính từ bảng này (file 09).

## Checklist

- [ ] Giải thích `ReviewTargets` với 2 cấu hình bảng khác nhau
- [ ] Giải thích vì sao nghiệm thu gọi lại `moveLocked`
- [ ] Chạy kịch bản từ chối → duyệt
- [ ] Quyết định: thêm cờ `is_review` cho cột, hay giữ cách theo vị trí và ghi rõ trong quyển
- [ ] Quyết định: Manager kéo thẳng vào Done có được không
- [ ] Sửa UC07 4a, UC05 6c, R12, Bảng 4.25 trong quyển
