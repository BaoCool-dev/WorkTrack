---
title: chấp nhận gợi ý người nhận không ghi đè thay đổi của người khác
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-12, CF-06, UC09
---

## Mục tiêu
Sửa lỗi C1 (mức Cao): Manager bấm Chấp nhận ở Gợi ý người nhận thì người nhận, mô tả, Story Point mà người khác vừa đổi bị thay bằng bản cũ trên màn hình [CF-12][CF-06].

## Prompt đã dùng
> Đọc ~/Downloads/prompt-sua-dot-cuoi.md và làm đúng theo đó, đủ 8 phần. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt) [rút gọn]:
> PHẦN 1. C1 (Cao). Trước khi giao, tải lại việc và so với lúc mở gợi ý. Đã có người nhận hoặc nội dung đã đổi thì KHÔNG ghi đè, báo rõ và cho xem dữ liệu mới. Chỉ đổi người nhận, không gửi lại mô tả hay Story Point cũ. Rà mọi chỗ khác cũng ghi lại toàn bộ công việc từ bản đang mở, sửa cùng cách.

## Nội dung AI tạo ra
- `SuggestAssigneeSection.tsx` (mới): nhớ bản lúc mở gợi ý, tải bản mới nhất trước khi giao, khác thì không ghi mà liệt kê trường đã đổi. Dùng lại `findConflict`, `TaskConflictNotice`, `useFetchLatestTask` của form Sửa.
- `AiSuggestAssignees.tsx`: báo ra ngoài lúc mở gợi ý; câu lỗi khi giao chuyển lên trên danh sách và tự cuộn tới.
- `TaskDetailDialog.tsx`: dùng thành phần mới. Rà lại: chỉ có form Sửa và nút Chấp nhận gọi `PUT /tasks/{id}`, không còn chỗ thứ ba.
- `SuggestAssigneeConflict.test.tsx`: 5 ca.

## Phần tôi đã sửa / hoàn thiện
Lỗi do AI tìm ra khi rà soát, theo yêu cầu rà soát của tôi. Tôi duyệt kế hoạch sửa. Phần code do AI viết.

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Bản sửa đầu làm mất câu báo khi việc vừa hoàn thành | Khối gợi ý bị ẩn theo cột ngay khi dữ liệu mới về, câu báo nằm trong khối đó | Test "việc vừa hoàn thành" đỏ | Giữ khối, chỉ ẩn nút gợi ý |

## Kiểm chứng
- 4 trong 5 ca mới đỏ trước khi sửa, cả 5 xanh sau khi sửa. Test `features/tasks`: 244 đạt. `tsc`, `eslint` sạch.
- Còn khe rất hẹp giữa lúc tải lại và lúc ghi, vì API chưa nhận `version` (mục B1 của báo cáo rà soát).
