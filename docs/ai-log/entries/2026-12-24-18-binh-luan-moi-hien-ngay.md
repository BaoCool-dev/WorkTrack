---
title: binh luan moi hien ngay
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-07, UC05
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Lỗi L5: việc có trên 20 bình luận thì gửi xong không thấy bình luận vừa gửi [CF-07][UC05].

## Prompt đã dùng
> Đọc ~/Downloads/prompt-sua-truoc-sus.md và làm đúng theo đó, đủ 7 phần. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt): PHẦN 3. Việc có trên 20 bình luận thì gửi xong phải thấy ngay bình luận vừa gửi.

## Nội dung AI tạo ra
- `CommentsSection`: gửi xong thì nhảy tới trang cuối và cuộn tới bình luận vừa gửi. Danh sách cũ vẫn hiện trong lúc tải, không nháy khung chờ.

## Phần tôi đã sửa / hoàn thiện
Lỗi do AI tìm ra khi rà soát, theo yêu cầu rà soát của tôi. Tôi duyệt kế hoạch sửa. Phần code do AI viết.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|

## Kiểm chứng
- 3 ca mới (20, 31, 45 bình luận): đỏ trước khi sửa, xanh sau khi sửa.
