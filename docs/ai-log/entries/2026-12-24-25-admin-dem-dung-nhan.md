---
title: Quản trị viên thấy đúng số công việc của nhãn
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-06, UC11
---

## Mục tiêu
Sửa lỗi T1: Quản trị viên thấy mọi nhãn có 0 công việc nhưng bấm xóa thì bị chặn vì nhãn đang dùng [CF-06].

## Prompt đã dùng
> Đọc ~/Downloads/prompt-sua-dot-cuoi.md và làm đúng theo đó, đủ 8 phần. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt) [rút gọn]:
> PHẦN 2. T1. Hiện đúng số việc đang gắn nhãn theo SQL, khớp với luật chặn xóa. Không làm lộ tên dự án hay công việc mà vai trò đó không được xem.

## Nội dung AI tạo ra
- `application/label/service.go`: ai quản lý danh mục nhãn (quyền `org.manage`: Admin, CEO) thì đếm mọi dự án. Manager, Member vẫn chỉ đếm dự án mình tham gia.
- `db/queries/label.sql`: sửa chú thích cho khớp, câu SQL không đổi (sqlc sinh lại chỉ khác chú thích).
- Không đổi hợp đồng API: vẫn chỉ trả một con số `taskCount`, không có tên dự án hay công việc.
- Test: `TestList_TaskCountScopedToViewer_CF06` đổi kỳ vọng cho Admin; `TestTaskRepo_ServiceFlow_CF06` so số Admin thấy với SQL và kiểm người ngoài dự án vẫn thấy 0.

## Phần tôi đã sửa / hoàn thiện
Lỗi do AI tìm ra khi rà soát, theo yêu cầu rà soát của tôi. Tôi duyệt kế hoạch sửa. Phần code do AI viết.

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Bản cũ (AI viết) cho Admin đếm theo dự án tham gia nên luôn ra 0, test cũ ghi nhận đúng hành vi sai đó | Chỉ nghĩ tới việc không lộ quy mô dự án, quên luật chặn xóa dùng số thật | Thử trên Chrome 24/12, đối chiếu SQL | Đếm theo quyền quản lý danh mục |

## Kiểm chứng
- Hai test đỏ trước khi sửa (Admin thấy 0, SQL là 1), xanh sau khi sửa. Test tích hợp nhãn đạt.
