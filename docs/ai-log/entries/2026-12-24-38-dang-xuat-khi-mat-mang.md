---
title: đăng xuất chỉ báo xong khi máy chủ xác nhận
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-01
---

## Mục tiêu
Đăng xuất lúc mất mạng không được báo "Đã đăng xuất" khi phiên trên máy chủ còn, và tải lại trang không được tự vào lại tài khoản cũ [CF-01].

## Prompt đã dùng
> Trên nhánh fix/gop-y-giao-dien, chỉ sửa frontend, không push. Lỗi: đăng xuất lúc mất mạng thì báo "Đã đăng xuất" nhưng phiên trên máy chủ còn, tải lại trang là vào lại tài khoản cũ.
> - Lời gọi đăng xuất chưa thành công (mất mạng, 429, 5xx) thì KHÔNG báo đã đăng xuất. Ẩn ngay dữ liệu trên màn hình, báo "Chưa đăng xuất được khỏi máy chủ, đang thử lại", tự thử lại khi có mạng và có nút thử lại.
> - Tải lại trang khi còn đang chờ đăng xuất thì hoàn tất đăng xuất trước, KHÔNG tự vào lại tài khoản cũ. Chỉ lưu một cờ đánh dấu, không lưu token.
> - Viết test đỏ trước: mất mạng, 503, tải lại khi đang chờ, đăng xuất bình thường, nhiều tab. Thử trên Chrome.
> [rút gọn: phần yêu cầu commit, chạy test-toan-bo.sh và khóa code]

## Kế hoạch đã duyệt
- Bấm Đăng xuất: bỏ token, ẩn dữ liệu ngay, đặt cờ `wt.auth.logoutPending` trước khi gửi lệnh. Chỉ về đăng nhập và báo "Đã đăng xuất" khi máy chủ xác nhận.
- Mở lại trang mà còn cờ: hoàn tất đăng xuất trước, không làm mới phiên. Các tab đồng bộ qua sự kiện `storage` và khóa chung.
- Không đổi backend, API, quyền. Hai test cũ khẳng định hành vi lỗi hoặc giao diện cũ được đổi theo.
- Lệch so với kế hoạch, sau code-review: 401/403 cũng coi là chưa xong (kế hoạch ghi là xong); cờ khi xong chuyển thành `0` thay vì bị xóa.

## Nội dung AI tạo ra
- `session.ts`: trạng thái `signing-out`, gửi và tự thử lại lệnh đăng xuất, đồng bộ nhiều tab.
- `logoutFlag.ts` (mới): cờ đăng xuất. `SigningOut.tsx` (mới): màn chờ có nút Thử lại ngay.
- `AuthProvider.tsx`, `guards.tsx`, `LoginPage.tsx`, `Sidebar.tsx`, `auth.ts`, `messages.ts`: nối màn chờ, xóa cache, hạn chờ 30 giây, câu chữ.
- Test mới: `sessionLogout.test.ts` (20 ca), `SigningOut.test.tsx` (6 ca). Đổi 2 test cũ trong `session.test.ts` và `app.test.tsx`.

## Phần tôi đã sửa / hoàn thiện
Lỗi do AI tìm ra khi rà soát, theo yêu cầu rà soát của tôi. Tôi duyệt kế hoạch sửa. Phần code do AI viết.

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Bản sửa đầu coi 401/403 là đã đăng xuất xong | Dùng lại luật của lệnh làm mới; máy chủ không bao giờ trả hai mã này cho lệnh đăng xuất, chỉ proxy hoặc cổng Wi-Fi mới trả | Skill `code-review` | Chỉ nhận câu trả lời thành công, test đỏ trước |
| Mất cờ trong localStorage bị hiểu là tab khác đã đăng xuất xong | Dùng "không còn cờ" làm dấu hiệu hoàn tất | Skill `code-review` | Dấu hoàn tất riêng `0`, mất cờ thì vẫn gửi lệnh |
| Lệnh ghi dở có thể trả dữ liệu người cũ về cache trong lúc chờ | Chỉ xóa cache lúc bấm nút | Skill `code-review` | Xóa cache thêm lần nữa khi đăng xuất xong |
| Một ca test rò lệnh gọi sang ca sau làm đếm sai | Ca test không chờ lệnh đăng xuất chạy xong | Test đỏ, chạy riêng thì xanh | Chờ lệnh xong mới kết thúc ca |

## Kiểm chứng
- Test viết trước: 22 ca đỏ rồi xanh; ba lỗi từ code-review thêm 5 ca đỏ rồi xanh.
- `make lint` xanh. `go test ./...` xanh, Vitest 809 ca xanh.
- Chrome 159 có cửa sổ, CSDL và API tạm riêng: 19/19 bước đạt (đăng xuất thường, ngắt mạng, 503, tải lại khi đang chờ, hai tab).
- Còn lại, chưa sửa vì khóa code: đăng nhập không dùng khóa chung với lệnh làm mới phiên (có từ `45333a1`), xem báo cáo của phiên.
