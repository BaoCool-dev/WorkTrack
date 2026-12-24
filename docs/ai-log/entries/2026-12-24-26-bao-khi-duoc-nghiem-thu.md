---
title: người nhận việc có thông báo khi việc được nghiệm thu
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-07, CF-09, UC07, UC14
---

## Mục tiêu
Sửa lỗi T2: việc được duyệt thì Thành viên không nhận được thông báo nào [CF-07][CF-09].

## Prompt đã dùng
> Đọc ~/Downloads/prompt-sua-dot-cuoi.md và làm đúng theo đó, đủ 8 phần. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt) [rút gọn]:
> PHẦN 3. T2. Thêm loại review_approved: migration mới chỉ nới ràng buộc ck_notification_type, có phần Down an toàn. Tạo thông báo trong cùng giao dịch nghiệm thu, giống review_rejected. Người tự duyệt việc của mình thì không nhận. Giao diện: dòng "Đã được nghiệm thu", biểu tượng riêng, bấm vào mở chi tiết việc. Loại thông báo lạ thì hiện câu chung, không làm hỏng bảng.

## Nội dung AI tạo ra
- Migration `20261224080500_notification_review_approved.sql`: Up nới CHECK, Down xóa dòng loại mới rồi trả CHECK cũ.
- `domain/collab.go`: loại `review_approved`. `kanban/review.go`: `notifyDecision` thay `notifyRejected`, dùng chung cho Duyệt và Từ chối, trong cùng giao dịch.
- `NotificationBell.tsx`, `notifications/model/types.ts`, `messages.ts`: dòng và biểu tượng mới, câu chung cho loại lạ.
- Test: báo người nhận, tự duyệt không báo, lỗi ghi thông báo thì hủy cả lần duyệt, migration lên/xuống/lên lại có dữ liệu, 2 ca giao diện.

## Phần tôi đã sửa / hoàn thiện
Lỗi do AI tìm ra khi rà soát, theo yêu cầu rà soát của tôi. Tôi duyệt kế hoạch sửa. Phần code do AI viết.

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Test migration bản đầu chèn cột `project_id` vào bảng `notification` | Đọc migration tạo bảng mà không đọc migration sau đã bỏ cột này | Test tích hợp báo lỗi 42703 | Bỏ cột khỏi câu INSERT |
| Bản cũ (AI viết) làm vỡ cả trang khi gặp loại thông báo lạ | Tra thẳng `n.text[item.type]` không có đường lui | Test mới viết trong lượt này | Hàm `notificationKind` đưa loại lạ về câu chung |

## Kiểm chứng
- Test domain, application, tích hợp và giao diện đỏ trước khi sửa, xanh sau khi sửa.
- `golangci-lint`, `tsc`, `eslint` sạch.
- Kéo thẻ thẳng sang Hoàn thành không đi qua nghiệm thu nên không tạo thông báo, giống cách Từ chối đang chạy.
