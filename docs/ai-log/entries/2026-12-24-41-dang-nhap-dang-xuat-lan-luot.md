---
title: đăng xuất cũ ở tab khác không đẩy người vừa đăng nhập ra ngoài
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-01
---

## Mục tiêu
B vừa đăng nhập không bị đăng xuất vì tab khác bấm Đăng xuất tài khoản A trong lúc B đang chờ [CF-01].

## Prompt đã dùng
> LỖI 2. B bị đăng xuất ngay sau khi đăng nhập, vì tab khác bấm Đăng xuất trong lúc B đang chờ.
> - Đăng nhập, đăng xuất và làm mới phiên dùng chung một khóa, chạy lần lượt.
> - Đăng xuất tới trước thì hoàn tất rồi mới gửi đăng nhập của B. B đã đăng nhập xong thì lệnh đăng xuất cũ của A, kể cả lệnh tự thử lại và cờ chờ đăng xuất, KHÔNG được gửi bằng phiên của B; tab đó chuyển sang B.
> - B tự bấm Đăng xuất thì vẫn phải thoát thật ở mọi tab.
> - Giữ giới hạn chờ và thông báo hiện có, nút không treo mãi. Không làm hỏng bản sửa 2d06ca0 và 0c68f90.
> [rút gọn: phần chung cho cả hai lỗi, chạy test-toan-bo.sh và khóa code]

## Nội dung AI tạo ra
- `logoutFlag.ts`: cờ chờ đăng xuất gắn với đúng lần đăng nhập nó muốn hủy (`1:<dấu đăng nhập>`). Có người đăng nhập sau đó thì cờ tự hết hiệu lực.
- `session.ts`: tới lượt mà đã có người mới đăng nhập thì lệnh đăng xuất cũ không gửi, tab chuyển sang người đó. Đăng nhập gặp đăng xuất chưa xong thì làm nốt trước, vẫn trong hạn chờ 10 giây và dùng câu báo lỗi cũ.
- Chính người đó đăng nhập lại ở tab khác thì bấm Đăng xuất vẫn thoát thật, kể cả lần đăng nhập mới.
- `loginMark.ts`, `AuthProvider.tsx`: kiểm tra dấu đăng nhập, xóa bộ nhớ khi rời màn chờ đăng xuất.
- Test mới: `sessionLoginLogout.test.ts` (12 ca). Đổi 1 ca cũ trong `sessionLogout.test.ts`: ca đó cho gửi đăng nhập rồi bỏ kết quả khi có đăng xuất, trái yêu cầu mới; giờ kiểm tra không gửi và không vào phiên.

## Phần tôi đã sửa / hoàn thiện
Lỗi do AI tìm ra khi review. Tôi đánh giá đây là lỗi nặng và yêu cầu sửa trước khi deploy. Phần code do AI viết.

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Ca test chờ lỗi đăng nhập quá muộn nên Vitest báo lỗi không ai bắt | Gắn phần kiểm tra lỗi sau khi lệnh đã hỏng | Đọc kết quả chạy toàn bộ test | Gắn phần kiểm tra ngay khi gọi |
| Bản sửa đầu nhả khóa ngay sau khi ghi dấu đăng nhập, tab kế tiếp có thể chưa thấy dấu và vẫn đăng xuất B | Coi `localStorage` và khóa giữa các tab là cùng thứ tự | Skill `code-review` | Giữ khóa thêm 0,1 giây, test đỏ trước |
| Bản sửa đầu bỏ qua nút Đăng xuất khi chính người đó vừa đăng nhập lại ở tab khác | Coi mọi dấu mới là của người khác | Skill `code-review` | So id người dùng, test đỏ trước |
| Làm mới phiên xong ghi dấu cũ đè dấu mới, lần bấm Đăng xuất đầu không có tác dụng | Không xét dấu đổi trong lúc chờ | Skill `code-review` | Giữ dấu mới hơn, test đỏ trước |

## Kiểm chứng
- Test viết trước: 4 ca đỏ rồi xanh; lỗi từ code-review thêm 4 ca đỏ rồi xanh. Vitest 840 ca xanh.
- Chrome 159 có cửa sổ, CSDL và API tạm riêng, hai tab, hai chiều Quản lý và Thành viên, máy chủ chậm: bản cũ hỏng 16 bước, bản sửa đạt 35/35. Ca đăng xuất treo dùng cờ đặt bằng tay để dựng tình huống.
- Chạy lại các bước đã đạt trước đó: 19 bước đăng xuất (`2d06ca0`), 14 bước đổi tài khoản (`0c68f90`), 77 bước của lỗi 1, đều đạt. Một bước cũ khẳng định nội dung `localStorage` được đổi theo dạng cờ mới.
- `make lint` xanh.
- Còn lại, chưa sửa vì khóa code: xem báo cáo của phiên.
