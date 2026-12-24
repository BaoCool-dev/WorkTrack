---
title: ly do story point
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
Phân rã công việc: mỗi việc có thêm lý do ngắn vì sao được số Story Point đó, kèm giờ quy đổi [CF-12][UC09].

## Prompt đã dùng
> Đọc ~/Downloads/prompt-sua-truoc-sus.md và làm đúng theo đó, đủ 7 phần. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt): PHẦN 6. Thêm trường lý do vào prompt, schema trả về, kiểm tra kết quả, DTO, API, tài liệu API và bản AI giả lập. Lý do thiếu hoặc quá dài thì vẫn nhận việc đó, KHÔNG hủy kết quả, KHÔNG gọi lại AI. Lý do chỉ để xem trước, không lưu vào CSDL hay nhật ký AI.

## Nội dung AI tạo ra
- Backend: `storyPointReason` trong prompt, schema Gemini, `parseDecompose`, `ValidateAIDraftTasks`, DTO và bản giả lập. Luật Story Point giữ nguyên.
- Giao diện: dưới mỗi việc có giờ quy đổi theo cấu hình và lý do. Tự đổi Story Point thì ghi rõ lý do là của mức AI đề xuất ban đầu. Ghi chú chung ở đầu danh sách.
- Lý do không gửi lên khi tạo việc, không có trong `ai_usage_log`.
- Tài liệu: `docs/review/10-tro-ly-ai.md`, `docs/testing/manual-test-guide.md`, skill `gemini-ai`, một dòng mục C ở `docs/decisions.md`.

## Phần tôi đã sửa / hoàn thiện
Tôi đề xuất AI giải thích vì sao chọn số Story Point và duyệt mở backend cho việc này. Phần code do AI viết.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|

## Kiểm chứng
- Backend: ca mới cho domain, Gemini, API đỏ trước khi sửa (chưa biên dịch được), xanh sau khi sửa. `go test ./internal/...` và `golangci-lint` sạch.
- Giao diện: 3 ca mới đỏ trước, xanh sau. `vitest run`: 733 ca, `tsc`, `eslint` sạch.
- Một ca ở `Review.test.tsx` đỏ một lần do quá giờ chờ khi chạy cùng lint và kiểm kiểu; chạy lại riêng thì đạt.
- Gọi Gemini thật: CHƯA XÁC MINH, môi trường không có `GEMINI_API_KEY`.
