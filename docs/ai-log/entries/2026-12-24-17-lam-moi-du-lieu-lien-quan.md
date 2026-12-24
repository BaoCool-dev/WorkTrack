---
title: lam moi du lieu lien quan
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-03, CF-04, CF-07, CF-09, CF-10, CF-13
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Lỗi L4: màn hình giữ số liệu cũ tới 30 giây sau khi ghi [CF-03][CF-04][CF-07][CF-09][CF-10].

## Prompt đã dùng
> Đọc ~/Downloads/prompt-sua-truoc-sus.md và làm đúng theo đó, đủ 7 phần. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt): PHẦN 2. Làm mới đúng dữ liệu liên quan sau khi ghi (báo cáo, số việc con, tên cột, các nút), theo danh sách trong báo cáo.

## Nội dung AI tạo ra
- Nghiệm thu, sửa việc: báo cáo tính lại.
- Thêm, chuyển, xóa việc con: làm mới việc cha, thẻ Kanban, danh sách việc, Công việc của tôi, báo cáo.
- Kéo thẻ (tự kéo hoặc người khác kéo): tab Công việc và báo cáo thành cũ; bảng Kanban không tải lại.
- Đổi cột, đổi trạng thái dự án: làm mới công việc và báo cáo. Kết thúc chu kỳ: làm mới báo cáo.

## Phần tôi đã sửa / hoàn thiện
Lỗi do AI tìm ra khi rà soát, theo yêu cầu rà soát của tôi. Tôi duyệt kế hoạch sửa. Phần code do AI viết.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Test của `useUpdateColumn` gọi mutation hai lần, lần sau không có máy chủ giả | Bọc `mutateAsync` trong `waitFor` nên bị thử lại | Chạy test thấy lỗi MSW không khớp handler | Gọi thẳng `await mutateAsync` |

## Kiểm chứng
- 7 ca mới đỏ trước khi sửa, xanh sau khi sửa. `vitest run`: 723/723. `tsc`, `eslint` sạch.
