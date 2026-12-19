# Xác minh — kanban-viec

Đường dẫn test tính từ `.ai-log/chot-be/20261219-2328/wt/backend/`. Các mục mức Trung bình trong file gốc không thuộc phạm vi vòng 2, em chưa xác minh.

| Mã | Kết luận | Lý do | Test (đường dẫn, ĐỎ/XANH) | Mức sau kiểm |
|---|---|---|---|---|
| KANBAN-1 | XÁC NHẬN, trùng DUAN-1 | Cùng nguyên nhân, cùng chỗ sửa; chỉ đếm một lần ở DUAN-1 | xem DUAN-1 — **ĐỎ** | Cao |
| KANBAN-2 | XÁC NHẬN | `BoardRole` trả luật manager khi `actorID == managerID` mà không xét vai trò (`backend/internal/domain/kanban.go:41-43`), service không chặn bù. Test dùng CSDL thật: người đã thành Member kéo được việc của người khác sang Done. Trái CLAUDE.md §5.5. Đổi vai trò khi còn phụ trách dự án chỉ được nhắc, không bị chặn (`docs/decisions.md:110`) nên kịch bản xảy ra được | `internal/infrastructure/postgres/zz_chot_DUAN_test.go` `TestChot_KANBAN2_PhuTrachBiHaVaiTro` — **ĐỎ** | Cao (điều kiện hẹp) |
