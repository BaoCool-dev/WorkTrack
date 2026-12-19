# Xác minh — thong-bao-ai

Đường dẫn test tính từ `.ai-log/chot-be/20261219-2328/wt/backend/`. Các mục mức Trung bình trong file gốc không thuộc phạm vi vòng 2, em chưa xác minh.

| Mã | Kết luận | Lý do | Test (đường dẫn, ĐỎ/XANH) | Mức sau kiểm |
|---|---|---|---|---|
| TBAI-1 | XÁC NHẬN, hạ mức | Người tạo đã bị gỡ, không còn xem được dự án, vẫn đọc được nội dung bình luận mới và lý do từ chối mới. Em hạ mức vì chỉ xảy ra với Manager cũ đã bàn giao rồi bị gỡ, mỗi thông báo tối đa 200 ký tự, người xem là nhân viên nội bộ; `docs/decisions.md:219` cũng coi việc lộ qua thông báo cũ là mức thấp | `internal/infrastructure/postgres/zz_chot_TBAI1_test.go` (2 ca: bình luận, từ chối nghiệm thu) — **ĐỎ** | Trung bình |
