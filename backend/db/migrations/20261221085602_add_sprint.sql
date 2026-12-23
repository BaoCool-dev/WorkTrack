-- CF-13, UC13, YCCN-21 — Chu kỳ làm việc (Scrumban) bản tối thiểu.
-- R07: mỗi dự án tối đa MỘT chu kỳ đang hoạt động → chỉ mục duy nhất từng phần ux_sprint_one_active,
-- chặn cả khi hai Manager cùng bấm "Kích hoạt" (service kiểm trước, chỉ mục là chốt cuối).
-- status dùng text + CHECK theo quy ước repo (giống project.status), không dùng CREATE TYPE.
-- Không thêm cột vào task: báo cáo theo chu kỳ lọc theo mốc Done (task_move_history) trong khoảng ngày.
-- +goose Up
CREATE TABLE sprint (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id   uuid NOT NULL,
    name         text NOT NULL,
    goal         text,
    start_date   date NOT NULL,
    end_date     date NOT NULL,
    status       text NOT NULL DEFAULT 'planned',
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now(),
    activated_at timestamptz,
    closed_at    timestamptz,
    CONSTRAINT fk_sprint_project FOREIGN KEY (project_id) REFERENCES project (id) ON DELETE CASCADE,
    CONSTRAINT ck_sprint_status CHECK (status IN ('planned', 'active', 'closed')),
    CONSTRAINT ck_sprint_dates CHECK (end_date >= start_date)
);

CREATE INDEX ix_sprint_project ON sprint (project_id, start_date DESC);
CREATE UNIQUE INDEX ux_sprint_one_active ON sprint (project_id) WHERE status = 'active';

-- Nhật ký dự án (YCPCN-15) ghi thao tác chu kỳ → thêm 'sprint' vào danh sách entity_type.
ALTER TABLE activity_log DROP CONSTRAINT ck_activity_log_entity_type;
ALTER TABLE activity_log ADD CONSTRAINT ck_activity_log_entity_type CHECK (entity_type IN (
    'user', 'department', 'job_title', 'skill', 'project', 'project_member',
    'board_column', 'workflow_transition', 'task', 'task_comment', 'label',
    'time_log', 'task_review', 'system_setting', 'sprint'
));

-- +goose Down
-- activity_log chỉ cho thêm (trigger trg_activity_log_append_only) nên không xóa được dòng 'sprint' đã ghi:
-- trả lại danh sách cũ ở dạng NOT VALID — dòng cũ giữ nguyên, dòng mới vẫn bị kiểm.
ALTER TABLE activity_log DROP CONSTRAINT ck_activity_log_entity_type;
ALTER TABLE activity_log ADD CONSTRAINT ck_activity_log_entity_type CHECK (entity_type IN (
    'user', 'department', 'job_title', 'skill', 'project', 'project_member',
    'board_column', 'workflow_transition', 'task', 'task_comment', 'label',
    'time_log', 'task_review', 'system_setting'
)) NOT VALID;
DROP TABLE IF EXISTS sprint;
