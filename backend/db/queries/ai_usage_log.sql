-- name: InsertAIUsageLog :exec
-- CF-12: mỗi lần gọi Trợ lý AI ghi một dòng, kể cả khi lỗi/timeout (CLAUDE.md §5.9).
INSERT INTO ai_usage_log (user_id, project_id, task_kind, model, duration_ms, success, error_code)
VALUES (@user_id, sqlc.narg(project_id), @task_kind, @model, @duration_ms, @success, sqlc.narg(error_code));

-- name: ListAssigneeCandidates :many
-- CF-12: ứng viên nhận việc cho gợi ý nhân sự — thành viên dự án là Manager/Member chưa bị khóa.
-- Kèm tải hiện tại: số công việc CHA đang ở nhóm in_progress (cách đếm WIP, CLAUDE.md §5.6)
-- và tổng phút đã ghi trong khoảng ngày [from_date, to_date] (tuần hiện tại).
-- Không lấy email/điện thoại: dữ liệu này dùng để dựng prompt.
SELECT u.id, u.full_name, r.code AS role_code,
       (SELECT count(*) FROM task t
          JOIN board_column c ON c.id = t.column_id
         WHERE t.assignee_id = u.id AND t.parent_task_id IS NULL
           AND c.status_group = 'in_progress')::integer AS active_tasks,
       (SELECT COALESCE(sum(tl.minutes), 0) FROM time_log tl
         WHERE tl.user_id = u.id
           AND tl.work_date BETWEEN @from_date::date AND @to_date::date)::integer AS week_minutes,
       -- GV10 (b): thêm số việc CHA ở nhóm todo và tổng Story Point việc CHA chưa Done
       -- để domain.RankCandidates trừ điểm tải.
       (SELECT count(*) FROM task t
          JOIN board_column c ON c.id = t.column_id
         WHERE t.assignee_id = u.id AND t.parent_task_id IS NULL
           AND c.status_group = 'todo')::integer AS todo_tasks,
       (SELECT COALESCE(sum(t.story_point), 0) FROM task t
          JOIN board_column c ON c.id = t.column_id
         WHERE t.assignee_id = u.id AND t.parent_task_id IS NULL
           AND c.status_group <> 'done')::integer AS open_story_points
FROM project_member pm
JOIN app_user u ON u.id = pm.user_id
JOIN role r ON r.id = u.role_id
WHERE pm.project_id = @project_id
  AND r.code IN ('manager', 'member')
  AND u.status <> 'disabled'
ORDER BY lower(u.full_name), u.id;
