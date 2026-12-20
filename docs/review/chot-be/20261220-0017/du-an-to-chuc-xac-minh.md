# Xác minh miền du-an-to-chuc (lượt 20261220-0017)

Vòng 1 không có dòng Nghiêm trọng, Cao hay Chưa chắc, nên không có dòng nào phải xác minh. DUAN-5, DUAN-6 là Trung bình, mới đọc code, chưa có test. Việc gỡ người cũ khi chạy song song được kiểm trong `kanban-viec-xac-minh.md`.

Bổ sung cho DUAN-5 (em đọc code, chưa tái hiện): `SendPasswordReset` mới thêm cũng khóa tài khoản đích trước rồi mới ghi nhật ký (cần khóa hàng người thao tác), nên có cùng kiểu đua với `lockTarget`. Hậu quả như DUAN-5: một bên nhận 500 và hoàn tác, bấm lại là được.
