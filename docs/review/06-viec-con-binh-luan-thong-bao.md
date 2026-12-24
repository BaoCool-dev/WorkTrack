# 06 — Công việc con, bình luận, thông báo (CF-07)

## 1. Truy vết

| Cam kết | Use case | Yêu cầu / quy tắc | Quyết định |
|---|---|---|---|
| CF-07: công việc con một cấp do Member tự tạo, bình luận, thông báo trong hệ thống | UC05 nhánh E (5c, 5d, 6d); UC14 | YCCN-06, 32, 46, 47; R16, R19; D14, D15 | Quyết định C ngày 27/11 nhánh `feature/subtasks` |

## 2. Bản đồ code

| Tầng | File | Nội dung |
|---|---|---|
| Domain | `internal/domain/collab.go` | `CheckSubtaskActor`, `CheckSubtaskParent`, `NormalizeComment` (1–2000 ký tự), `CanComment`, `NotificationType` (`task_assigned`, `task_commented`, `review_rejected`, `review_approved`), `NotificationRecipients` (bỏ trùng, bỏ người thao tác), `AssignmentRecipient`, `NotificationExcerpt` (200 ký tự) |
| Application | `internal/application/subtask/service.go` | `List`, `Create`, `Move` (**không qua luật chuyển**), `Delete`, `lockChildAndCheck`, `lockTask` |
| Application | `internal/application/comment/service.go` | `List`, `Create` (+ ghi thông báo trong cùng transaction), `currentAssignee` |
| Application | `internal/application/notification/service.go` | `List`, `UnreadCount`, `MarkRead`, `MarkAllRead` (chỉ của chính mình) |
| Infrastructure | `infrastructure/postgres/collab_repo.go`; `db/queries/subtask.sql`, `comment.sql`, `notification.sql` | |
| Transport | `transport/httpapi/collab_handler.go` | `/tasks/{id}/subtasks`, `/subtasks/{id}/move`, `/subtasks/{id}` (DELETE), `/tasks/{id}/comments`, `/me/notifications…` |
| CSDL | `…014848_add_subtask_comment_notification.sql`, `…065443_add_notification_fk_indexes.sql` | Trigger `trg_task_one_level`, bảng `task_comment`, `notification` |
| Frontend | `features/tasks/components/SubtasksSection.tsx`, `CommentsSection.tsx`; `features/notifications/` (`NotificationBell`, hỏi lại mỗi 30 giây) | |

## 3. Đường đi của request

### 3.1. Tạo việc con (`POST /tasks/{parentId}/subtasks`)

1. `view`: kiểm quyền xem dự án.
2. `CheckSubtaskParent`: cha phải là việc gốc.
3. `CheckSubtaskActor`: Manager phụ trách, hoặc **người nhận của việc cha**.
4. Chuẩn hóa tiêu đề và mô tả (dùng chung luật với việc cha).
5. Transaction:
   - **Khóa dự án, rồi khóa việc cha.** Kiểm lại người nhận trên bản đã khóa, vì Manager có thể vừa giao lại cha cho người khác.
   - `FirstTodoColumn`.
   - Chèn con: `parent_task_id = cha`, `assignee_id = người nhận của cha`, **không có SP**.
6. CSDL tự chặn lần nữa: trigger `fn_task_one_level` báo lỗi nếu cha đã là con, hoặc nếu một việc đã có con lại bị biến thành con.

### 3.2. Chuyển cột việc con (`POST /subtasks/{id}/move`)

- Đi sang **bất kỳ cột nào**, kể cả Done, **không** qua `workflow_transition` (UC05 6d, D14).
- Có ghi `task_move_history`.
- Không phát sự kiện WebSocket, vì con không nằm trên bảng.

### 3.3. Bình luận (`POST /tasks/{id}/comments`)

