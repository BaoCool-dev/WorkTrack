---
title: dự án: số việc ở tab Cột Kanban, mở sẵn tab Thành viên
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-03, UC03
---

## Mục tiêu
Sửa L4 và một chỗ lúng túng ở bảng SUS: số việc ở tab Cột Kanban khác bảng Kanban mà không giải thích; tạo dự án xong phải tự tìm tab Thành viên [CF-03].

## Prompt đã dùng
> Đọc ~/Downloads/prompt-sua-dot-cuoi.md và làm đúng theo đó, đủ 8 phần. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt) [rút gọn]:
> PHẦN 6. 11 điểm mức Thấp trong báo cáo HTML, sửa hết, gồm cả chỗ dễ lúng túng ở bảng SUS. Gộp các điểm cùng một màn vào một commit. [rút gọn]

## Nội dung AI tạo ra
- `ColumnsPanel.tsx` qua `messages.ts`: tiêu đề cột ghi "Số việc (gồm việc con)". Cách đếm giữ nguyên vì đây là số đang chặn xóa cột.
- `ProjectList.tsx`: tạo dự án xong mở tab Thành viên.
- 1 ca test mới, 1 ca cũ kiểm thêm tab đang mở.

## Phần tôi đã sửa / hoàn thiện
Lỗi do AI tìm ra khi rà soát, theo yêu cầu rà soát của tôi. Tôi duyệt kế hoạch sửa. Phần code do AI viết.

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Không ghi nhận trong việc này | | | |

## Kiểm chứng
- 2 ca đỏ trước, xanh sau.
