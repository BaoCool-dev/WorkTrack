---
title: bang thong bao hai dong
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-07, CF-09
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Bảng thông báo dễ lướt: mỗi thông báo hai dòng, có biểu tượng theo loại, thời gian tương đối; chi tiết để trong công việc [CF-07][CF-09].

## Prompt đã dùng
> Đọc docs/review/ke-hoach-sua-giao-dien.md và làm đúng theo đó, đủ 13 phần, chế độ tự chạy. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt): Phần 9. Bảng thông báo (`NotificationBell.tsx`), không đổi API.

## Nội dung AI tạo ra
- `NotificationBell.tsx`: dòng 1 là tên việc (một dòng, có `title`), dòng 2 là nội dung ngắn · thời gian; tên người dài thì chỉ phần tên bị cắt. Bỏ tên dự án, lý do từ chối, trích bình luận và nhãn đỏ "Chưa đọc"; chưa đọc là nền nhạt và chấm xanh 8px. Rộng 380px, "Đánh dấu đã đọc hết" là chữ nhỏ.
- Nhãn đọc màn hình vẫn là câu đầy đủ, thêm "Đã đọc" cho thông báo đã đọc.
- `format.ts`: `formatRelativeTime`, `formatTimestampFull` (giờ Việt Nam). `messages.ts`: câu ngắn và chữ thời gian.
- Test: 1 ca đủ 3 loại với giờ cố định, 1 ca bấm thông báo bình luận, 11 ca biên thời gian; ca từ chối nghiệm thu có sẵn vẫn giữ; ca XSS đổi theo nội dung mới.

## Phần tôi đã sửa / hoàn thiện
Tôi góp ý bảng thông báo rối, chọn chỉ hiện tiêu đề và nội dung ngắn, bấm vào mới xem chi tiết. Phần code do AI viết.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Không ghi nhận | | | |

## Kiểm chứng
- `vitest run src/features/notifications src/shared`: 83/83. `tsc`, `eslint` đạt.
- Chrome thật, Member, 1366×768 và 1920×1080: rộng 380px, mọi dòng cao bằng nhau (61–62px). Đã xem ảnh.
- Hạn chế thấy khi làm: bình luận xếp cũ trước, chia trang 20; việc có trên 20 bình luận thì bình luận vừa được thông báo nằm ở trang sau. Không sửa vì ngoài plan.
