-- CF-12, UC16 — Cấu hình Trợ lý AI do Admin/CEO sửa trên giao diện.
-- +goose Up

-- Bảng MỘT dòng (id = 1). model, timeout_seconds NULL = chưa ai chỉnh, dùng giá trị ban đầu từ biến môi trường.
-- Danh sách model KHÔNG đặt CHECK ở đây vì hay đổi — kiểm ở domain.AIModels. API key không lưu trong CSDL.
CREATE TABLE ai_setting (
    id              smallint PRIMARY KEY,
    enabled         boolean NOT NULL DEFAULT true,
    model           text,
    timeout_seconds integer,
    updated_by      uuid,
    updated_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fk_ai_setting_updated_by FOREIGN KEY (updated_by) REFERENCES app_user (id) ON DELETE SET NULL,
    CONSTRAINT ck_ai_setting_single_row CHECK (id = 1),
    CONSTRAINT ck_ai_setting_timeout_seconds CHECK (timeout_seconds BETWEEN 5 AND 29)
);

INSERT INTO ai_setting (id) VALUES (1);

-- +goose Down
DROP TABLE IF EXISTS ai_setting;
