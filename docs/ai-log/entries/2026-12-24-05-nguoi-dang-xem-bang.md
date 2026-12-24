---
title: nguoi dang xem bang
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-04, UC05
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Hàng hình người đang xem bảng Kanban hiện đúng tên: CEO không phải thành viên đang bị hiện thành "CG" (Chưa giao) [CF-04][UC05].

## Prompt đã dùng
> Đọc docs/review/ke-hoach-sua-giao-dien.md và làm đúng theo đó, đủ 13 phần, chế độ tự chạy. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt): Phần 2. Hình người đang xem bảng (`KanbanBoard.tsx`).

## Nội dung AI tạo ra
- `KanbanBoard.tsx`: tra tên theo thứ tự thành viên, quản lý dự án, người đăng nhập; không tra được thì trả null thay vì chữ "Chưa giao".
- `BoardToolbar.tsx`: mỗi hình có `title` là tên đầy đủ; không tra được tên thì hiện biểu tượng người trung tính, nhãn "Người ngoài dự án".
- `KanbanBoard.test.tsx`: 1 test (viết trước, đỏ) gồm CEO, Manager, thành viên và một người không tra được tên.

## Phần tôi đã sửa / hoàn thiện
Tôi phát hiện hình đại diện hiện chữ CG khó hiểu và hỏi lại, từ đó tìm ra lỗi. Phần code do AI viết.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Không ghi nhận | | | |

## Kiểm chứng
- Test mới đỏ trước khi sửa (không tìm thấy "Phạm Quốc Hùng"), xanh sau khi sửa. `vitest run src/features/kanban`: 97/97. `tsc`, `eslint` đạt.
- Chrome thật ở 1366×768 và 1920×1080: CEO và Manager cùng mở một bảng, CEO thấy tên của cả hai.
