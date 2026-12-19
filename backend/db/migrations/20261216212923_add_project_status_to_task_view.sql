-- +goose Up
-- K1 (quyết định 16/12): DTO công việc mang trạng thái dự án để giao diện báo trước
-- "dự án đã đóng" ở Công việc của tôi và chi tiết công việc. Backend vẫn chặn thật (H5, H6).
-- CREATE OR REPLACE chỉ cho thêm cột ở CUỐI view, nên project_status nằm sau subtask_done_count.
CREATE OR REPLACE VIEW task_view AS
SELECT t.id, t.project_id, p.name AS project_name,
       t.column_id, c.name AS column_name, c.status_group, c.position AS column_position,
       t.parent_task_id, t.title, t.description, t.story_point, t.estimated_minutes,
       t.assignee_id, COALESCE(a.full_name, '') AS assignee_name,
       t.due_date, t.position, t.created_by, cb.full_name AS created_by_name,
       t.created_at, t.updated_at, t.version,
       COALESCE(own.minutes, 0)::integer AS logged_minutes,
       (COALESCE(own.minutes, 0) + COALESCE(sub.minutes, 0))::integer AS actual_minutes,
       COALESCE(sub.total, 0)::integer AS subtask_count,
       COALESCE(sub.done, 0)::integer AS subtask_done_count,
       p.status AS project_status
FROM task t
JOIN project p ON p.id = t.project_id
JOIN board_column c ON c.id = t.column_id
LEFT JOIN app_user a ON a.id = t.assignee_id
JOIN app_user cb ON cb.id = t.created_by
LEFT JOIN LATERAL (
    SELECT sum(l.minutes) AS minutes FROM time_log l WHERE l.task_id = t.id
) own ON true
LEFT JOIN LATERAL (
    SELECT count(*) AS total,
           count(*) FILTER (WHERE sc.status_group = 'done') AS done,
           (SELECT sum(l.minutes) FROM time_log l JOIN task s2 ON s2.id = l.task_id
            WHERE s2.parent_task_id = t.id) AS minutes
    FROM task s
    JOIN board_column sc ON sc.id = s.column_id
    WHERE s.parent_task_id = t.id
) sub ON true;

-- +goose Down
-- Bỏ cột cuối thì phải DROP rồi CREATE lại view như bản 20261127114535.
DROP VIEW task_view;
CREATE VIEW task_view AS
SELECT t.id, t.project_id, p.name AS project_name,
       t.column_id, c.name AS column_name, c.status_group, c.position AS column_position,
       t.parent_task_id, t.title, t.description, t.story_point, t.estimated_minutes,
       t.assignee_id, COALESCE(a.full_name, '') AS assignee_name,
       t.due_date, t.position, t.created_by, cb.full_name AS created_by_name,
       t.created_at, t.updated_at, t.version,
       COALESCE(own.minutes, 0)::integer AS logged_minutes,
       (COALESCE(own.minutes, 0) + COALESCE(sub.minutes, 0))::integer AS actual_minutes,
       COALESCE(sub.total, 0)::integer AS subtask_count,
       COALESCE(sub.done, 0)::integer AS subtask_done_count
FROM task t
JOIN project p ON p.id = t.project_id
JOIN board_column c ON c.id = t.column_id
LEFT JOIN app_user a ON a.id = t.assignee_id
JOIN app_user cb ON cb.id = t.created_by
LEFT JOIN LATERAL (
    SELECT sum(l.minutes) AS minutes FROM time_log l WHERE l.task_id = t.id
) own ON true
LEFT JOIN LATERAL (
    SELECT count(*) AS total,
           count(*) FILTER (WHERE sc.status_group = 'done') AS done,
           (SELECT sum(l.minutes) FROM time_log l JOIN task s2 ON s2.id = l.task_id
            WHERE s2.parent_task_id = t.id) AS minutes
    FROM task s
    JOIN board_column sc ON sc.id = s.column_id
    WHERE s.parent_task_id = t.id
) sub ON true;
