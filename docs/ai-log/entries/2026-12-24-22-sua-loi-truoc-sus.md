---
title: sua loi truoc sus
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-04, CF-06, UC05
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Sửa ba lỗi do chính nhánh này gây ra, tìm được khi thử trên Chrome và khi chạy code-review [CF-04][CF-06][UC05].

## Prompt đã dùng
> Đọc ~/Downloads/prompt-sua-truoc-sus.md và làm đúng theo đó, đủ 7 phần. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt): PHẦN 7. Chạy skill code-review trên diff so với origin/release/v1, sửa lỗi thật do nhánh này gây ra. Thử trên Chrome với 2 tài khoản.

## Nội dung AI tạo ra
- `TaskFormDialog`: cụm nút của hộp xung đột và của form có key riêng.
- `taskConflict`, `TaskConflictNotice`: việc vừa hoàn thành thì báo rõ trường nào không đổi được nữa; form khóa ô theo bản mới hơn.
- `useGuide`, `KanbanBoard`: đóng panel chữ không còn làm mất lượt tự chạy "Xem từng bước".

## Phần tôi đã sửa / hoàn thiện
Lỗi do AI tìm ra khi rà soát, theo yêu cầu rà soát của tôi. Tôi duyệt kế hoạch sửa. Phần code do AI viết.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Bấm "Tải dữ liệu mới" thì form lưu luôn, người dùng không kịp kiểm lại | React dùng lại phần tử của nút đó làm nút Lưu (submit) giữa lúc bấm; jsdom không mô phỏng nên test vẫn xanh | Thử trên Chrome thật | Đặt key riêng, thêm test hai nút không chung phần tử |
| Việc vừa hoàn thành trong lúc đang sửa hạn hay Story Point thì lưu mãi không được | Form giữ trạng thái khóa của lúc mở | code-review | Coi là xung đột, nêu trường bị khóa |
| Dự án mới: bấm "Đã hiểu" lúc bảng trống thì tour không bao giờ tự chạy, trái với chú thích trong code | Panel chữ và tour dùng chung một khóa; test cũ ghi nhận đúng hành vi sai này | code-review | Tách khóa, sửa lại câu kiểm của test cũ và thêm ca vào lại bảng |

## Kiểm chứng
- Các ca mới đỏ trước khi sửa, xanh sau khi sửa. `tsc`, `eslint` sạch.
- Chrome thật, stack worktrack-e2e, Manager và Member: nhận việc giữa lúc sửa, cùng sửa mô tả, việc có trên 30 bình luận đều đúng.
