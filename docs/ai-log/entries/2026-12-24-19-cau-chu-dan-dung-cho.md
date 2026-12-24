---
title: cau chu dan dung cho
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-04, CF-06, CF-10
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Lỗi L8: câu chữ dẫn sai chỗ hoặc lệch tên gọi, gồm cả nội dung hướng dẫn "?" [CF-04][CF-06][CF-10].

## Prompt đã dùng
> Đọc ~/Downloads/prompt-sua-truoc-sus.md và làm đúng theo đó, đủ 7 phần. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt): PHẦN 4. Sửa các câu chữ dẫn sai chỗ, rà cả nội dung hướng dẫn "?".

## Nội dung AI tạo ra
- Chưa có việc đang làm: dẫn tới dự án để nhận việc, không dẫn tới Công việc của tôi.
- Bỏ tên "Backlog" (cột mặc định là "Tồn đọng" và đổi tên được). "Manager", "Admin" thành "Quản lý dự án", "Quản trị viên".
- Nhãn chung: dẫn đúng menu Cấu hình › Nhãn. Hướng dẫn Kanban: nút + chỉ có ở cột đầu tiên.
- `messages.test.ts`: chặn các tên cũ quay lại.
- Câu chữ từ backend ("Manager", "Cần làm") chưa sửa vì backend chỉ mở cho phần 5 và 6.

## Phần tôi đã sửa / hoàn thiện
Lỗi do AI tìm ra khi rà soát, theo yêu cầu rà soát của tôi. Tôi duyệt kế hoạch sửa. Phần code do AI viết.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Đổi câu chữ làm đỏ test hộp khóa tài khoản | Test ghi cứng câu cũ, không tìm trước khi sửa | `vitest run` toàn bộ | Đổi câu mong đợi theo tên vai trò mới |

## Kiểm chứng
- 4 ca mới đỏ trước khi sửa, xanh sau khi sửa. `vitest run`: 730 ca, 1 ca đỏ do câu ghi cứng, đã sửa và chạy lại xanh. `tsc`, `eslint` sạch.
