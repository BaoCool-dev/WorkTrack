---
title: form sua khong ghi de
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-06, UC05
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Lỗi L1 (mức Cao): form Sửa công việc ghi đè im lặng thay đổi của người khác [CF-06][UC05].

## Prompt đã dùng
> Đọc ~/Downloads/prompt-sua-truoc-sus.md và làm đúng theo đó, đủ 7 phần. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt): PHẦN 1. Trước khi lưu, tải lại việc đó và so với lúc mở form. Người khác đã đổi thì KHÔNG ghi đè: báo rõ trường nào đã đổi, cho chọn tải dữ liệu mới hoặc quay lại, giữ nội dung đang nhập.

## Nội dung AI tạo ra
- `model/taskConflict.ts`: so 6 trường của form giữa bản lúc mở và bản mới nhất; gộp bản mới với phần người dùng tự sửa.
- `TaskFormDialog`: tải lại việc trước khi PUT; có người đổi thì hiện hộp hỏi "Tải dữ liệu mới" hoặc "Quay lại". Tải lỗi thì không ghi.
- `TaskConflictNotice`: liệt kê trường đã đổi kèm giá trị mới, nhắc trường cả hai cùng sửa.
- API không cho gửi riêng trường đã sửa (PUT thay toàn bộ, không nhận `version`) nên vẫn gửi đủ trường.

## Phần tôi đã sửa / hoàn thiện
Lỗi do AI tìm ra khi rà soát, theo yêu cầu rà soát của tôi. Tôi duyệt kế hoạch sửa. Phần code do AI viết.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|

## Kiểm chứng
- 5 ca mới ở `TaskFormConflict.test.tsx`: 4 đỏ trước khi sửa, 5 xanh sau khi sửa. `vitest run src/features/tasks`: 226/226.
- `tsc`, `eslint` sạch.
- Còn khe rất hẹp giữa lúc kiểm và lúc ghi, chỉ chặn hẳn được khi API nhận `version` (B1 trong báo cáo rà soát).
