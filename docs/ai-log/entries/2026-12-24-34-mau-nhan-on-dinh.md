---
title: thêm nhãn mới không làm nhãn cũ đổi màu
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-06, UC11
---

## Mục tiêu
Sửa L7: thêm một nhãn làm nhiều nhãn cũ đổi màu [CF-06].

## Prompt đã dùng
> Đọc ~/Downloads/prompt-sua-dot-cuoi.md và làm đúng theo đó, đủ 8 phần. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt) [rút gọn]:
> PHẦN 6. 11 điểm mức Thấp trong báo cáo HTML, sửa hết, gồm cả chỗ dễ lúng túng ở bảng SUS. Gộp các điểm cùng một màn vào một commit. [rút gọn]

## Nội dung AI tạo ra
- `labelTones.ts`: xếp theo thời điểm tạo; nhãn chung lấy màu từ đầu bảng, nhãn riêng từ cuối bảng.
- Backend: `label.sql`, `LabelRepo`, `labelResponse` trả thêm `createdAt`. Cột có sẵn nên không có migration.
- 2 ca test giao diện mới; test API và test tích hợp kiểm `createdAt`. Ca cũ về nhãn riêng đổi màu mong đợi từ 1 sang 6 theo cách gán mới.

## Phần tôi đã sửa / hoàn thiện
Lỗi do AI tìm ra khi rà soát, theo yêu cầu rà soát của tôi. Tôi duyệt kế hoạch sửa. Phần code do AI viết.

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Bản 19/12 (AI viết) gán màu theo tên, không lường việc thêm nhãn làm dời màu | Chỉ xét danh sách nhãn đứng yên | Thử trên Chrome 24/12 | Gán theo thứ tự tạo |

## Kiểm chứng
- Ca thêm nhãn đỏ trước, xanh sau. Test httpapi và test tích hợp nhãn đạt.
- Còn lại: xóa một nhãn thì nhãn tạo sau nó vẫn đổi màu. Muốn hết phải lưu màu trong CSDL.
