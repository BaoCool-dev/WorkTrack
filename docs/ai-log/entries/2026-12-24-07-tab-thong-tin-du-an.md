---
title: tab thong tin du an
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-03
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Tab Thông tin dự án dùng hết bề ngang và nút "Sửa thông tin" nằm đúng chỗ của nó [CF-03].

## Prompt đã dùng
> Đọc docs/review/ke-hoach-sua-giao-dien.md và làm đúng theo đó, đủ 13 phần, chế độ tự chạy. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt): Phần 4. Tab Thông tin dự án (`ProjectDetail.tsx`).

## Nội dung AI tạo ra
- `ProjectDetail.tsx`: bỏ nút "Sửa thông tin" khỏi đầu trang chung, đặt ở góc phải khung thông tin; quyền giữ nguyên (Manager phụ trách, kể cả dự án đã đóng).
- `InfoPanel`: khung trên trải hết bề ngang, 5 mục (5 cột từ 1024px, hẹp hơn 2 đến 3 cột); khung dưới là Mô tả, giữ xuống dòng, khoảng 80 ký tự mỗi dòng.
- `messages.ts`: câu khóa cấu hình khi dự án đã đóng nay ghi "Vào tab Thông tin, bấm…", vì nút không còn ở các tab đó.
- Test: nút có ở tab Thông tin, không có ở Kanban; người chỉ xem không thấy (ca có sẵn); chưa có mô tả. Ca "dự án đã hoàn thành: tab … khóa cấu hình" đổi kỳ vọng nút theo plan.

## Phần tôi đã sửa / hoàn thiện
Tôi góp ý bố cục chưa ổn và nút Sửa thông tin không nên hiện ở Kanban. Phần code do AI viết.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Đặt `max-w-[80ch]` tưởng là 80 ký tự, thực tế ra 105 ký tự mỗi dòng | `ch` là bề rộng số 0, rộng hơn chữ thường trong Be Vietnam Pro | Đo số ký tự từng dòng trên Chrome | Đổi thành `62ch`, đo lại còn tối đa 84 ký tự |

## Kiểm chứng
- `vitest run src/features/projects src/app`: 96/96. `tsc`, `eslint` đạt.
- Chrome thật, Manager, 1366×768 và 1920×1080, với mô tả dài, ngắn và chưa có: đã xem ảnh.