1. Ai xem được dự án thì **đọc** được.
2. Chỉ Manager/Member (`CanComment`) **viết** được. CEO và Admin chỉ đọc.
3. Transaction: chèn bình luận + chèn thông báo `task_commented`.
   - Người nhận thông báo: người nhận việc + người tạo việc, bỏ trùng, bỏ người viết.
   - Với việc con, "người nhận" là người nhận hiện tại của **việc cha**.

### 3.4. Thông báo

- Ghi **cùng transaction** với thay đổi gây ra nó. Không có thông báo nào cho một thay đổi bị rollback.
- Chuông hỏi `/me/notifications/unread-count` **mỗi 30 giây** (polling, không qua WebSocket; quyết định C 27/11).

## 4. Quy tắc nghiệp vụ

| Quy tắc | Cài đặt | Test |
|---|---|---|
| R16 con chỉ 1 cấp | `CheckSubtaskParent` + trigger `trg_task_one_level` (2 lớp) | `TestCheckSubtaskParent_CF07`, `tc_constraints_integration_test.go` |
| SP chỉ ở cha | CHECK `ck_task_story_point_parent_only` | `tc_constraints_integration_test.go` |
| R19 chỉ người nhận cha tạo con; con giao cho chính người đó | `CheckSubtaskActor` + `st.Create(locked…)` | `TestCheckSubtaskActor_CF07`, `TestSubtaskPermissionFollowsParent_CF07` |
| Con tự do chuyển cột, không qua luật | `subtask.Service.Move` | `TestMove_CF07`, `TestMoveHistory_CF07` |
| Con không lên bảng Kanban | `kanban.Service.view` | `TestMove_SubtaskNotOnBoard_CF04` |
| Bình luận 1–2000 ký tự, đếm theo ký tự Unicode | `NormalizeComment` (`utf8.RuneCountInString`), FE `Array.from` | `TestNormalizeComment_CF07`, `TestCollabAPI_CommentWithHTMLRoundTrip_CF07` |
| Thông báo cho đúng người | `NotificationRecipients`, `AssignmentRecipient` | `TestNotificationRecipients_CF07`, `TestCommentOnSubtaskNotifiesParentAssignee_CF07` |
| Chỉ đọc/đánh dấu thông báo của chính mình | `notification.Service` lọc theo `actor.UserID` | `TestCollabAPI_Notifications_CF07` |

> 💡 **Vì sao cần trigger khi đã kiểm ở Go?**
> CHECK của PostgreSQL chỉ nhìn được **dòng đang ghi**, không nhìn được dòng cha. Muốn CSDL tự bảo vệ luật "một cấp" kể cả khi ai đó chèn thẳng bằng SQL thì phải dùng trigger. Đây là đúng tinh thần Bảng 4.3: "phòng cả trường hợp dữ liệu bị sửa trực tiếp".

## 5. Dữ liệu

```sql
-- Con của một việc cha, kèm giờ đã log và trạng thái (YCCN-46)
SELECT c.title, col.name AS cot, col.status_group, u.full_name AS nguoi_nhan,
       COALESCE((SELECT sum(minutes) FROM time_log l WHERE l.task_id = c.id), 0) / 60.0 AS gio
FROM task c
JOIN board_column col ON col.id = c.column_id
LEFT JOIN app_user u ON u.id = c.assignee_id
WHERE c.parent_task_id = '<parent-id>' ORDER BY c.created_at;

-- Kiểm tra bất biến "một cấp": phải trả 0 dòng
SELECT c.id FROM task c JOIN task p ON p.id = c.parent_task_id WHERE p.parent_task_id IS NOT NULL;

-- Thông báo chưa đọc theo người
SELECT u.full_name, n.type, count(*) FROM notification n JOIN app_user u ON u.id = n.user_id
WHERE n.read_at IS NULL GROUP BY 1, 2 ORDER BY 1;
```

## 6. Đối chiếu thiết kế

