-- Nhật ký thao tác (YCPCN-15): chỉ INSERT và đọc; trigger ở CSDL chặn UPDATE/DELETE.

-- name: InsertActivityLog :one
INSERT INTO activity_log (actor_id, action, entity_type, entity_id, project_id, detail)
VALUES (@actor_id, @action, @entity_type, @entity_id, sqlc.narg('project_id')::uuid, @detail)
RETURNING id;

-- name: ListActivityLogByEntity :many
SELECT id, actor_id, action, entity_type, entity_id, project_id, detail, created_at
FROM activity_log
WHERE entity_type = @entity_type AND entity_id = @entity_id
ORDER BY created_at, id;

-- name: ListActivityLogByProject :many
-- Mới nhất trước; kèm tên người thao tác để hiển thị.
SELECT l.id, l.actor_id, u.full_name AS actor_name, l.action, l.entity_type, l.entity_id,
       l.detail, l.created_at
FROM activity_log l
JOIN app_user u ON u.id = l.actor_id
WHERE l.project_id = @project_id
ORDER BY l.created_at DESC, l.id DESC
LIMIT @page_limit OFFSET @page_offset;

-- name: CountActivityLogByProject :one
SELECT count(*) FROM activity_log WHERE project_id = @project_id;
