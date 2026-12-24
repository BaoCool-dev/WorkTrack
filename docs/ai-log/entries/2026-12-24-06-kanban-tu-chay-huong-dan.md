---
title: kanban tu chay huong dan
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-04, UC05, CF-10, CF-11
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Người mới vào bảng Kanban được dẫn từng bước ngay trên màn hình thay vì đọc panel chữ [CF-04][UC05]; đổi tên nút thành "Xem từng bước" ở mọi màn đang dùng [CF-10][CF-11].

## Prompt đã dùng
> Đọc docs/review/ke-hoach-sua-giao-dien.md và làm đúng theo đó, đủ 13 phần, chế độ tự chạy. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt): Phần 3. Hướng dẫn.

## Nội dung AI tạo ra
- `useGuide.ts`: thêm `firstRun: 'tour'` (không tự mở panel), `isFirstVisit`, `markSeen`, `hide`. Màn khác không đổi cách hiện.
- `useGuideTour.ts`, `startTour.ts`: thêm `onStarted` và `canStart`; tải driver.js xong mới hỏi lại có được chạy không.
- `KanbanBoard.tsx`: hook `useFirstVisitTour` tự chạy theo vai trò, bỏ qua khi có hộp thoại, chỉ ghi khóa khi tour đã hiện, lỗi hoặc không có bước nào thì mở panel chữ.
- `messages.ts`: "Chỉ trên màn hình" → "Xem từng bước" (kèm chú thích trong code).
- Test: viết lại nhóm hướng dẫn của `KanbanBoard.test.tsx`, thêm ca ở `startTour.test.ts`, `useGuideTour.test.tsx`; `renderApp` có thêm tùy chọn StrictMode.
- `docs/decisions.md` mục C: 1 dòng về trường hợp đang mở hộp thoại.

## Phần tôi đã sửa / hoàn thiện
Tôi góp ý tên nút khó hiểu và yêu cầu hướng dẫn tự chạy cho người dùng mới. Phần code do AI viết.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Không ghi nhận | | | |

## Kiểm chứng
- 12 test cũ mô tả hành vi tự mở panel chữ và "không bao giờ tự chạy tour" được viết lại vì plan đổi hành vi đó, không bỏ ca nào.
- `vitest run src/shared src/features/kanban`: 159/159. `tsc`, `eslint` đạt.
- Chrome thật 1366×768, Member, Manager, CEO: lần đầu tự chạy, panel chữ không hiện, đóng thì focus về nút "?", tải lại trang không chạy nữa.
