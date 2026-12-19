-- name: GetAISetting :one
-- CF-12: cấu hình Trợ lý AI (bảng một dòng). model, timeout_seconds NULL = dùng giá trị từ biến môi trường.
SELECT enabled, model, timeout_seconds, updated_at FROM ai_setting WHERE id = 1;

-- name: UpdateAISetting :execrows
UPDATE ai_setting
SET enabled = @enabled, model = @model, timeout_seconds = @timeout_seconds,
    updated_by = @updated_by, updated_at = now()
WHERE id = 1;
