-- Manager phụ trách dự án phải là thành viên của chính dự án đó
-- (quyết định người dùng chốt 2026-12-12, docs/decisions.md mục A).
--
-- Vì sao FK ghép (id, manager_id) → project_member(project_id, user_id):
--   cặp (dự án, Manager) phải tồn tại trong project_member, CSDL tự giữ toàn vẹn.
-- Vì sao DEFERRABLE INITIALLY DEFERRED:
--   project và project_member tham chiếu lẫn nhau. Khi tạo dự án, dòng project
--   chèn trước rồi mới chèn dòng project_member của Manager — nên chỉ kiểm tra
--   lúc COMMIT. Luồng tạo dự án, seed và fixture đều chèn hai dòng trong CÙNG
--   một transaction.
-- Hệ quả: xóa Manager khỏi project_member (khi vẫn là Manager phụ trách) bị chặn
--   lúc commit; xóa cả dự án vẫn được vì project_member xóa theo CASCADE.
--
-- Dữ liệu cũ vi phạm: migration DỪNG và liệt kê, KHÔNG tự thêm thành viên.

-- +goose Up
-- +goose StatementBegin
DO $$
DECLARE
    n          integer;
    violations text;
BEGIN
    SELECT count(*),
           string_agg(format('project_id=%s manager_id=%s', p.id, p.manager_id),
                      E'\n' ORDER BY p.id)
      INTO n, violations
      FROM project p
     WHERE NOT EXISTS (SELECT 1
                         FROM project_member pm
                        WHERE pm.project_id = p.id
                          AND pm.user_id = p.manager_id);

    IF n > 0 THEN
        RAISE EXCEPTION 'fk_project_manager_member: % dự án có Manager phụ trách không là thành viên dự án', n
            USING DETAIL = violations,
                  HINT = 'Thêm Manager vào project_member của dự án (hoặc đổi Manager phụ trách) rồi chạy lại migration.';
    END IF;
END
$$;
-- +goose StatementEnd

ALTER TABLE project
    ADD CONSTRAINT fk_project_manager_member
    FOREIGN KEY (id, manager_id)
    REFERENCES project_member (project_id, user_id)
    DEFERRABLE INITIALLY DEFERRED;

-- +goose Down
ALTER TABLE project DROP CONSTRAINT IF EXISTS fk_project_manager_member;
