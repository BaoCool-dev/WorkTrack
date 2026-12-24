---
title: trang cua toi thu tu
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-06, CF-08
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Trang của tôi: Manager và Member thấy lối tắt trước danh sách việc; ít lối tắt thì thẻ chia đều hết bề ngang [CF-06][CF-08].

## Prompt đã dùng
> Đọc docs/review/ke-hoach-sua-giao-dien.md và làm đúng theo đó, đủ 13 phần, chế độ tự chạy. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt): Phần 10. Trang của tôi (`features/home`).

## Nội dung AI tạo ra
- `HomeView.tsx`: tách `MyWork` thành `MyStats` (ô số liệu) và `DoingPanel` (Việc đang làm), dùng chung một khóa truy vấn; Bắt đầu nhanh đứng giữa. CEO và Admin giữ nguyên thứ tự.
- `QuickActions.tsx`: 2 hoặc 3 thẻ thì chia đều; từ 4 thẻ giữ lưới 4 cột.
- `HomeView.test.tsx`: 3 ca (Member, Manager, CEO), gồm đếm số lần gọi API việc đang làm.

## Phần tôi đã sửa / hoàn thiện
Tôi phát hiện vị trí Bắt đầu nhanh của Thành viên khác các vai trò khác. Phần code do AI viết.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Ca test đếm lời gọi API báo 2 thay vì 1 khi chạy cả file | Request còn sót của test trước lọt vào bộ đếm toàn cục | Test đỏ; chạy riêng ca đó 3 lần đều đạt | Đếm theo token riêng của từng lần vẽ |

## Kiểm chứng
- `vitest run` cho home, reports, projects, shared: 175/175. `tsc`, `eslint` đạt.
- Chrome thật, 4 vai trò, 1366×768 và 1920×1080: đúng thứ tự khối; tên thẻ "Công việc của tôi" cao 21px (một dòng). Đã xem ảnh.
