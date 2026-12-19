---
title: Sửa giao diện thẻ Kanban, bộ lọc, màu nhãn, biểu đồ giờ và Bắt đầu nhanh
date: 2026-12-19
tool: Claude Code
model: claude-opus-5-5
surface: claude.ai
type: code
scope: UI
---

## Mục tiêu
Bảng Kanban bị bó cục: nhãn trên thẻ bị cắt ("Mobile" → "Mo", "Kiểm thử" gãy thành chữ dọc), cột Hoàn thành tràn khỏi màn, màu nhãn trùng nhau, hàng lọc người nhận dài. Biểu đồ "Giờ dự kiến và thực tế theo dự án" khó đọc. "Bắt đầu nhanh" của CEO thiếu Cấu hình.

## Prompt đã dùng
> Bạn thấy từng lọc, các hình trên từng task các UI bị bó cục, màu sắc nhãn cũng không hợp lý (kèm 3 ảnh)
> nhìn cái biểu đồ bạn thực sự thích làm việc dễ nhìn (kèm ảnh)
> bắt đầu nhanh của CEO thiếu cấu hình, bắt đầu nhanh thì phải đầy đủ tính năng (kèm ảnh)

## Kế hoạch đã duyệt
Plan 6 lát, duyệt 19/12 22:55 (project-files `kanban-ui/plan-sua-the-kanban.md`). Màu nhãn chọn phương án A: gán theo thứ tự nhãn, 7 màu.
1. Thẻ việc tách 2 hàng (meta + avatar / nhãn), tối đa 2 chip + "+N", chip không xuống dòng.
2. Cột co giãn `flex-1 basis-0 min-w-60 max-w-80` thay cho cố định 272px.
3. Bảng 7 màu nhãn, gán theo thứ tự (nhãn chung trước, theo tên).
4. Bộ lọc: nhãn có chấm màu; người nhận gom vào nút mở danh sách tích chọn.
5. Biểu đồ nhóm đổi sang thanh ngang, sắp giảm dần, 10 hàng đầu, số "thực tế/dự kiến h" cuối hàng.
6. Bắt đầu nhanh sinh từ `MENU_PAGES` lọc theo quyền.

## Nội dung AI tạo ra
- `shared/ui/labelTone.ts` (mới), `LabelChip.tsx`, `Avatar.tsx`, `theme.css`: bảng 7 màu, chip nowrap/truncate, avatar có viền mảnh.
- `features/tasks/model/labelTones.ts` (+ test), `components/TaskLabels.tsx`, `api/queries.ts` (`useLabelTones`): màu theo thứ tự nhãn của dự án; `TaskTable`, `TaskDetailDialog` dùng chung.
- `features/kanban/components/TaskCard.tsx`, `KanbanColumn.tsx`, `KanbanBoard.tsx`, `BoardToolbar.tsx`: layout thẻ, cột co giãn, bộ lọc người nhận dạng danh sách.
- `shared/ui/charts/GroupedBarChart.tsx` (+ test mới), `features/reports/components/ReportCharts.tsx`: thanh ngang; số vượt dự kiến màu bad kèm chữ "vượt".
- `features/home/QuickActions.tsx`, `HomeView.tsx`, `pages/HomePage.tsx`: lối tắt lấy từ menu.
- `shared/lib/messages.ts`, `test/server.ts` (handler mặc định nhãn dự án), `docs/design/design-system.md` §1, §3.

## Phần tôi đã sửa / hoàn thiện
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao. -->
- Tôi chỉ ra các chỗ bó cục bằng ảnh chụp và yêu cầu plan trước khi sửa.
- Tôi chọn gán màu nhãn theo thứ tự (phương án A) thay vì hash tên hay cho Admin tự chọn màu (để backlog).

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Plan ghi thứ tự màu "theo ngày tạo" | API nhãn không trả ngày tạo | Đọc `labels.sql` khi làm | Đổi sang theo tên (nhãn chung trước); thêm nhãn mới có thể đẩy màu các nhãn đứng sau |
| Ô tích người nhận không tìm được theo tên trong test | Avatar `role="img"` nằm trong label làm tên bị lặp | Vitest đỏ | Bọc avatar `aria-hidden` |

## Kiểm chứng
- 19/12 ~23:20: `npm run lint` sạch, `npm run typecheck` sạch, Vitest toàn bộ 46 file / 590 test đạt (chạy trên bản sao Linux vì node_modules trên máy là bản macOS).
- Test mới: hàng nhãn và "+N" trên thẻ, màu theo thứ tự, bộ lọc người nhận (mở, tích, Esc), biểu đồ (sắp xếp, 10 hàng, Xem tất cả/Thu gọn), Bắt đầu nhanh CEO đủ 9 màn, Member 2 màn.
