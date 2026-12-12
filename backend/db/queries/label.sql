-- Nhãn dùng chung toàn công ty: project_id IS NULL (Admin/CEO quản lý qua /labels).
-- Nhãn riêng dự án: project_id = dự án (Manager phụ trách quản lý qua /projects/{id}/labels).

-- name: ListLabels :many
SELECT l.id, l.name,
       (SELECT count(*) FROM task_label tl WHERE tl.label_id = l.id) AS task_count
FROM label l
WHERE l.project_id IS NULL
ORDER BY lower(l.name), l.id;

-- name: CreateLabel :one
INSERT INTO label (name) VALUES (@name) RETURNING id;

-- name: UpdateLabel :execrows
UPDATE label SET name = @name WHERE id = @id AND project_id IS NULL;

-- name: DeleteLabel :execrows
DELETE FROM label WHERE id = @id AND project_id IS NULL;

-- name: ListProjectLabels :many
-- Nhãn khả dụng cho một dự án: nhãn chung + nhãn riêng của chính dự án đó.
SELECT l.id, l.name, l.project_id,
       (SELECT count(*) FROM task_label tl WHERE tl.label_id = l.id) AS task_count
FROM label l
WHERE l.project_id IS NULL OR l.project_id = @project_id::uuid
ORDER BY (l.project_id IS NULL), lower(l.name), l.id;

-- name: CreateProjectLabel :one
INSERT INTO label (name, project_id) VALUES (@name, @project_id::uuid) RETURNING id;

-- name: UpdateProjectLabel :execrows
UPDATE label SET name = @name WHERE id = @id AND project_id = @project_id::uuid;

-- name: DeleteProjectLabel :execrows
DELETE FROM label WHERE id = @id AND project_id = @project_id::uuid;

-- name: UpsertSeedLabel :one
-- Seed chỉ tạo nhãn chung; conflict target khớp index uq_label_scope_name.
INSERT INTO label (name) VALUES (@name)
ON CONFLICT ((COALESCE(project_id, '00000000-0000-0000-0000-000000000000'::uuid)), (lower(name)))
DO UPDATE SET name = EXCLUDED.name
RETURNING id;
