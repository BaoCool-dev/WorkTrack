-- CF-13, UC13: chu kỳ làm việc của dự án.

-- name: CreateSprint :one
INSERT INTO sprint (project_id, name, goal, start_date, end_date)
VALUES (@project_id, @name, sqlc.narg('goal'), @start_date, @end_date)
RETURNING *;

-- name: ListSprintsByProject :many
SELECT * FROM sprint
WHERE project_id = @project_id
ORDER BY start_date DESC, created_at DESC, id;

-- name: GetSprint :one
-- Lọc theo cả project_id: sprint_id của dự án khác coi như không tồn tại (404).
SELECT * FROM sprint WHERE id = @id AND project_id = @project_id;

-- name: GetSprintForUpdate :one
-- Khóa dòng chu kỳ trong transaction kích hoạt/kết thúc: hai lần bấm cùng lúc chạy tuần tự.
SELECT * FROM sprint WHERE id = @id AND project_id = @project_id FOR UPDATE;

-- name: HasActiveSprint :one
SELECT EXISTS (SELECT 1 FROM sprint WHERE project_id = @project_id AND status = 'active');

-- name: SetSprintStatus :one
-- Ghi trạng thái do domain.Sprint đã kiểm (planned → active → closed).
UPDATE sprint
SET status = @status, activated_at = sqlc.narg('activated_at'), closed_at = sqlc.narg('closed_at'), updated_at = now()
WHERE id = @id AND project_id = @project_id
RETURNING *;
