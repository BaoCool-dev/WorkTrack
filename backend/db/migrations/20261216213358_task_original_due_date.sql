-- GV8 (b): giữ dấu vết hạn gốc để báo cáo "Đúng hạn theo hạn gốc" và đếm số lần gia hạn.
--   original_due_date: hạn chót đặt LẦN ĐẦU, không đổi về sau (gia hạn hay bỏ hạn đều giữ nguyên).
--   extension_count  : số lần gia hạn (hạn mới muộn hơn hoặc bỏ hạn — domain.IsDeadlineExtension).
-- Dữ liệu cũ: không có lịch sử hạn, nên backfill hạn gốc = hạn hiện tại và số lần gia hạn = 0.
-- task_view liệt kê cột tường minh nên không cần dựng lại view.

-- +goose Up
ALTER TABLE task
    ADD COLUMN original_due_date date,
    ADD COLUMN extension_count   integer NOT NULL DEFAULT 0 CHECK (extension_count >= 0);

UPDATE task SET original_due_date = due_date WHERE due_date IS NOT NULL;

-- +goose Down
ALTER TABLE task
    DROP COLUMN extension_count,
    DROP COLUMN original_due_date;
