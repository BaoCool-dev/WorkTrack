-- +goose Up
-- T2 (CF-07, CF-09): thêm loại thông báo review_approved, để người nhận việc biết việc đã được
-- nghiệm thu. Chỉ nới ràng buộc loại, không đổi cột và không đụng dữ liệu đang có.
ALTER TABLE notification
    DROP CONSTRAINT ck_notification_type,
    ADD CONSTRAINT ck_notification_type
        CHECK (type IN ('task_assigned', 'task_commented', 'review_rejected', 'review_approved'));

-- +goose Down
-- Phải xóa thông báo loại mới trước, nếu không ràng buộc cũ không tạo lại được và bản web cũ
-- không biết hiện loại này. Chỉ mất dòng trong chuông: kết quả nghiệm thu vẫn nằm ở task_review.
DELETE FROM notification WHERE type = 'review_approved';
ALTER TABLE notification
    DROP CONSTRAINT ck_notification_type,
    ADD CONSTRAINT ck_notification_type
        CHECK (type IN ('task_assigned', 'task_commented', 'review_rejected'));
