---
title: log gio tren dong viec con
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-07, CF-08, UC07
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Đọc được trọn tên việc con và log giờ thẳng cho việc con ngay trên dòng của nó [CF-07][CF-08][UC07].

## Prompt đã dùng
> Đọc docs/review/ke-hoach-sua-giao-dien.md và làm đúng theo đó, đủ 13 phần, chế độ tự chạy. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt): Phần 8. Việc con (`SubtasksSection.tsx`).

## Nội dung AI tạo ra
- `SubtasksSection.tsx`: tên việc con tối đa 2 dòng; người nhận chỉ còn hình đại diện (chưa có người nhận thì vòng nét đứt), `title` và nhãn đọc màn hình là tên đầy đủ; nút đồng hồ "Log giờ cho <tên>" chỉ hiện khi được log giờ và việc chưa khóa.
- `TaskDetailDialog.tsx`: nhớ việc đang ghi giờ; đóng hộp thì focus về đúng nút đã bấm.
- `LogTimeDialog.tsx`: `initialTargetId` để chọn sẵn việc con; việc chọn sẵn không bị tính là đã sửa.
- Test: 3 ca mới ở `TimeLog.test.tsx`; 1 ca ở `TaskCollab.test.tsx` đổi cách tìm tên người nhận từ chữ sang nhãn của hình.

## Phần tôi đã sửa / hoàn thiện
Tôi hỏi giờ của việc con có tính vào việc cha không, từ đó thống nhất thêm nút log giờ. Phần code do AI viết.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Không ghi nhận | | | |

## Kiểm chứng
- `vitest run src/features/tasks`: 219/219. `tsc`, `eslint` đạt.
- Chrome thật, Member, 1366×768 và 1920×1080: tên dài 110 ký tự hiện đủ trong 2 dòng. Log 0,5 giờ cho một việc con: dòng việc con đổi thành "Đã log 0,5h", sidebar đổi 18,3h → 18,8h, focus về đúng nút đồng hồ.
