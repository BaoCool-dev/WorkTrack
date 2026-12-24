---
title: thông báo nhỏ không che nút và không xếp chồng
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: UC05, UC06
---

## Mục tiêu
Sửa L2: thông báo nhỏ che nút Sửa, Đóng của chi tiết việc và xếp chồng khi làm nhanh.

## Prompt đã dùng
> Đọc ~/Downloads/prompt-sua-dot-cuoi.md và làm đúng theo đó, đủ 8 phần. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt) [rút gọn]:
> PHẦN 6. 11 điểm mức Thấp trong báo cáo HTML, sửa hết, gồm cả chỗ dễ lúng túng ở bảng SUS. Gộp các điểm cùng một màn vào một commit. [rút gọn]

## Nội dung AI tạo ra
- `ToastProvider.tsx`: mỗi loại (thành công, lỗi) chỉ giữ thông báo mới nhất.
- Đang mở hộp thoại thì thông báo nâng lên trên hàng nút, vẫn ở góc dưới phải.
- 2 ca test trong `ui.test.tsx`; cập nhật `design-system.md` §5.

## Phần tôi đã sửa / hoàn thiện
Lỗi do AI tìm ra khi rà soát, theo yêu cầu rà soát của tôi. Tôi duyệt kế hoạch sửa. Phần code do AI viết.

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Không ghi nhận trong việc này | | | |

## Kiểm chứng
- Ca xếp chồng đỏ trước, xanh sau. Vị trí so với nút kiểm trên Chrome ở lượt thử cuối.
