-- CF-10, CF-11 — dữ liệu thô cho báo cáo. Công thức tính nằm ở domain/report.go (test KPI 3),
-- SQL chỉ lấy dòng: CHỈ công việc gốc (parent_task_id IS NULL, CLAUDE.md §5.8),
-- giờ thực tế = giờ cha + giờ con (task_view.actual_minutes, §5.7).

-- name: ListProjectReportTasks :many
-- Công việc gốc của một dự án.
--   done_at  : lần gần nhất chuyển TỪ ngoài nhóm done VÀO nhóm done (cùng luật với LastDoneAt của CF-08);
--              việc đang Done mà không có lịch sử (dữ liệu cũ) → updated_at.
--   reviewed / rejected : đã nghiệm thu / từng bị từ chối ít nhất một lần (CF-09) — cho tỷ lệ làm lại.
SELECT v.id, v.project_id, v.title, v.assignee_id, v.assignee_name, v.status_group,
       v.story_point, v.estimated_minutes, v.actual_minutes, v.due_date,
       CASE WHEN v.status_group = 'done' THEN COALESCE(d.done_at, v.updated_at) END::timestamptz AS done_at,
       EXISTS (SELECT 1 FROM task_review r WHERE r.task_id = v.id) AS reviewed,
       EXISTS (SELECT 1 FROM task_review r WHERE r.task_id = v.id AND r.decision = 'rejected') AS rejected,
       t.original_due_date, t.extension_count
FROM task_view v
JOIN task t ON t.id = v.id
LEFT JOIN LATERAL (
    SELECT max(h.moved_at) AS done_at
    FROM task_move_history h
    JOIN board_column c ON c.id = h.to_column_id
    LEFT JOIN board_column f ON f.id = h.from_column_id
    WHERE h.task_id = v.id AND c.status_group = 'done'
      AND f.status_group IS DISTINCT FROM 'done'
) d ON true
WHERE v.project_id = @project_id AND v.parent_task_id IS NULL
ORDER BY v.created_at, v.id;

-- name: ListCompanyReportTasks :many
-- Công việc gốc của mọi dự án — Dashboard CEO (chỉ đọc). Cùng cột với ListProjectReportTasks.
SELECT v.id, v.project_id, v.title, v.assignee_id, v.assignee_name, v.status_group,
       v.story_point, v.estimated_minutes, v.actual_minutes, v.due_date,
       CASE WHEN v.status_group = 'done' THEN COALESCE(d.done_at, v.updated_at) END::timestamptz AS done_at,
       EXISTS (SELECT 1 FROM task_review r WHERE r.task_id = v.id) AS reviewed,
       EXISTS (SELECT 1 FROM task_review r WHERE r.task_id = v.id AND r.decision = 'rejected') AS rejected,
       t.original_due_date, t.extension_count
FROM task_view v
JOIN task t ON t.id = v.id
LEFT JOIN LATERAL (
    SELECT max(h.moved_at) AS done_at
    FROM task_move_history h
    JOIN board_column c ON c.id = h.to_column_id
    LEFT JOIN board_column f ON f.id = h.from_column_id
    WHERE h.task_id = v.id AND c.status_group = 'done'
      AND f.status_group IS DISTINCT FROM 'done'
) d ON true
WHERE v.parent_task_id IS NULL
ORDER BY v.project_id, v.created_at, v.id;

-- name: ListProjectLogShares :many
-- GV7 (b): phút mỗi người đã ghi trên từng công việc gốc của dự án (giờ ghi trên con cộng về cha)
-- — dữ liệu cho "SP được ghi nhận". Công thức chia nằm ở domain.CreditStoryPoints.
SELECT COALESCE(t.parent_task_id, t.id)::uuid AS root_task_id, l.user_id,
       u.full_name AS user_name, sum(l.minutes)::integer AS minutes
FROM time_log l
JOIN task t ON t.id = l.task_id
JOIN app_user u ON u.id = l.user_id
WHERE t.project_id = @project_id
GROUP BY 1, 2, 3;

-- name: ListReportProjects :many
-- Danh sách dự án cho Dashboard CEO, kèm tên Manager phụ trách.
SELECT p.id, p.name, p.status, u.full_name AS manager_name, p.end_date
FROM project p
JOIN app_user u ON u.id = p.manager_id
ORDER BY lower(p.name), p.id;

-- name: SumUserMinutesBetween :one
-- Tổng phút người dùng đã ghi trong khoảng ngày làm việc [from, to] — khối "Giờ của tôi tuần này".
SELECT COALESCE(sum(minutes), 0)::integer AS minutes
FROM time_log
WHERE user_id = @user_id AND work_date BETWEEN @from_date AND @to_date;
