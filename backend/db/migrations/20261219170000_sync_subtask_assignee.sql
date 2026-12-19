-- DUAN-1: việc con chép người nhận của việc cha lúc tạo, nhưng trước đây giao lại việc cha không cập nhật con.
-- Việc con lệch làm người cũ không gỡ được khỏi dự án (fk_task_assignee_member tính cả việc con).
-- Gán lại người nhận của con theo cha; cha không có người nhận thì con cũng để trống.
-- Chạy lại an toàn: chỉ ghi dòng đang lệch, lần sau không còn dòng nào để sửa.
-- Không đổi updated_at: luật khóa log giờ 24 giờ dùng cột này làm mốc Done dự phòng.

-- +goose Up
UPDATE task c
SET assignee_id = p.assignee_id
FROM task p
WHERE p.id = c.parent_task_id
  AND c.assignee_id IS DISTINCT FROM p.assignee_id;

-- +goose Down
-- Không hoàn tác: người nhận cũ của việc con là dữ liệu sai và không được lưu lại.
SELECT 1;
