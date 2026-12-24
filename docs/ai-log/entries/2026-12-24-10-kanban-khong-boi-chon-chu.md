---
title: kanban khong boi chon chu
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-04, UC05
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Kéo trên thẻ không được phép kéo thì chữ cả bảng Kanban không còn bị bôi chọn [CF-04][UC05].

## Prompt đã dùng
> Đọc docs/review/ke-hoach-sua-giao-dien.md và làm đúng theo đó, đủ 13 phần, chế độ tự chạy. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt): Phần 7. Kéo thẻ Kanban.

## Nội dung AI tạo ra
- `KanbanBoard.tsx`: `select-none` ở vùng bảng (bao mọi cột, thẻ và khoảng giữa cột).
- `TaskCard.tsx`: thẻ kéo được có con trỏ bàn tay (nắm lại khi giữ chuột), thẻ không kéo được giữ con trỏ ngón trỏ.
- `KanbanBoard.test.tsx`: 1 test.

## Phần tôi đã sửa / hoàn thiện
Lỗi do AI tìm ra khi rà soát, theo yêu cầu rà soát của tôi. Tôi duyệt kế hoạch sửa. Phần code do AI viết.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Không ghi nhận | | | |

## Kiểm chứng
- Chrome thật, Member, kéo chuột từ thẻ của người khác qua bảng: trước sửa bị chọn 761 ký tự, sau sửa 0. Bấm chuột và phím Enter vẫn mở chi tiết.
- `vitest run src/features/kanban`: 103/103 (gồm test kéo bằng bàn phím và chuột có sẵn). `eslint` đạt.
