---
title: Admin gửi link đặt lại mật khẩu (QUYEN-1, phương án a)
date: 2026-12-20
tool: Claude Code
model: claude-opus-5-5
surface: terminal
type: code
scope: CF-01
---

## Mục tiêu
Lỗi QUYEN-1: tài khoản đã kích hoạt mà quên mật khẩu thì không có cách lấy lại. Làm theo phương án (a): Admin/CEO gửi link đặt lại mật khẩu, dùng lại cơ chế link kích hoạt 72 giờ. Lát 1: dùng link để đặt lại mật khẩu. Lát 2: gửi link từ Danh sách nhân sự.

## Prompt đã dùng
> Lên plan QUYEN-1 phương án (a) theo docs/review/chot-be/20261219-2328/tong-hop.md mục 4.2, chưa sửa code
> Duyệt plan QUYEN-1 (a), gồm bảng quyền mục 2 và 2 đề xuất: chấp nhận phiên cũ tắt chậm ≤15 phút (ghi vào decisions.md mục A); CEO duy nhất quên mật khẩu ghi là hạn chế, (c) để sau 31/12.
> Thêm 3 yêu cầu:
> 1. Activity log và log máy chủ KHÔNG chứa token hay link; test kiểm điều này.
> 2. Test: dùng token kích hoạt của tài khoản pending KHÔNG đặt lại được mật khẩu của tài khoản active khác (token gắn đúng user).
> 3. Email đặt lại có câu "Nếu bạn không yêu cầu, hãy báo quản trị viên" và không chứa mật khẩu.
> Làm lát 1 xong thì dừng, đưa anh lệnh commit […] chưa chot; anh duyệt rồi mới làm lát 2. Chot sau lát 2. [rút gọn]
> Duyệt lát 1 (anh đã commit). KHÔNG sửa khe hở Login/Refresh: ghi vào hạn chế trong docs/decisions.md mục A (cách gỡ: Admin khóa tài khoản). Làm tiếp lát 2 theo plan, xong thì dừng, đưa lệnh commit, chưa chot.

## Nội dung AI tạo ra
**Kế hoạch đã duyệt:** không migration, không thêm đường công khai. `pending` + token là kích hoạt, `active` + token là đặt lại. Quyền gửi theo `requireLockableRole`. Hai lát: dùng link, rồi gửi link.

**Lát 1:**
- `app_user.sql`: `ResetUserPassword` đổi mật khẩu và thu hồi refresh token trong một câu lệnh; `SetUserStatus` xóa link đang chờ khi khóa/mở.
- `auth/service.go`, `auth/ports.go`, `user_repo.go`: `InspectActivation` nhận tài khoản active, `Activate` chọn kích hoạt hay `ResetPassword` theo trạng thái.
- `auth_handler.go`: `/auth/activation/verify` trả thêm `purpose`. `errors.go`: câu báo link hỏng dùng chung cho hai loại.
- `ActivateView.tsx`, `messages.ts`, `types.ts`: chữ theo `purpose`.
- `frontend/nginx.conf`: access log chỉ ghi đường dẫn, bỏ query và Referer (ngoài danh sách file của plan, cần cho yêu cầu 1).
- Test: `password_reset_integration_test.go` (4 test), 2 test unit, 1 test API, 1 test giao diện.

**Lát 2:**
- `account/service.go` (`SendPasswordReset`), `account/ports.go`, `user_repo.go`, `app_user.sql` (`SetPasswordResetToken`): kiểm vai trò và trạng thái, thay token, ghi activity_log trong một transaction, commit xong mới gửi email.
- `smtp.go`: email "Đặt lại mật khẩu WorkTrack". `user_handler.go`, `router.go`, `errors.go`: `POST /users/{id}/password-reset-email`, mã `USER_NOT_ACTIVE`. Đổi tên helper `setLocked` thành `runOnUser` để dùng chung.
- `ResetPasswordDialog.tsx`, `UsersPanel.tsx`, `LoginPage.tsx`: mục menu, hộp xác nhận, câu hướng dẫn khi quên mật khẩu.
- `deploy/Caddyfile`: log bỏ query và Referer (ngoài danh sách file của plan, cần cho yêu cầu 1).
- Test: `password_reset_test.go`, `ResetPasswordDialog.test.tsx`, thêm test API, email và tích hợp.

