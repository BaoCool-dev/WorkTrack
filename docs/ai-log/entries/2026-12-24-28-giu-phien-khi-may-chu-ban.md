---
title: không đưa ra trang đăng nhập khi máy chủ bận hoặc mất mạng
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-01, UC01
---

## Mục tiêu
Sửa lỗi T4 và L2: tải lại trang dồn dập, máy chủ ngừng vài giây, hoặc nhiều tab cùng làm mới phiên thì bị đưa ra trang đăng nhập dù phiên còn [CF-01].

## Prompt đã dùng
> Đọc ~/Downloads/prompt-sua-dot-cuoi.md và làm đúng theo đó, đủ 8 phần. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt) [rút gọn]:
> PHẦN 5. T4. Chỉ sửa frontend, KHÔNG nới giới hạn ở backend. Gặp 429, 5xx hoặc mất mạng thì KHÔNG đăng xuất: giữ nguyên trang đích, thử lại có giãn cách, theo Retry-After nếu có, hiện "Đang kết nối lại" và nút thử lại. Nhiều tab cùng làm mới phiên không được đá nhau ra. Tài khoản bị khóa thì vẫn phải bị đưa ra. Không lưu token vào localStorage.

## Nội dung AI tạo ra
- `auth/model/session.ts`: chỉ xóa phiên khi máy chủ trả 401 hoặc 403; còn lại giữ phiên, thử lại sau 1, 2, 4… tối đa 15 giây hoặc theo Retry-After.
- L2: khóa giữa các tab bằng `navigator.locks` quanh lệnh làm mới, nên tab sau gửi cookie mới nhất. Chỉ sửa ở frontend.
- `ReconnectNotice.tsx`: dải "Đang kết nối lại" và nút "Thử lại ngay", hiện ở màn chờ và trên trang đang dùng.
- `shared/api/http.ts`: đọc Retry-After; phiên còn mà chưa nối được thì báo lỗi mạng, không báo hết phiên. Nối lại xong thì tải lại phần đã lỗi.
- Đăng xuất trong lúc đang làm mới: kết quả về muộn bị bỏ qua.
- Test: 429, 500, 502, 503, mất mạng, 401, 403, tài khoản bị khóa, hai tab, Retry-After.

## Phần tôi đã sửa / hoàn thiện
Lỗi do AI tìm ra khi rà soát, theo yêu cầu rà soát của tôi. Tôi duyệt kế hoạch sửa. Phần code do AI viết.

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Bản cũ (AI viết) coi mọi lỗi trừ mất mạng là hết phiên | Gộp lỗi máy chủ với phiên hết hạn trong một nhánh catch | Thử trên Chrome 24/12 (F5 lần thứ 33) | Chỉ xóa phiên khi máy chủ trả lời rõ |
| Test hai tab bản đầu giả lập `navigator` bằng Object.create nên thư viện mock báo lỗi | Getter của Navigator không chạy trên đối tượng kế thừa | Test đỏ sai lý do | Chỉ thêm thuộc tính `locks` rồi gỡ sau test |

## Kiểm chứng
- 16 trong 18 ca mới đỏ trước khi sửa, tất cả xanh sau khi sửa. `tsc`, `eslint` sạch.
- Còn lại: máy chủ đã đổi token mà trình duyệt không nhận được câu trả lời (đứt mạng đúng lúc đó) thì vẫn phải đăng nhập lại. Muốn hết phải sửa backend.
- Trình duyệt không có Web Locks thì nhiều tab vẫn như cũ.