| Thiết kế | Code | Đánh giá |
|---|---|---|
| D14, R16, R19 | Đúng; còn chặt hơn nhờ trigger | ✅ |
| UC05 6d: con không qua luật chuyển | Đúng | ✅ |
| YCCN-46: Manager xem con kèm giờ và trạng thái | `SubtasksSection` trong chi tiết việc cha; log của con hiện ở phần Log time của cha | ✅ |
| **YCCN-47: bình luận và nhắc tên (@mention) thành viên** | Bình luận có; **nhắc tên chưa có** | ❌ Ghi "chưa cài đặt nhắc tên". Hoặc bổ sung: tách `@Tên` trong `Create`, khớp thành viên dự án, thêm loại thông báo `task_mentioned` (cần migration sửa CHECK `ck_notification_type`, xem file 12 công thức 3) |
| Bảng 4.26 `content`, `posted_at`, `edited_at` (sửa bình luận) | `body`, `created_at`; không sửa/xóa bình luận | ⚠️ Sửa tên cột trong quyển; "không sửa" là quyết định giữ dấu vết |
| UC14: gửi **email** với sự kiện quan trọng | Chỉ thông báo trong hệ thống | ⚠️ / ❌ Bản cam kết CF-07 chỉ ghi "thông báo trong hệ thống". Sửa UC14 |
| UC14, YCCN-48: thông báo đẩy tức thời | Chuông polling 30 giây; WebSocket chỉ cho bảng Kanban | ⚠️ Nêu đánh đổi |
| Bảng 4.34 `notification.recipient_id`, `is_read` | `user_id`, `read_at` (null = chưa đọc, lại biết **lúc nào** đọc) | ⚠️ Đổi tên trong quyển |
| **Bảng 4.27: `time_log.task_id` ON DELETE RESTRICT ("không bao giờ mất dữ liệu bảng công")** | `ON DELETE CASCADE`. **Xóa việc con = xóa luôn giờ đã log của con** | ❌ **Rủi ro dữ liệu.** Xem mục 7 |
| Xóa việc con sau khi việc cha đã nghiệm thu | Vẫn xóa được (quyết định C 27/11: không khóa con sau nghiệm thu) | ⚠️ Kết hợp với dòng trên: xóa con của việc đã Done thì **làm đổi giờ thực tế** của việc đã chốt báo cáo |

## 7. Lỗ hổng: xóa việc con làm mất giờ đã log

### Chuyện xảy ra

```text
1. Member log 3 giờ vào việc con C (cha P).
2. Báo cáo: P có giờ thực tế = giờ của P + 3 giờ.
3. Member (hoặc Manager) xóa C  →  DELETE FROM task WHERE id = C
4. FK fk_time_log_task ON DELETE CASCADE  →  3 giờ log biến mất, không dấu vết.
5. Báo cáo P giảm 3 giờ; KPI 2 (không có việc Done thiếu giờ) có thể bị vi phạm sau khi đã đạt.
```

Bình luận và thông báo của C cũng bị xóa theo (CASCADE). Riêng việc mất bình luận thì chấp nhận được.

### Cách sửa ít đụng chạm nhất (đề xuất)

Không cần đổi thiết kế CSDL lớn, chỉ thêm **một luật ở application** và **một migration nhỏ**:

1. `domain/errors.go`: thêm `ErrSubtaskHasTimeLogs`. `httpapi/errors.go`: ánh xạ 409 `SUBTASK_HAS_TIME_LOGS`, *"Việc con đã có giờ ghi nhận, không thể xóa. Hãy chuyển sang cột Done hoặc xóa từng dòng giờ trước"*.
2. `application/subtask/service.go` `Delete`: sau `lockChildAndCheck`, đếm `time_log` của con. Lớn hơn 0 thì trả lỗi trên.
3. Migration mới (lớp bảo vệ ở CSDL, theo đúng Bảng 4.27):
   ```sql
   -- +goose Up
   ALTER TABLE time_log DROP CONSTRAINT fk_time_log_task;
   ALTER TABLE time_log ADD CONSTRAINT fk_time_log_task
       FOREIGN KEY (task_id) REFERENCES task (id) ON DELETE RESTRICT;
   -- +goose Down
   ALTER TABLE time_log DROP CONSTRAINT fk_time_log_task;
   ALTER TABLE time_log ADD CONSTRAINT fk_time_log_task
       FOREIGN KEY (task_id) REFERENCES task (id) ON DELETE CASCADE;
   ```
   Lưu ý: hiện **không có** endpoint xóa dự án hay xóa việc cha, nên RESTRICT không chặn chức năng nào đang dùng.
