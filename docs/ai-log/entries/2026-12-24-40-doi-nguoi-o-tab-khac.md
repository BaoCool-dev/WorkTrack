---
title: người khác đăng nhập ở tab khác thì tab cũ bỏ hết dữ liệu người trước
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-01, CF-04
---

## Mục tiêu
Tab đang mở tài khoản A không được hiện dữ liệu của A dưới tên B sau khi B đăng nhập ở tab khác, và không được gửi lệnh của A bằng phiên của B [CF-01][CF-04].

## Prompt đã dùng
> LỖI 1. Tab đang mở tài khoản A hiện dữ liệu của A dưới tên B sau khi B đăng nhập ở tab khác.
> - Khi mã người dùng của phiên thay đổi: xóa toàn bộ dữ liệu đã tải của A TRƯỚC khi hiện tên B, đóng form và hộp thoại, ngắt WebSocket của A rồi nối lại bằng phiên của B.
> - Lệnh tải của A trả về muộn không được ghi vào bộ nhớ. Lệnh ghi đang chờ của A không được gửi bằng phiên của B.
> - Các tab khác được báo ngay khi B đăng nhập, không đợi lần làm mới sau.
> - Làm mới phiên của CÙNG một người thì KHÔNG xóa dữ liệu, không mất nội dung form.
> - Rà cả localStorage/sessionStorage có gắn với người dùng.
> [rút gọn: phần chung cho cả hai lỗi, chạy test-toan-bo.sh và khóa code]

## Nội dung AI tạo ra
- `loginMark.ts` (mới): mỗi lần đăng nhập ghi một dấu (id người dùng và mã ngẫu nhiên, không có token, tên, email) vào `localStorage` để báo ngay cho tab khác.
- `session.ts`: đổi người thì về trạng thái chờ trước, giao diện gỡ hết màn hình cũ, rồi mới vào người mới. Tab không nhận được dấu thì phát hiện ở lần làm mới phiên.
- `http.ts`: lời gọi API của người đã rời tab bị bỏ hẳn, không gửi lại và không trả kết quả.
- `AuthProvider.tsx`, `ToastProvider.tsx`, `context.ts`: xóa thông báo của người cũ, gồm nút "Hoàn tác" sau khi kéo thẻ.
- Test mới: `sessionSwitch.test.ts` (7 ca), `AccountSwitch.test.tsx` (6 ca), `test/tabs.ts` (giả lập nhiều tab).
- Rà storage: chỉ có cờ thu gọn thanh bên (của trình duyệt), dấu đã xem hướng dẫn (khóa theo id từng người) và cờ đăng xuất. Không cần sửa. `sessionStorage` không dùng.

## Phần tôi đã sửa / hoàn thiện
Lỗi do AI tìm ra khi review. Tôi đánh giá đây là lỗi nặng và yêu cầu sửa trước khi deploy. Phần code do AI viết.

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Bản sửa đầu bỏ sót nút "Hoàn tác" trong thông báo của A: B bấm trong 3 giây là gửi lệnh ghi bằng phiên của B | Khung thông báo nằm ngoài phần màn hình bị gỡ khi đổi người | Tự rà lại code | Xóa thông báo khi rời phiên, có test |
| Bản sửa đầu bỏ qua người đăng nhập thứ ba khi tab đang chuyển dở sang người thứ hai | Chỉ xét dấu đăng nhập khi đã vào phiên | Tự rà lại code | Đang chuyển mà có dấu mới thì lấy lại phiên, có test |
| Kịch bản Chrome báo lỗi nhầm ở vài ca | Đăng nhập quá nhanh nên máy chủ trả 429; tour hướng dẫn che thẻ | Đọc log máy chủ tạm | Giãn nhịp đăng nhập, đánh dấu đã xem tour |

## Kiểm chứng
- Test viết trước: 7 ca đỏ rồi xanh, trong đó thấy rõ lệnh ghi của A bị gửi lại bằng token của B.
- Chrome 159 có cửa sổ, CSDL và API tạm riêng, hai tab, Quản lý và Thành viên theo cả hai chiều, máy chủ thường và chậm 1,5 giây, mở Kanban, Báo cáo, chi tiết công việc: bản cũ hỏng ở mọi ca đổi người, bản sửa đạt 77/77 bước.
- `make lint` xanh.
