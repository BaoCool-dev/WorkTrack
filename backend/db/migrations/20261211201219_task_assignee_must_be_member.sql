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

-- Bước 1: kiểm tra dữ liệu cũ vi phạm (việc giao cho người không còn/không phải
-- thành viên dự án). Có vi phạm thì DỪNG migration, báo danh sách, KHÔNG tự sửa:
--   - tự bổ sung người đó vào project_member sẽ âm thầm cấp lại quyền truy cập
--     dự án cho người mà Manager đã gỡ (lỗ hổng phân quyền);
--   - tự đặt assignee_id = NULL sẽ âm thầm mất thông tin giao việc.
-- Người vận hành xem DETAIL, quyết định từng trường hợp (thêm lại thành viên
-- hoặc đổi/bỏ người nhận việc) rồi chạy lại migration. Goose chạy migration
-- trong transaction nên RAISE EXCEPTION hoàn tác toàn bộ, không để lại nửa chừng.
-- +goose StatementBegin
DO $$
DECLARE
    n          integer;
    violations text;
BEGIN
    SELECT count(*),
           string_agg(
               format(
                   'task_id=%s project_id=%s assignee_id=%s',
                   t.id, t.project_id, t.assignee_id),
               E'\n' ORDER BY t.project_id, t.id)
      INTO n, violations
      FROM task t
     WHERE t.assignee_id IS NOT NULL
       AND NOT EXISTS (
           SELECT 1
             FROM project_member pm
            WHERE pm.project_id = t.project_id
              AND pm.user_id = t.assignee_id);

    IF n > 0 THEN
        RAISE EXCEPTION 'fk_task_assignee_member: % công việc giao cho người không phải thành viên dự án', n
            USING DETAIL = violations,
                  HINT   = 'Thêm lại thành viên vào dự án hoặc đổi/bỏ người nhận việc, rồi chạy lại migration.';
    END IF;
END
$$;
-- +goose StatementEnd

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
-- Gỡ ràng buộc và index. Bước 1 chỉ kiểm tra, không ghi dữ liệu, nên không có gì để hoàn tác.
DROP INDEX IF EXISTS ix_task_project_assignee;
ALTER TABLE task DROP CONSTRAINT IF EXISTS fk_task_assignee_member;
