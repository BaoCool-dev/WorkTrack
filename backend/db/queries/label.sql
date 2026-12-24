-- Nhãn dùng chung toàn công ty: project_id IS NULL (Admin/CEO quản lý qua /labels).
-- Nhãn riêng dự án: project_id = dự án (Manager phụ trách quản lý qua /projects/{id}/labels).

-- name: ListLabels :many
-- task_count đếm theo @visible_to: NULL = mọi dự án (Admin, CEO quản lý danh mục nên cần đúng số
-- đang chặn xóa); có giá trị = chỉ dự án người đó là thành viên hoặc phụ trách.
-- Vì sao: đếm toàn công ty sẽ lộ quy mô công việc của dự án người xem không được vào.
SELECT l.id, l.name, l.created_at,
       (SELECT count(*)
        FROM task_label tl
        JOIN task t ON t.id = tl.task_id
        JOIN project p ON p.id = t.project_id
        WHERE tl.label_id = l.id
          AND (sqlc.narg(visible_to)::uuid IS NULL
               OR p.manager_id = sqlc.narg(visible_to)::uuid
               OR EXISTS (SELECT 1 FROM project_member pm
                          WHERE pm.project_id = p.id AND pm.user_id = sqlc.narg(visible_to)::uuid))
       ) AS task_count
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
-- task_count chỉ đếm công việc của dự án này (nhãn chung dùng ở nhiều dự án; người xem
-- dự án này không được biết số công việc ở dự án khác).
SELECT l.id, l.name, l.project_id, l.created_at,
       (SELECT count(*) FROM task_label tl JOIN task t ON t.id = tl.task_id
        WHERE tl.label_id = l.id AND t.project_id = @project_id::uuid) AS task_count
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
