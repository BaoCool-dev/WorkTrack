# Rà validation và hộp xác nhận — ghi chú cho các vai trò khác (16/12/2026)

Nguyên tắc đã chốt: `nguyen-tac-giao-dien.md`, mục "Validation và hộp xác nhận (chốt 16/12/2026)". Admin làm trên nhánh `fix/validation-admin`. Manager, Member và CEO làm sau, và phải hỏi anh trước.

## Cần anh quyết

| Vai trò | Màn | Tình huống | Các lựa chọn | Đề xuất |
| --- | --- | --- | --- | --- |
| Admin | Cấu hình › Story Point | Câu giới thiệu của trang ghi "đổi hệ số chỉ áp dụng cho công việc đặt Story Point sau đó". Câu trong hộp xác nhận (theo yêu cầu C2) lại ghi "Giờ ước tính của mọi công việc và báo cáo sẽ tính lại theo số mới". Backend lưu số phút ước tính trên từng công việc, nên đổi hệ số không tự tính lại việc cũ. Hai câu đang nói ngược nhau | (a) Giữ nghĩa "chỉ áp dụng cho việc đặt SP sau đó", sửa câu hộp xác nhận; (b) Giữ câu hộp xác nhận, thêm bước tính lại giờ ước tính cho việc cũ ở backend | (a): khớp với code hiện có và không đụng dữ liệu cũ. Hiện code đang giữ cả hai câu, chờ anh chốt |
| Admin | Nhân sự › Sửa nhân sự | Khi đổi vai trò, cần biết lúc nào là "hạ quyền" để tô nút xác nhận màu đỏ. Code tạm xếp Admin 3 > Manager 2 > Member 1 = CEO 1, nên Manager sang CEO được tính là hạ quyền | (a) Giữ thứ bậc này; (b) Tách CEO thành bậc riêng, không tô đỏ khi đổi sang hoặc từ CEO; (c) Bỏ tô màu, mọi lần đổi vai trò đều dùng nút thường | (a): CEO chỉ được xem, không có quyền ghi, nên đổi Manager sang CEO là mất quyền tạo dự án và giao việc |
