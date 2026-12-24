---
title: Dashboard và báo cáo: cách đọc số liệu
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-10, CF-11, UC08
---

## Mục tiêu
Sửa L9 và L10: dự án hủy đứng đầu danh sách, 0% do việc không đặt hạn, nhãn Trong định mức khi lệch âm nhiều, CEO bấm dự án phải qua tab Thông tin [CF-10][CF-11].

## Prompt đã dùng
> Đọc ~/Downloads/prompt-sua-dot-cuoi.md và làm đúng theo đó, đủ 8 phần. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt) [rút gọn]:
> PHẦN 6. 11 điểm mức Thấp trong báo cáo HTML, sửa hết, gồm cả chỗ dễ lúng túng ở bảng SUS. Gộp các điểm cùng một màn vào một commit. [rút gọn] CEO bấm dự án từ Dashboard để xem việc trễ thì vào được Kanban nhanh hơn. Dự án đã hủy không đứng đầu danh sách; vẫn xem được và có nhãn trạng thái. Tỷ lệ 0% do việc không đặt hạn thì có chú thích ngay cạnh số. Không đổi công thức. Nhãn "Trong định mức": đổi thành câu đúng nghĩa. Không đổi ngưỡng và công thức.

## Nội dung AI tạo ra
- `ReportCharts.tsx`, `sort.ts`: dự án đã hủy xuống cuối, có nhãn Đã hủy; bấm hàng mở thẳng Kanban.
- `format.ts` `noDueNote`: 0% mà không việc nào trễ thì ghi "việc xong đều không đặt hạn" cạnh số, ở thẻ, bảng theo người, biểu đồ dự án và Trang của tôi của CEO.
- Đổi chữ "Trong định mức" thành "Không vượt định mức" ở mọi chỗ dùng chung. Ngưỡng và công thức giữ nguyên.
- 5 ca test mới; 2 ca cũ của thẻ Kanban đổi chữ mong đợi theo nhãn mới.

## Phần tôi đã sửa / hoàn thiện
Lỗi do AI tìm ra khi rà soát, theo yêu cầu rà soát của tôi. Tôi duyệt kế hoạch sửa. Phần code do AI viết.

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Không ghi nhận trong việc này | | | |

## Kiểm chứng
- Các ca mới đỏ trước, xanh sau. Không sửa `domain/report.go`.
