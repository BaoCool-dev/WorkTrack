---
title: kích hoạt tài khoản khi trình duyệt đang có người khác đăng nhập
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-01, UC02
---

## Mục tiêu
A đang đăng nhập, B mở link kích hoạt hoặc đặt lại mật khẩu trong cùng trình duyệt: đặt mật khẩu xong không được vào trang của A [CF-01][UC02].

## Prompt đã dùng
> LỖI 1. A đang đăng nhập, B mở link kích hoạt trong cùng trình duyệt, đặt mật khẩu xong thì vào trang của A.
> - Kích hoạt xong mà trình duyệt đang có phiên: KHÔNG tự vào trang của A. Báo "Đã kích hoạt tài khoản. Trình duyệt này đang đăng nhập bằng tài khoản khác." và cho hai nút: "Đăng xuất để vào tài khoản mới" và "Ở lại tài khoản hiện tại". Không hiện tên hay email của A.
> - Nút đăng xuất dùng lại luồng đăng xuất hiện có, xong thì về trang đăng nhập.
> - Không có ai đăng nhập thì giữ nguyên như cũ.
> - Kiểm trang đặt lại mật khẩu, nếu có, có cùng lỗi không. Cùng lỗi thì sửa cùng cách.
> LỖI 2. Bấm Back hiện lại màn hình của A sau khi B đăng nhập ở tab khác. [...] không tái hiện được thì không sửa lỗi đó, báo lại.
> [rút gọn: phần chung cho cả hai lỗi, chạy lại các bộ bước phiên, test-toan-bo.sh và khóa code]

## Nội dung AI tạo ra
- `ActivateView.tsx`: đặt mật khẩu xong thì xét phiên của trình duyệt. Có phiên của người khác thì ở lại trang, báo và cho hai nút. Chưa hỏi được máy chủ về phiên thì vẫn báo mật khẩu đã lưu và chờ. Không có phiên thì về trang đăng nhập như cũ.
- Trang đặt lại mật khẩu dùng chung màn này và có cùng lỗi, nên được sửa cùng chỗ, câu báo là "Đã đặt lại mật khẩu…". Một người tự đặt lại mật khẩu của chính mình thì giữ hành vi cũ, vì không phải "tài khoản khác".
- `messages.ts`: câu báo và chữ trên hai nút.
- Test mới: `ActivateSignedIn.test.tsx` (8 ca).
- Lỗi 2 (nút Back): không tái hiện được trên Chrome 159 nên không sửa. Chrome báo cho trang được khôi phục là có người khác đăng nhập ngay sau `pageshow` 1 đến 2 ms, trước khung hình đầu tiên, nên bản sửa `9494e85` đã ẩn dữ liệu của A.

## Phần tôi đã sửa / hoàn thiện
Lỗi do AI tìm ra khi review. Tôi duyệt kế hoạch sửa trước khi deploy. Phần code do AI viết.

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Ở lượt review trước, AI ghi nút Back hiện lại màn hình của A như một lỗi, nhưng Chrome không bị | Suy luận từ code, chưa thử trên trình duyệt | Soi từng khung hình sau khi bấm Back trên bản chưa sửa | Không sửa code, báo lại người dùng |
| Bản sửa đầu chỉ hiện khung chờ khi máy chủ lỗi, người vừa đặt mật khẩu không biết đã lưu | Dùng lại màn chờ chung cho mọi lúc chưa rõ phiên | Skill `code-review` | Hiện thẻ báo mật khẩu đã lưu, test đỏ trước |
| Bản sửa đầu không báo khi A đăng nhập ở tab khác sau lúc B mở link | Tin trạng thái phiên cũ của tab | Skill `code-review` | Hỏi lại máy chủ sau khi đặt mật khẩu, test đỏ trước |
| Kịch bản Chrome báo lỗi nhầm: gọi link kích hoạt quá nhanh nên bị 429; tìm nút "Đăng xuất" khớp luôn nút "Đăng xuất để vào tài khoản mới" | Kịch bản viết chưa kỹ | Đọc log máy chủ tạm và đối chiếu bước lệch | Chia nhỏ các ca, chờ đúng tên trên thanh bên |

## Kiểm chứng
- Test viết trước: 5 ca đỏ rồi xanh, hai điểm từ code-review thêm 2 ca đỏ rồi xanh; 1 ca giữ hành vi cũ khi tự đặt lại mật khẩu của mình.
- Chrome 159 có cửa sổ, CSDL và API tạm riêng, link thật: bản cũ hỏng ở mọi ca có người đang đăng nhập, bản sửa đạt 38/38 bước.
- Nút Back trên bản chưa sửa: khoảng 92 khung hình mỗi ca, không khung nào có A khi B đăng nhập hoặc A đăng xuất ở tab khác; cùng một người thì form đang gõ còn nguyên.
- Chạy lại các bộ bước phiên: 77/77, 35/35, 19/19, 14/14.
