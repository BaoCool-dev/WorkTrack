---
title: Ghi đúng thực trạng E2E và bỏ yêu cầu mở artboard
date: 2026-12-26
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: docs
scope: docs/testing, frontend/CLAUDE.md, ui-reviewer
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Sửa ba chỗ tài liệu chưa khớp repo: E2E đang đi tay (chưa có test Playwright tự động), và hai chỗ còn bảo mở artboard thì đổi thành bám `docs/design/design-system.md`. Không đổi code.

## Prompt đã dùng
> Tạo nhánh mới từ origin/main mới nhất, chỉ sửa tài liệu, mở PR, không merge:
> - docs/testing/test-design-standard.md dòng 14: ghi đúng thực tế là E2E đang đi tay, chưa có test Playwright tự động, khớp với CONTRIBUTING.
> - frontend/CLAUDE.md dòng 16 và .claude/agents/ui-reviewer.md dòng 12: đổi chỗ bảo mở artboard thành bám docs/design/design-system.md.
> Tìm trong docs/testing còn câu nào khác nói đã có E2E tự động thì báo tôi, chưa sửa. Kèm entry nhật ký AI theo quy định, phần "Phần tôi đã sửa" để tôi điền. Báo CI khi xong.

## Nội dung AI tạo ra
- `docs/testing/test-design-standard.md` dòng 14: bỏ Playwright khỏi danh sách test tự động, ghi E2E đi tay qua Playwright MCP, chưa có test Playwright tự động.
- `frontend/CLAUDE.md` dòng 16: đọc `design-system.md` trước khi làm màn hình (§9, §4, §5–§7, §8); bỏ câu "không chép HTML inline style" vì không còn HTML artboard để chép.
- `.claude/agents/ui-reviewer.md` dòng 12: đối chiếu với `design-system.md` thay cho file artboard.

## Phần tôi đã sửa / hoàn thiện
Tôi yêu cầu sửa tài liệu kiểm thử cho đúng thực tế là E2E đang đi tay, chưa có test Playwright tự động, và đã đọc lại thay đổi trước khi gộp.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Bản đầu của hai dòng thay artboard chỉ trỏ §4–§8, bỏ sót §10 | Không đối chiếu §7 với §10: §7 còn checkbox "Trả thẻ về cột Đang làm" và hộp thoại "Để sau / Vẫn chuyển" mà §10 đã bỏ | Skill `code-review` | Thêm "chỗ nào mâu thuẫn thì §10 thắng" vào cả hai dòng |

## Kiểm chứng
- `make lint` xanh.
- `make test`: Go xanh; Vitest đỏ 4/849 (không tìm thấy phần tử) ở `TransferProjectsDialog`, `KanbanBoard`, `Review`, `TaskFormConflict`. Chạy riêng 4 file đó với 2 worker thì 74/74 xanh; PR không đổi code nên xem là test chập chờn, chưa sửa.
- `git grep` trong `docs/testing`: không thấy câu nào khác nói đã có E2E tự động.
