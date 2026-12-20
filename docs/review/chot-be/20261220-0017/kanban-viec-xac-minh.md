# Xác minh miền kanban-viec (lượt 20261220-0017)

Vòng 1 không có dòng Nghiêm trọng, Cao hay Chưa chắc, nên không có dòng nào phải xác minh. 

## Kiểm thêm: chạy song song quanh bản sửa DUAN-1 → ĐẠT (không phải lỗi)

Vòng 1 kết luận "không deadlock" chỉ từ thứ tự khóa, nên em viết test `TestChot_SongSong_DongBoViecCon` trong worktree (`internal/infrastructure/postgres/zz_chot_songsong_test.go`, tag `integration`, PostgreSQL thật, `-race`). Mỗi lần chạy 60 vòng, mỗi vòng 5 thao tác cùng lúc: giao lại việc cha, tạo việc con, chuyển việc con, ghi giờ, gỡ thành viên cũ. Bản cuối chạy 3 lần đều ĐẠT:
- không deadlock, không lỗi CSDL lộ ra;
- sau mỗi vòng không có việc con nào lệch người nhận với việc cha;
- người cũ luôn gỡ được (55/60 ngay trong lúc chạy song song, 5/60 còn lại gỡ được ngay sau đó).

Giới hạn: ghi giờ hầu như luôn đến sau bước giao lại nên bị từ chối đúng luật (nhiều nhất 1/60 thành công mỗi lần chạy); cặp "ghi giờ xen giữa lúc giao lại" được phủ ít.
