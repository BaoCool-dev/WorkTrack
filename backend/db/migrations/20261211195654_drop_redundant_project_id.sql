-- +goose Up
-- Chuẩn hóa 3NF (quyết định người dùng chốt 2026-12-12, docs/decisions.md):
-- time_log, task_review, task_move_history, notification đều có task_id, mà task.project_id
-- đã xác định dự án → project_id ở 4 bảng này là phụ thuộc bắc cầu (id → task_id → project_id),
-- dễ lệch với task. Bỏ cột; lọc theo dự án bằng JOIN task.
-- Xóa dự án vẫn dọn sạch 4 bảng qua chuỗi CASCADE project → task → (bảng con).

ALTER TABLE time_log DROP CONSTRAINT fk_time_log_project;
DROP INDEX ix_time_log_project;
ALTER TABLE time_log DROP COLUMN project_id;

ALTER TABLE task_review DROP CONSTRAINT fk_task_review_project;
DROP INDEX ix_task_review_project;
ALTER TABLE task_review DROP COLUMN project_id;

-- task_move_history chưa từng có index theo project_id.
ALTER TABLE task_move_history DROP CONSTRAINT fk_task_move_history_project;
ALTER TABLE task_move_history DROP COLUMN project_id;

ALTER TABLE notification DROP CONSTRAINT fk_notification_project;
DROP INDEX ix_notification_project;
ALTER TABLE notification DROP COLUMN project_id;

-- +goose Down
-- Thêm lại cột, backfill từ task.project_id rồi mới đặt NOT NULL + FK + index như cũ.

ALTER TABLE notification ADD COLUMN project_id uuid;
UPDATE notification x SET project_id = t.project_id FROM task t WHERE t.id = x.task_id;
ALTER TABLE notification ALTER COLUMN project_id SET NOT NULL;
ALTER TABLE notification ADD CONSTRAINT fk_notification_project
    FOREIGN KEY (project_id) REFERENCES project (id) ON DELETE CASCADE;
CREATE INDEX ix_notification_project ON notification (project_id);

ALTER TABLE task_move_history ADD COLUMN project_id uuid;
UPDATE task_move_history x SET project_id = t.project_id FROM task t WHERE t.id = x.task_id;
ALTER TABLE task_move_history ALTER COLUMN project_id SET NOT NULL;
ALTER TABLE task_move_history ADD CONSTRAINT fk_task_move_history_project
    FOREIGN KEY (project_id) REFERENCES project (id) ON DELETE CASCADE;

ALTER TABLE task_review ADD COLUMN project_id uuid;
UPDATE task_review x SET project_id = t.project_id FROM task t WHERE t.id = x.task_id;
ALTER TABLE task_review ALTER COLUMN project_id SET NOT NULL;
ALTER TABLE task_review ADD CONSTRAINT fk_task_review_project
    FOREIGN KEY (project_id) REFERENCES project (id) ON DELETE CASCADE;
CREATE INDEX ix_task_review_project ON task_review (project_id);

ALTER TABLE time_log ADD COLUMN project_id uuid;
UPDATE time_log x SET project_id = t.project_id FROM task t WHERE t.id = x.task_id;
ALTER TABLE time_log ALTER COLUMN project_id SET NOT NULL;
ALTER TABLE time_log ADD CONSTRAINT fk_time_log_project
    FOREIGN KEY (project_id) REFERENCES project (id) ON DELETE CASCADE;
CREATE INDEX ix_time_log_project ON time_log (project_id);
