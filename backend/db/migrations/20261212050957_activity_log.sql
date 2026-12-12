-- Nhật ký thao tác activity_log (YCPCN-15, quyết định người dùng chốt 2026-12-12,
-- docs/decisions.md): mọi thao tác ghi dữ liệu chính đều để lại một dòng log
-- để truy vết khi có vấn đề.
--
-- - Ghi trong CÙNG transaction với thao tác chính: thao tác rollback thì log
--   cũng mất, thao tác commit thì chắc chắn có log.
-- - Chỉ thêm, không sửa/xóa: trigger chặn UPDATE và DELETE (kể cả TRUNCATE).
-- - actor_id ON DELETE RESTRICT: không xóa được người đã có log (giữ dấu vết).
-- - project_id ON DELETE SET NULL: xóa dự án vẫn giữ log. Đây là cập nhật do
--   FK tự sinh, nên trigger chặn UPDATE cho phép đúng trường hợp duy nhất này:
--   chỉ project_id đổi từ có giá trị sang NULL, mọi cột khác giữ nguyên.
-- - entity_type và action theo danh sách cố định (CHECK); danh sách này khớp
--   với hằng số trong backend/internal/application/activity/ports.go.
--
-- Không đổi dữ liệu có sẵn: chỉ tạo bảng mới.

-- +goose Up
CREATE TABLE activity_log (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id    uuid NOT NULL
                CONSTRAINT fk_activity_log_actor REFERENCES app_user (id) ON DELETE RESTRICT,
    action      text NOT NULL,
    entity_type text NOT NULL,
    entity_id   uuid NOT NULL,
    project_id  uuid NULL
                CONSTRAINT fk_activity_log_project REFERENCES project (id) ON DELETE SET NULL,
    detail      text NOT NULL DEFAULT '',
    created_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ck_activity_log_action CHECK (action IN (
        'create', 'update', 'delete', 'move', 'assign',
        'approve', 'reject', 'add_member', 'remove_member', 'lock', 'unlock', 'attach', 'detach', 'reorder'
    )),
    CONSTRAINT ck_activity_log_entity_type CHECK (entity_type IN (
        'user', 'department', 'job_title', 'skill', 'project', 'project_member',
        'board_column', 'workflow_transition', 'task', 'task_comment', 'label',
        'time_log', 'task_review', 'system_setting'
    ))
);

CREATE INDEX ix_activity_log_project_created ON activity_log (project_id, created_at);
CREATE INDEX ix_activity_log_entity_created  ON activity_log (entity_type, entity_id, created_at);
CREATE INDEX ix_activity_log_actor_created   ON activity_log (actor_id, created_at);

-- +goose StatementBegin
CREATE FUNCTION fn_activity_log_append_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    -- Ngoại lệ duy nhất: FK ON DELETE SET NULL khi xóa dự án.
    -- Lồng IF để không chạm OLD/NEW khi là TRUNCATE (trigger mức câu lệnh).
    IF TG_OP = 'UPDATE' THEN
        IF OLD.project_id IS NOT NULL AND NEW.project_id IS NULL
           AND NEW.id = OLD.id AND NEW.actor_id = OLD.actor_id
           AND NEW.action = OLD.action AND NEW.entity_type = OLD.entity_type
           AND NEW.entity_id = OLD.entity_id AND NEW.detail = OLD.detail
           AND NEW.created_at = OLD.created_at THEN
            RETURN NEW;
        END IF;
    END IF;
    RAISE EXCEPTION 'activity_log chỉ cho phép thêm (%)', TG_OP
        USING ERRCODE = 'check_violation', CONSTRAINT = 'ck_activity_log_append_only';
END;
$$;
-- +goose StatementEnd

CREATE TRIGGER trg_activity_log_append_only
    BEFORE UPDATE OR DELETE ON activity_log
    FOR EACH ROW EXECUTE FUNCTION fn_activity_log_append_only();

CREATE TRIGGER trg_activity_log_no_truncate
    BEFORE TRUNCATE ON activity_log
    FOR EACH STATEMENT EXECUTE FUNCTION fn_activity_log_append_only();

-- +goose Down
DROP TRIGGER trg_activity_log_no_truncate ON activity_log;
DROP TRIGGER trg_activity_log_append_only ON activity_log;
DROP FUNCTION fn_activity_log_append_only();
DROP TABLE activity_log;
