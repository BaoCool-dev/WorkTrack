-- workflow_transition.role tham chiếu bảng role (quyết định người dùng chốt
-- 2026-12-12, docs/decisions.md mục A): danh sách vai trò chỉ nằm ở bảng role.
--
-- Giữ nguyên cột text + FK tới role(code) (không đổi sang role_id) để không
-- phải sửa truy vấn và dữ liệu hiện có.
--
-- CHECK ck_workflow_transition_role vẫn giữ: nó KHÔNG phải danh sách vai trò,
-- mà là luật nghiệp vụ "chỉ Manager và Member được kéo thẻ trên Kanban"
-- (Admin, CEO không kéo thẻ). FK lo "vai trò có tồn tại", CHECK lo "vai trò
-- nào được kéo thẻ".
--
-- Không đổi dữ liệu: mọi dòng hiện có đều là 'manager'/'member' (CHECK đảm bảo),
-- cả hai đều có trong role(code).

-- +goose Up
ALTER TABLE workflow_transition
    ADD CONSTRAINT fk_workflow_transition_role
    FOREIGN KEY (role) REFERENCES role (code);

COMMENT ON CONSTRAINT ck_workflow_transition_role ON workflow_transition IS
    'Luật nghiệp vụ: chỉ manager và member được kéo thẻ. Danh sách vai trò nằm ở bảng role (fk_workflow_transition_role).';

-- +goose Down
COMMENT ON CONSTRAINT ck_workflow_transition_role ON workflow_transition IS NULL;
ALTER TABLE workflow_transition DROP CONSTRAINT IF EXISTS fk_workflow_transition_role;