## Phần tôi đã sửa / hoàn thiện
Các quyết định tôi đã chốt với Claude (ghi theo yêu cầu của tôi):
- QUYEN-1: chọn phương án (a), Admin/CEO gửi link đặt lại mật khẩu; phương án (c) để sau 31/12.
- Yêu cầu log không chứa token hay link, token gắn đúng người dùng, email có câu cảnh báo và không chứa mật khẩu.
- Chấp nhận phiên cũ tắt chậm tối đa 15 phút. Khe hở khi đăng nhập hoặc làm mới phiên đúng lúc đặt lại mật khẩu: ghi là hạn chế, không sửa.
- Chia hai lát, duyệt lát 1 rồi mới cho làm lát 2.
- Tôi không tự sửa tay dòng code nào. Khi có lỗi, tôi nêu ý tưởng để Claude sửa và chạy lại, đọc kết quả test thấy ổn mới chốt. Tôi đã đọc hết diff.
- Sau đó tôi có chạy lại, kết quả đúng như đã báo.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| `frontend/nginx.conf` (có từ trước) ghi nguyên `/activate?token=…` vào access log và error log | Dùng định dạng log mặc định của nginx, không xét token nằm trên URL | Chạy container nginx thật: 5 dòng log chứa token | `log_format` không có query và Referer, `log_not_found off` cho `/assets/` |
| Plan không liệt kê `nginx.conf` trong phần log | Lúc lập plan chỉ nghĩ tới log của API | Rà lại khi làm yêu cầu 1 của người dùng | Thêm vào lát 1 và báo người dùng |
| Lát 1 chỉ sửa log nginx, bỏ sót Caddy đứng phía trước: khi `web` không phản hồi, Caddy ghi nguyên `/activate?token=…` | Chỉ xét access log (Caddy không bật), quên error log của proxy | Skill `code-review` lát 2, dựng lại bằng container `caddy:2-alpine`: 2 dòng chứa token | Khối `log` toàn cục với `format filter`; chạy lại: 0 dòng |

## Kiểm chứng
- Trước khi sửa: 2 test unit, 1 test API và 3/4 test tích hợp ĐỎ. `TestPasswordReset_LockCancelsLink_CF01` xanh sẵn vì chức năng chưa có; sau khi cài đặt, thử bỏ phần xóa token khi khóa thì test này ĐỎ.
- Sau khi sửa: `make lint` 0 lỗi; `make test` xanh (vitest 592/592); `-race` gói application và transport xanh; toàn bộ test tích hợp gói `postgres` xanh; `sqlc diff` khớp.
- Đổi một ca test cũ: `TestActivate_InvalidToken_CF01_B7` trước đây coi token của tài khoản active là sai, nay ca đó dùng tài khoản bị khóa.
- Log nginx sau khi sửa: 0 dòng chứa token (container `nginx:1.29-alpine`).
- Skill `code-review` (mức low): 1 phát hiện, người dùng quyết định không sửa, ghi vào hạn chế (`docs/decisions.md` mục A). Đăng nhập hoặc làm mới phiên chạy đúng lúc đặt lại mật khẩu có thể chèn refresh token mới sau bước thu hồi, nên phiên đó còn sống.
- Lát 2: `make lint` 0 lỗi; `make test` xanh (vitest 598/598); `-race` và toàn bộ test tích hợp gói `postgres` xanh. Test viết trước, đỏ vì chưa biên dịch được.
- Lát 2, thử làm hỏng code: bỏ kiểm vai trò, ghi link vào activity_log, ghi link vào log máy chủ. Cả ba lần test đều ĐỎ.
- Lát 2 sửa hai test cũ của menu "⋯" (`LockUserDialog.test.tsx`, `AdminOrgView.test.tsx`) vì menu có thêm một mục.
- Skill `code-review` (mức low) lát 2: 1 phát hiện (Caddy), đã sửa. `caddy validate` hợp lệ.
- Chưa bấm tay trên giao diện.
