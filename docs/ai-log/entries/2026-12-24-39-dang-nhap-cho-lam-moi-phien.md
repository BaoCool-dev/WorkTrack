---
title: đăng nhập chờ lệnh làm mới phiên cũ, không bị cookie cũ đè
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-01
---

## Mục tiêu
B đăng nhập khi phiên của A còn đang được làm mới ngầm thì cookie của A không được đè cookie của B [CF-01].

## Prompt đã dùng
> Trên nhánh fix/gop-y-giao-dien, chỉ sửa frontend, không push. Tôi duyệt mở khóa code CHỈ cho lỗi số 1 bạn vừa ghi: B đăng nhập khi phiên của A còn đang được làm mới ngầm thì cookie của A có thể đè cookie của B.
> - Viết test đỏ tái hiện trước: lệnh làm mới của A trả về chậm, B đăng nhập, lần làm mới sau vẫn phải là B. Có ca nhiều tab. Không tái hiện được thì DỪNG, không sửa, báo lại.
> - Sửa theo hướng nhỏ nhất: đăng nhập chờ chung khóa với lệnh làm mới. Phải có giới hạn chờ. Hết giờ thì báo lỗi rõ và cho thử lại, KHÔNG gửi lệnh đăng nhập khi lệnh làm mới cũ có thể còn chạy, và không để nút Đăng nhập treo mãi.
> - Nếu phải sửa lớn hơn dự kiến thì DỪNG và báo lại.
> - Thử trên Chrome: đăng nhập, đăng xuất, đổi tài khoản khi máy chủ chậm.
> [rút gọn: phần yêu cầu commit, chạy test-toan-bo.sh và khóa code]

## Nội dung AI tạo ra
- `session.ts`: đăng nhập chờ chung khóa với lệnh làm mới, tối đa 10 giây; hết giờ thì báo lỗi và không gửi đăng nhập. Kết quả làm mới của phiên cũ bị bỏ từ lúc bấm Đăng nhập.
- `auth.ts`: lệnh đăng nhập có hạn chờ 30 giây. `messages.ts`: câu báo lỗi.
- Test: `sessionLogin.test.ts` (5 ca, mới), 1 ca giao diện trong `Reconnect.test.tsx`. Đổi 1 ca cũ trong `sessionReconnect.test.ts` vì ca đó bắt đăng nhập xong trước lệnh làm mới, đúng thứ tự gây lỗi; khẳng định của ca giữ nguyên.

## Phần tôi đã sửa / hoàn thiện
Lỗi do AI tìm ra khi review. Tôi duyệt kế hoạch sửa. Phần code do AI viết.

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Bản sửa đầu, khi hết giờ chờ thì ném lỗi hủy khóa của trình duyệt thay vì câu báo lỗi rõ | Hủy lượt chờ trước rồi mới báo lỗi, hai lỗi chạy đua | Test viết trước | Đưa câu lỗi làm lý do hủy, chỉ còn một đường lỗi |

## Kiểm chứng
- Tái hiện trước khi sửa: 5 ca đỏ; Chrome 159 thật, một tab và hai tab đều tải lại ra tài khoản A sau khi B đăng nhập.
- Sau khi sửa: `make lint` xanh, `go test ./...` xanh, Vitest 815 ca xanh.
- Chrome có cửa sổ, CSDL và API tạm, proxy làm chậm lệnh làm mới: đăng nhập, đăng xuất, đổi tài khoản, một tab, hai tab, quá hạn chờ đều đạt. Chạy lại 19 bước đăng xuất của nhật ký trước, đều đạt.
- Skill `code-review`: còn hai lỗi có từ trước, chưa sửa vì khóa code, ghi trong báo cáo của phiên.
