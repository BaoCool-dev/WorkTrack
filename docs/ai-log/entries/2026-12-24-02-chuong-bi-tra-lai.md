---
title: chuong bi tra lai
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-07, CF-09, UC05
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Bấm thông báo "bị trả lại" trong 30 giây sau khi vừa xem việc đó thì hộp chi tiết phải hiện cột mới và lý do từ chối [CF-07][CF-09][UC05].

## Prompt đã dùng
> Trên nhánh fix/chot-ui. Không sửa backend, không push, không merge, không deploy, không in key.
> Nghi vấn: Member vừa xem một việc, trong 30 giây bấm thông báo "bị trả lại" của việc đó thì hộp chi tiết hiện cột cũ và thiếu lý do từ chối (NotificationBell.tsx).
> 1. Viết test tái hiện trước. Không tái hiện được thì dừng, báo lại, không sửa.
> 2. Tái hiện được: sửa nhỏ nhất để khi bấm thông báo thì dữ liệu của việc đó được tải lại. Xem commit 4a3eb8f để làm cùng cách.
> 3. Chạy lint, typecheck, format:check, build, npm test. Thử trên trình duyệt với 2 tài khoản Manager và Member. Ghi nhật ký AI, để trống "Phần tôi đã sửa", rồi commit.

## Nội dung AI tạo ra
- `frontend/src/features/notifications/components/NotificationBell.tsx`: khi bấm một thông báo thì đánh dấu cũ `taskKeys.detail(id)` trước khi mở hộp chi tiết. Khóa này bao cả lịch sử nghiệm thu, bình luận, việc con và giờ làm.
- `frontend/src/features/notifications/components/NotificationBell.test.tsx`: 1 test tái hiện (xem việc, đóng, bị từ chối, bấm thông báo). Test dùng `AppProviders` thật vì `renderApp` có staleTime 0 nên không thấy được lỗi cache.

## Phần tôi đã sửa / hoàn thiện
Tôi duyệt sửa lỗi này trước khi chốt giao diện, với điều kiện phải có test tái hiện được lỗi rồi mới sửa. Phần code do AI viết.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Lần chạy đầu test tái hiện đỏ sai lý do: không tìm thấy nút mở việc | AI đoán tên nút là tên công việc, thực tế là "Xem chi tiết …" | Đọc thông báo lỗi của test, không chỉ nhìn màu đỏ | Dùng `messages.tasks.list.open(...)`; chạy lại thì đỏ đúng chỗ (không thấy cột "Đang làm") |
| Lần chạy đầu script trình duyệt dừng ở bước kéo thẻ | Script kéo lần hai quá nhanh | Xem ảnh chụp lúc lỗi, thẻ còn ở "Đang làm" | Chờ và kéo lại trong script, không sửa code |

## Kiểm chứng
- Test mới: đỏ trước khi sửa, xanh sau khi sửa. `npm test`: 55 file, 673/673 đạt. `lint`, `typecheck`, `format:check`, `build`: đạt. Không chạy lint/test backend vì không sửa backend.
- Chrome thật, stack riêng `worktrack-e2e`, hai cửa sổ Manager và Member, Member đứng ở "Công việc của tôi", bấm thông báo dưới 1 giây sau khi đóng hộp chi tiết:
  - Bản web cũ: cột "Chờ nghiệm thu", "Chưa có lần nghiệm thu nào".
  - Bản đã sửa: cột "Đang làm", có dòng "Từ chối" kèm lý do. Đã tự xem hai ảnh chụp.
- Skill `code-review` (mức low) trên diff: không có phát hiện quan trọng.
