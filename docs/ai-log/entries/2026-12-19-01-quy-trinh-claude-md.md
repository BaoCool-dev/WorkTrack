---
title: Đưa quy trình duyệt plan rồi mới code vào CLAUDE.md
date: 2026-12-19
tool: Claude Code
model: claude-opus-5-5
surface: terminal
type: docs
scope: CLAUDE.md §6, §7, §7b, §7c, §8 và skill implement-ticket
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Đưa quy trình duyệt plan rồi mới code vào `CLAUDE.md`, sau khi rà lịch sử PR ngày 18/12. Việc về quy trình làm việc, không gắn mã CF/UC.

## Prompt đã dùng
> Sửa CLAUDE.md theo quy trình mới đã được anh duyệt. Chỉ sửa CLAUDE.md và tạo 1 entry AI log, không đụng file nào khác.
>
> Cách làm: dùng Edit (không dùng script sửa file, không dùng subagent). Mỗi lần đọc tối đa 40 dòng. KHÔNG đọc docs/decisions.md. Không commit, không push.
>
> [rút gọn: prompt kèm sẵn nguyên văn nội dung mới cho §6, §7, §7b, §7c và các bước kiểm tra cuối]
>
> 5) Tạo entry AI log qua skill `ai-usage-log`, chủ đề `quy-trinh-claude-md`. Mục tiêu: đưa quy trình duyệt plan rồi mới code vào CLAUDE.md, sau khi rà lịch sử PR ngày 18/12. Để trống phần "Phần tôi đã sửa / hoàn thiện" cho anh tự điền.

## Nội dung AI tạo ra
Nội dung mới có sẵn nguyên văn trong prompt; trong phiên này AI chỉ chép vào đúng chỗ trong `CLAUDE.md` (33 dòng thêm, 20 dòng bớt) và soạn entry này:
- §6: không đọc cả `docs/decisions.md`, tra bằng `grep` + `sed -n`.
- §7: thay toàn bộ bằng quy trình duyệt plan rồi mới code (cỡ việc, plan 4 bước, khi code, trước khi báo xong).
- §7b: rút gọn, mọi sửa đổi đi theo §7d.
- §7c: thêm đoạn giới hạn chế độ tự chạy vào việc thực hiện plan đã duyệt.
- Đợt 2 (nội dung cũng có sẵn trong prompt): chỉnh §6, đoạn kết thúc nhánh ở §7c, hai dòng ở §8 và tiêu đề bước 2 của skill `implement-ticket` cho khớp §7.
- Đợt 3 (nội dung cũng có sẵn trong prompt):
  - `CLAUDE.md`: §6 tách lựa chọn nghiệp vụ/phân quyền (hỏi) với chi tiết kỹ thuật (tự chọn, ghi mục C); §7 yêu cầu `make lint` + `make test` xanh trước khi báo xong; §7c thắng §7 và các skill khi tự chạy, ghi báo cáo vào entry trước rồi mới commit; §7d cấm Claude chạy cả `fix.sh chot`.
  - Skill `implement-ticket`: thêm ngoại lệ chế độ tự chạy ở mục 0 và 1; mục 2, 5, 6 trỏ về §7 thay vì chép lại quy trình. Dòng "Như mục 5." ở mục 6 do AI thêm để giữ tiêu đề mà không lặp nội dung.

## Phần tôi đã sửa / hoàn thiện
- Lo các PR trước đây do agent chạy rồi tôi merge mà không biết chất lượng ra sao, để lâu có bug sẽ khó tìm. Vì vậy tôi yêu cầu rà lại lịch sử PR trước khi đổi quy trình.
- Tự đề ra quy trình 4 bước (Product review → Kiến trúc → Program design → Lát dọc UI–API–DB có cách kiểm tra), tham khảo từ các blog về làm việc với Agent. Yêu cầu khi dùng Claude Code phải trình plan, tôi duyệt rồi mới code.
- Đọc các góp ý của Claude và giữ lại toàn bộ: mục "Ngoài phạm vi", bảng vai trò × hành động, giới hạn khoảng 400 dòng một nhánh, không để chế độ tự chạy tự quyết nghiệp vụ hay phân quyền.
- Vẫn giữ chế độ tự chạy vì tôi thường cho chạy ban đêm, sáng hôm sau kiểm tra lại để tiết kiệm thời gian. Những gì cần tôi quyết thì agent ghi lại để tôi xem vào buổi sáng.
- Tự đọc lại diff CLAUDE.md, rồi cho agent rà và phân tích lại thêm để hiểu rõ hơn. Qua 3 lần rà, agent phát hiện thêm 18 chỗ lệch giữa CLAUDE.md và skill implement-ticket. Thay vì vá từng chỗ, tôi chốt 3 nguyên tắc chung: chế độ tự chạy thắng; nghiệp vụ và phân quyền thì hỏi, chi tiết kỹ thuật tự chọn; skill chỉ trỏ về CLAUDE.md §7.
- Lần rà cuối còn phát hiện skill feature-gate và scripts/auto-run.sh vẫn ra lệnh push/mở PR từ main. Tôi để sửa ở một nhánh riêng cho đúng phạm vi, và không chạy auto-run.sh cho tới khi sửa xong.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|

## Kiểm chứng
- `grep -n "^## " CLAUDE.md`: đúng thứ tự 1, 2, 3, 4, 5, 6, 7, 7a, 7b, 7d, 7c, 8.
- `CLAUDE.md`: 13.915 → 15.286 byte, 160 → 174 dòng (42 dòng thêm, 28 dòng bớt, tính cả 3 đợt).
- `.claude/skills/implement-ticket/SKILL.md`: 2.597 → 2.200 byte, 43 → 35 dòng (6 dòng thêm, 14 dòng bớt).
- `git diff --stat`: chỉ có `CLAUDE.md` và `SKILL.md` của `implement-ticket`; file mới duy nhất là entry này.
- Không chạy `make lint` / `make test` vì không đổi mã nguồn.
