---
title: ly do goi y hien ten
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-12, UC09
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Lý do gợi ý người nhận hiện tên người thay cho mã "U1", "U2" [CF-12][UC09].

## Prompt đã dùng
> Đọc ~/Downloads/prompt-sua-truoc-sus.md và làm đúng theo đó, đủ 7 phần. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt): PHẦN 5. Sau khi nhận kết quả AI, server thay mã bằng tên đúng người. Không nhầm U1 với U10. Mã lạ thì thay bằng "ứng viên khác". Giữ nguyên việc KHÔNG gửi tên thật cho Gemini.

## Nội dung AI tạo ra
- `domain.NameAIRefs`: đổi mã trong câu thành họ tên, lấy trọn dãy số của mã.
- `ai.Service.SuggestAssignees`: đổi tên sau khi AI trả lời, trước khi cắt lý do còn 500 ký tự.
- Cập nhật `docs/review/10-tro-ly-ai.md`.

## Phần tôi đã sửa / hoàn thiện
Tôi duyệt mở backend để sửa lỗi này. Phần code do AI viết.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|

## Kiểm chứng
- 10 ca domain (U1, U10, nhiều mã trong một câu, mã lạ) và 1 ca use case, đỏ trước khi sửa, xanh sau khi sửa.
- Ca use case kiểm luôn dữ liệu gửi AI không chứa tên thật.
