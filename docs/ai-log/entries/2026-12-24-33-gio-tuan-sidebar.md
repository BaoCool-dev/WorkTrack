---
title: khối Giờ của tôi tuần này không dính chữ
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-10
---

## Mục tiêu
Sửa L6: nhãn dính sát số giờ khi số có phần lẻ [CF-10].

## Prompt đã dùng
> Đọc ~/Downloads/prompt-sua-dot-cuoi.md và làm đúng theo đó, đủ 8 phần. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt) [rút gọn]:
> PHẦN 6. 11 điểm mức Thấp trong báo cáo HTML, sửa hết, gồm cả chỗ dễ lúng túng ở bảng SUS. Gộp các điểm cùng một màn vào một commit. [rút gọn]

## Nội dung AI tạo ra
- `WeekHours.tsx`: chừa khoảng cách 8px, không ngắt giữa số; chật quá thì số xuống dòng.
- 1 ca test với 17,5h/40h.

## Phần tôi đã sửa / hoàn thiện
Lỗi do AI tìm ra khi rà soát, theo yêu cầu rà soát của tôi. Tôi duyệt kế hoạch sửa. Phần code do AI viết.

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Không ghi nhận trong việc này | | | |

## Kiểm chứng
- Ca mới đỏ trước, xanh sau. Bề ngang thật kiểm trên Chrome ở lượt thử cuối.
