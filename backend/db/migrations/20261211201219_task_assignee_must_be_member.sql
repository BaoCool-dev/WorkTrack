-- Chặn người nhận việc ngoài dự án ngay ở CSDL (quyết định người dùng chốt
-- 2026-12-12, docs/decisions.md). Trước đây chỉ có kiểm tra ở tầng ứng dụng
-- (task.Service.checkAssignee); ràng buộc này là lớp bảo vệ thứ hai.
--
-- FK ghép task(project_id, assignee_id) -> project_member(project_id, user_id):
--   * assignee_id NULL thì không kiểm (MATCH SIMPLE mặc định bỏ qua khi có cột NULL).
--   * ON DELETE RESTRICT: không gỡ được thành viên còn đang nhận việc trong dự án;
--     ứng dụng ánh xạ lỗi này sang domain.ErrProjectMemberHasTasks (HTTP 409).
--   * fk_task_assignee (assignee_id -> app_user) giữ nguyên.

-- +goose Up

-- Bước 1: xử lý dữ liệu cũ vi phạm (việc giao cho người không còn/không phải
-- thành viên dự án). Chọn cách BỔ SUNG người đó vào project_member thay vì đặt
-- assignee_id = NULL, vì:
--   - giữ nguyên lịch sử giao việc, giờ đã log và số liệu báo cáo hiệu suất;
--   - không âm thầm "mồ côi" công việc đang làm;
--   - Manager vẫn có thể chuyển việc rồi gỡ người đó theo luồng bình thường.
-- Trên CSDL dev ngày 2026-12-12 truy vấn kiểm tra trả về 0 dòng vi phạm;
-- câu lệnh vẫn giữ để migration an toàn trên mọi bản dữ liệu.
INSERT INTO project_member (project_id, user_id)
SELECT DISTINCT t.project_id, t.assignee_id
FROM task t
WHERE t.assignee_id IS NOT NULL
  AND NOT EXISTS (
      SELECT 1
      FROM project_member pm
      WHERE pm.project_id = t.project_id
        AND pm.user_id = t.assignee_id
  )
ON CONFLICT DO NOTHING;

-- Bước 2: thêm FK ghép.
ALTER TABLE task
    ADD CONSTRAINT fk_task_assignee_member
    FOREIGN KEY (project_id, assignee_id)
    REFERENCES project_member (project_id, user_id)
    ON DELETE RESTRICT;

-- Index phía tham chiếu để việc gỡ thành viên (kiểm RESTRICT) không quét cả bảng task.
CREATE INDEX ix_task_project_assignee
    ON task (project_id, assignee_id)
    WHERE assignee_id IS NOT NULL;

-- +goose Down
-- Gỡ ràng buộc và index. Các dòng project_member đã bổ sung ở bước 1 KHÔNG
-- hoàn tác: không phân biệt được với thành viên thêm hợp lệ, và giữ lại thì
-- không làm hỏng dữ liệu.
DROP INDEX IF EXISTS ix_task_project_assignee;
ALTER TABLE task DROP CONSTRAINT IF EXISTS fk_task_assignee_member;
