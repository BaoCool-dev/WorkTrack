-- +goose Up
-- CF-12: nhật ký mỗi lần gọi Trợ lý AI (CLAUDE.md §5.9) — loại việc, model, thời gian phản hồi, thành công/lỗi.
-- Không lưu prompt hay kết quả: chỉ số liệu đo, tránh giữ dữ liệu nghiệp vụ ở chỗ thứ hai.
CREATE TABLE ai_usage_log (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid NOT NULL,
    project_id  uuid,
    task_kind   text NOT NULL,
    model       text NOT NULL,
    duration_ms integer NOT NULL,
    success     boolean NOT NULL,
    error_code  text,
    created_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fk_ai_usage_log_user FOREIGN KEY (user_id) REFERENCES app_user (id) ON DELETE RESTRICT,
    CONSTRAINT fk_ai_usage_log_project FOREIGN KEY (project_id) REFERENCES project (id) ON DELETE SET NULL,
    CONSTRAINT ck_ai_usage_log_task_kind CHECK (task_kind IN ('decompose', 'suggest_assignees')),
    CONSTRAINT ck_ai_usage_log_duration CHECK (duration_ms >= 0),
    CONSTRAINT ck_ai_usage_log_error CHECK (success OR error_code IS NOT NULL)
);

CREATE INDEX ix_ai_usage_log_user_created ON ai_usage_log (user_id, created_at);
CREATE INDEX ix_ai_usage_log_created ON ai_usage_log (created_at);

-- +goose Down
DROP TABLE IF EXISTS ai_usage_log;
