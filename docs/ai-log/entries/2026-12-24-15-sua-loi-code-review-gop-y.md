---
title: sua loi code review gop y
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-04, CF-07, CF-08, UC05, UC07
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Sửa 5 lỗi mà skill `code-review` tìm ra trên chính nhánh này [CF-04][CF-07][CF-08][UC05][UC07].

## Prompt đã dùng
> Đọc docs/review/ke-hoach-sua-giao-dien.md và làm đúng theo đó, đủ 13 phần, chế độ tự chạy. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt): Phần 12. Chạy skill `code-review` trên diff, sửa lỗi tìm được.

## Nội dung AI tạo ra
- Log giờ việc con: việc con đã xong quá 24 giờ thì ẩn nút đồng hồ ở đúng dòng đó; hộp Log giờ báo ngay khi chọn việc con đã khóa, không mất dữ liệu đã nhập.
- Tour lần đầu ở Kanban: bảng chưa có việc thì mở panel chữ, không chạy tour cụt; đang mở bảng thông báo thì không tô sáng đè lên.
- `useGuideTour`: bấm chạy lại khi lượt trước còn đang tải thì chỉ lượt mới nhất được mở.
- Thông báo bình luận: mở chi tiết ở trang bình luận mới nhất.

## Phần tôi đã sửa / hoàn thiện
Lỗi do AI tìm ra khi rà soát, theo yêu cầu rà soát của tôi. Tôi duyệt kế hoạch sửa. Phần code do AI viết.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Nút đồng hồ vẫn hiện ở việc con đã khóa log giờ | Chỉ hỏi khóa của việc cha, trong khi server kiểm cả việc con lẫn việc cha | `code-review`, đối chiếu `checkWindows` ở timelog/service.go | Hỏi thêm khóa của từng việc con đã xong |
| Bảng trống của Manager chạy tour một bước rồi ghi đã xem | Chỉ xét trường hợp không còn bước nào | `code-review` | Bảng chưa có việc thì mở panel chữ, chưa ghi khóa |
| Tour có thể đè lên bảng thông báo, dù chú thích ghi là đã tính | Bảng thông báo không có role dialog | `code-review` | Đánh dấu `data-floating-panel` và kiểm cả hai |
| Hai tour có thể chạy cùng lúc khi mạng chậm | Không phân biệt lượt chạy cũ và mới | `code-review` | Đếm lượt chạy |
| Việc trên 20 bình luận: bấm thông báo không thấy bình luận mới | Bỏ trích đoạn nhưng chi tiết luôn mở trang 1 | `code-review` | Mở trang cuối khi đến từ thông báo bình luận |

## Kiểm chứng
- 6 ca test mới: đỏ với mã cũ, xanh sau khi sửa. `vitest run` cho tasks, kanban, notifications, shared: 411/411.
- Chrome thật, Member, 1366×768 và 1920×1080: việc con xong 3 ngày trước không có nút đồng hồ; chọn nó trong hộp Log giờ thì báo lỗi và khóa nút gửi; bấm thông báo bình luận thấy bình luận mới nhất.
