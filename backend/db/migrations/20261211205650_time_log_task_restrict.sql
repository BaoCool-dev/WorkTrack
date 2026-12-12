-- time_log.task_id đổi ON DELETE CASCADE sang RESTRICT (lỗi A8, quyết định
-- người dùng chốt 2026-12-12, docs/decisions.md): xóa một công việc KHÔNG được
-- kéo theo xóa giờ đã log, vì đó là dữ liệu bảng công.
--
-- Hệ quả: CSDL từ chối xóa task (và mọi cascade dẫn tới task: xóa project,
-- xóa việc cha) khi task đó còn time_log. Ứng dụng kiểm tra trước và trả lỗi
-- 409 TASK_HAS_TIME_LOGS; ràng buộc này là lưới an toàn cuối cùng.
--
-- Không đổi dữ liệu: chỉ thay hành vi ON DELETE của FK, mọi dòng hiện có vẫn
-- thỏa FK như trước.

-- +goose Up
ALTER TABLE time_log DROP CONSTRAINT fk_time_log_task;
ALTER TABLE time_log
    ADD CONSTRAINT fk_time_log_task
    FOREIGN KEY (task_id) REFERENCES task (id) ON DELETE RESTRICT;

-- +goose Down
ALTER TABLE time_log DROP CONSTRAINT fk_time_log_task;
ALTER TABLE time_log
    ADD CONSTRAINT fk_time_log_task
    FOREIGN KEY (task_id) REFERENCES task (id) ON DELETE CASCADE;