4. Test: thêm ca "xóa con có log → 409, log còn nguyên" vào `subtask/service_test.go` và một test integration.

Nếu không kịp làm, hãy ghi trong quyển phần hạn chế: *"Xóa việc con xóa kèm giờ đã ghi; người dùng được cảnh báo trước khi xóa"*. Đồng thời thêm câu cảnh báo vào hàng xác nhận "Xóa" ở `SubtasksSection`.

## 8. Tự kiểm tra

- 🔎 Đọc trigger `fn_task_one_level` trong migration `…014848`. Thử trong psql (trong transaction rồi rollback):
  ```sql
  BEGIN;
  -- lấy một việc con có sẵn làm "cha" → trigger phải báo lỗi ck_task_one_level
  INSERT INTO task (project_id, column_id, parent_task_id, title, created_by)
  SELECT c.project_id, c.column_id, c.id, 'thử cháu', c.created_by FROM task c WHERE c.parent_task_id IS NOT NULL LIMIT 1;
  ROLLBACK;
  ```
- 🔎 Chạy test:
  ```bash
  cd backend && go test ./internal/application/subtask ./internal/application/comment ./internal/domain -run 'CF07' -v
  ```
- 🔎 Tái hiện mục 7 trên dữ liệu thử:
  - Tạo con, log 1 giờ, xem báo cáo dự án.
  - Xóa con, xem lại báo cáo.
  - Ghi lại số liệu trước/sau làm bằng chứng cho quyết định của bạn.
- 🔎 Đăng nhập CEO, mở một việc. Thấy danh sách bình luận nhưng không có ô nhập. Gọi `POST /comments` bằng `curl` phải nhận 403.

## 9. Câu hỏi phản biện

💬 **Vì sao giới hạn con một cấp?**
Quyển D14 và R16 đã giải thích: cây vô hạn làm vỡ cách tính năng suất. Story Point chỉ ở việc cha, việc con là cách Member tự chia nhỏ việc của mình, không phải đơn vị đo.

💬 **Quyền tạo con đi theo người nhận của cha. Cha giao lại cho người khác thì các con cũ ra sao?**
Người nhận mới quản luôn các con (`CheckSubtaskActor` đọc người nhận **hiện tại** của cha). `assignee_id` của mọi việc con, kể cả con đã Done, cũng đổi theo người nhận mới trong cùng transaction (`syncSubtasks`). Giờ đã ghi vẫn thuộc người cũ, vì `time_log` lưu theo người ghi.

💬 **Vì sao thông báo không đẩy qua WebSocket?**
WebSocket hiện tổ chức theo "phòng dự án". Thông báo lại theo **người**, nên cần thêm phòng theo người dùng. Polling 30 giây đơn giản và đủ cho quy mô SME. Đánh đổi: thông báo trễ tối đa 30 giây.

## Checklist

- [ ] Giải thích 2 lớp bảo vệ "một cấp" (Go + trigger)
- [ ] Tái hiện lỗ hổng mục 7 và quyết định: sửa, hay ghi hạn chế
- [ ] Quyết định YCCN-47 (nhắc tên): bổ sung, hay ghi "chưa cài đặt"
- [ ] Sửa UC14 bỏ "gửi email" (nếu không làm)
- [ ] Sửa Bảng 4.26, 4.34 theo tên cột thật
