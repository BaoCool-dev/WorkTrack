-- Nhãn riêng theo dự án (quyết định người dùng chốt 2026-12-12, docs/decisions.md).
--
-- label.project_id NULL  = nhãn dùng chung toàn công ty (Admin/CEO quản lý).
-- label.project_id có giá trị = nhãn riêng của dự án đó (Manager phụ trách quản lý);
-- xóa dự án thì nhãn riêng của nó mất theo (ON DELETE CASCADE).
--
-- Tên nhãn duy nhất THEO PHẠM VI: hai dự án khác nhau được có nhãn cùng tên,
-- nhưng trong cùng một phạm vi (chung, hoặc cùng một dự án) không trùng tên
-- (không phân biệt hoa thường). COALESCE về uuid toàn 0 để các nhãn chung
-- (project_id NULL) vẫn so trùng với nhau — NULL trong unique index thì không.
--
-- Trigger trên task_label: chỉ cho gắn nhãn chung hoặc nhãn cùng dự án với
-- công việc. Sai thì RAISE check_violation với CONSTRAINT
-- ck_task_label_same_project để ứng dụng ánh xạ thành lỗi domain (422),
-- không thành 500.
--
-- Không đổi dữ liệu: không UPDATE/INSERT/DELETE; nhãn hiện có giữ
-- project_id NULL = nhãn chung, nên mọi task_label hiện có vẫn hợp lệ.

-- +goose Up
ALTER TABLE label
    ADD COLUMN project_id uuid NULL
    CONSTRAINT fk_label_project REFERENCES project (id) ON DELETE CASCADE;

DROP INDEX uq_label_name;
CREATE UNIQUE INDEX uq_label_scope_name
    ON label ((COALESCE(project_id, '00000000-0000-0000-0000-000000000000'::uuid)), (lower(name)));

CREATE INDEX ix_label_project ON label (project_id);

-- +goose StatementBegin
CREATE FUNCTION fn_task_label_same_project() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    label_project uuid;
    task_project  uuid;
BEGIN
    SELECT l.project_id INTO label_project FROM label l WHERE l.id = NEW.label_id;
    -- Nhãn chung (hoặc nhãn không tồn tại: để FK fk_task_label_label báo lỗi).
    IF label_project IS NULL THEN
        RETURN NEW;
    END IF;
    SELECT t.project_id INTO task_project FROM task t WHERE t.id = NEW.task_id;
    IF task_project IS DISTINCT FROM label_project THEN
        RAISE EXCEPTION 'label % belongs to another project than task %', NEW.label_id, NEW.task_id
            USING ERRCODE = 'check_violation', CONSTRAINT = 'ck_task_label_same_project';
    END IF;
    RETURN NEW;
END;
$$;
-- +goose StatementEnd

CREATE TRIGGER trg_task_label_same_project
    BEFORE INSERT OR UPDATE ON task_label
    FOR EACH ROW EXECUTE FUNCTION fn_task_label_same_project();

-- +goose Down
DROP TRIGGER trg_task_label_same_project ON task_label;
DROP FUNCTION fn_task_label_same_project();
DROP INDEX ix_label_project;
DROP INDEX uq_label_scope_name;
-- Lưu ý: Down xóa luôn nhãn riêng (cột project_id) và thất bại ở bước tạo lại
-- uq_label_name nếu hai phạm vi có nhãn trùng tên.
ALTER TABLE label DROP COLUMN project_id;
CREATE UNIQUE INDEX uq_label_name ON label (lower(name));
