---
title: hộp Phân rã: nút Chấp nhận luôn nhìn thấy
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-12, UC09
---

## Mục tiêu
Sửa L8: ở 1366×768 nút Chấp nhận của Phân rã bị đẩy khỏi tầm nhìn khi khung hướng dẫn mở [CF-12].

## Prompt đã dùng
> Đọc ~/Downloads/prompt-sua-dot-cuoi.md và làm đúng theo đó, đủ 8 phần. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt) [rút gọn]:
> PHẦN 6. 11 điểm mức Thấp trong báo cáo HTML, sửa hết, gồm cả chỗ dễ lúng túng ở bảng SUS. Gộp các điểm cùng một màn vào một commit. [rút gọn] Nút Chấp nhận của Phân rã luôn nhìn thấy, không phải cuộn mới tới.

## Nội dung AI tạo ra
- `Dialog.tsx`: thêm `scrollBody`, tiêu đề và hàng nút đứng yên, chỉ phần thân cuộn.
- `AiDecomposeDialog.tsx`: hàng Chấp nhận, Sửa, Bỏ qua dính ở đáy phần cuộn, câu báo lỗi nằm ngay trên nút.
- 1 ca test mới.

## Phần tôi đã sửa / hoàn thiện
Lỗi do AI tìm ra khi rà soát, theo yêu cầu rà soát của tôi. Tôi duyệt kế hoạch sửa. Phần code do AI viết.

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Không ghi nhận trong việc này | | | |

## Kiểm chứng
- Ca mới đỏ trước, xanh sau. Vị trí thật kiểm trên Chrome 1366×768 ở lượt thử cuối.
