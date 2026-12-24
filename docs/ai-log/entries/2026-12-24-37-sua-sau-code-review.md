---
title: sửa lỗi do lượt này gây ra, tìm được khi chạy code-review và xem ảnh Chrome
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-01, CF-02, CF-11, CF-12
---

## Mục tiêu
Sửa bốn chỗ do chính các bản sửa trong ngày gây ra [CF-01][CF-02][CF-11][CF-12].

## Prompt đã dùng
> Đọc ~/Downloads/prompt-sua-dot-cuoi.md và làm đúng theo đó, đủ 8 phần. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt) [rút gọn]:
> PHẦN 8. Kiểm tra. Chạy code-review trên diff của lượt này, sửa lỗi thật. Thử lại trên Chrome có hiện cửa sổ, 4 vai trò. Tự xem ảnh. [rút gọn]

## Nội dung AI tạo ra
- `LoginPage.tsx`: chưa khôi phục được phiên vì máy chủ lỗi thì trang đăng nhập vẫn hiện form.
- `session.ts`: đăng nhập xong thì bỏ kết quả của lệnh làm mới cũ còn đang chạy.
- `UserFormDialog.tsx`: form tạo nhân sự rộng hơn để chữ trên ba nút không xuống dòng.
- `GroupedBarChart.tsx`: nhãn Đã hủy ôm vừa chữ, không kéo dài hết cột.
- `AiDecomposeDialog.tsx`: hàng nút dính phủ kín đáy vùng cuộn, hết dải chữ lấp ló; ca test L8 đổi lớp mong đợi từ `bottom-0` sang `-bottom-px`.
- 2 ca test mới cho đăng nhập.

## Phần tôi đã sửa / hoàn thiện
Lỗi do AI tìm ra khi rà soát, theo yêu cầu rà soát của tôi. Tôi duyệt kế hoạch sửa. Phần code do AI viết.

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Bản sửa T4 làm người chưa đăng nhập không thấy form đăng nhập khi máy chủ trả lỗi 500 hoặc 429 | Coi mọi lần làm mới lỗi là còn phiên, không xét trang đăng nhập | Skill `code-review` | Trang đăng nhập hiện form, phiên khôi phục ngầm |
| Ba chỗ lệch giao diện: nhãn Đã hủy kéo dài, chữ trên nút xuống dòng, dải chữ dưới nút Chấp nhận | Test jsdom không đo được bố cục | Xem ảnh Chrome 1366×768 | Sửa lớp CSS, chụp lại ảnh |

## Kiểm chứng
- 2 ca đăng nhập đỏ trước, xanh sau. Ba chỗ giao diện kiểm bằng ảnh Chrome.
- Chrome có cửa sổ, 4 vai trò: 22 bước về C1, T1 đến T4, các điểm mức Thấp và vòng giao việc, trả lại, nghiệm thu, thông báo đều đạt.
