---
title: trang thai rong can dong
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-07, CF-08
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Câu hướng dẫn trong trạng thái rỗng không rớt lẻ một chữ xuống dòng cuối; thấy rõ nhất ở việc con, bình luận [CF-07] và giờ làm [CF-08].

## Prompt đã dùng
> Đọc docs/review/ke-hoach-sua-giao-dien.md và làm đúng theo đó, đủ 13 phần, chế độ tự chạy. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt): Phần 5. Trạng thái rỗng (`shared/ui/EmptyState.tsx`).

## Nội dung AI tạo ra
- `EmptyState.tsx`: nới câu mô tả từ khoảng 230px lên 350px, thêm `text-balance` cho tiêu đề và mô tả.
- `docs/design/design-system.md` §7: sửa giới hạn bề ngang cho khớp plan.

## Phần tôi đã sửa / hoàn thiện
Lỗi do AI tìm ra khi rà soát, theo yêu cầu rà soát của tôi. Tôi duyệt kế hoạch sửa. Phần code do AI viết.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Không ghi nhận | | | |

## Kiểm chứng
- Chrome thật 1366×768 và 1920×1080: đọc từng dòng chữ ở 4 trạng thái rỗng (việc con, bình luận, giờ làm trong khung hẹp 357px, chu kỳ dự án), dòng cuối đều có từ 8 chữ trở lên. Đã xem ảnh.
- `vitest run src/shared` đạt.
