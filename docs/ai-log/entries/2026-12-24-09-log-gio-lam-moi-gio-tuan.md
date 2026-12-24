---
title: log gio lam moi gio tuan
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-08, CF-10, UC07
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Ghi hoặc xóa giờ xong thì "Giờ của tôi tuần này" ở sidebar và các báo cáo cập nhật ngay, không cần tải lại trang [CF-08][CF-10][UC07].

## Prompt đã dùng
> Đọc docs/review/ke-hoach-sua-giao-dien.md và làm đúng theo đó, đủ 13 phần, chế độ tự chạy. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt): Phần 6. Log giờ không làm mới "Giờ của tôi tuần này".

## Nội dung AI tạo ra
- `shared/api/queryKeys.ts` (mới): khóa gốc `REPORTS_QUERY_KEY`; đặt ở shared vì `reports` đã import `tasks`, import ngược lại sẽ thành vòng.
- `features/reports/api/queries.ts` dùng khóa đó; `features/tasks/api/queries.ts` làm mới cả nhóm báo cáo trong `afterTimeLogWrite`.
- `TimeLog.test.tsx`: 2 test (ghi giờ, xóa log), viết trước khi sửa.

## Phần tôi đã sửa / hoàn thiện
Lỗi do AI tìm ra khi rà soát, theo yêu cầu rà soát của tôi. Tôi duyệt kế hoạch sửa. Phần code do AI viết.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Không ghi nhận | | | |

## Kiểm chứng
- 2 test mới đỏ trước khi sửa (vẫn hiện 1h/40h), xanh sau khi sửa. `vitest run src/features/tasks src/features/reports src/shared`: 313/313. `tsc`, `eslint` đạt.
