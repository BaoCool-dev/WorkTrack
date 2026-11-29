# Quy trình tự sửa → nhật ký tự cập nhật → chốt → lên main

Dùng sau khi đã gộp đủ chức năng vào `release/v1`, trong giai đoạn bạn đọc lại code theo `docs/review/` và sửa những chỗ muốn sửa.

```text
release/v1 ──┬── fix/cong-thuc-tuan-thu ── (bạn sửa, luu, luu…) ──chot──┐
             ├── fix/r02-story-point     ── (chưa ưng → bo)               │
             └──────────────────────────────────────────────── release/v1 ◀┘ ──len-main──▶ PR ──▶ main
```

## Lệnh

| Việc | Lệnh | Điều gì xảy ra |
|---|---|---|
| Bắt đầu sửa một chỗ | `./scripts/fix.sh moi cong-thuc-tuan-thu` | Tạo nhánh `fix/cong-thuc-tuan-thu` từ `release/v1`, bật git hooks |
| Lưu phần đã sửa | `./scripts/fix.sh luu "fix(reports): bỏ việc không hạn khỏi mẫu số [CF-10]" "Theo mục 4.2.6 của quyển; đã chạy test report"` | Commit có `Human-Edit: yes`. Hook `post-commit` tự ghi commit này (tiêu đề, lý do, file, số dòng) vào mục **Phần tôi đã sửa / hoàn thiện** của entry AI Usage Log liên quan, rồi tạo thêm commit `docs(ai-log): …` |
| Chạy kiểm tra | `./scripts/fix.sh kiem` | `run-all-tests.sh` + `ai_log.py check` |
| Chốt phần đã ưng | `./scripts/fix.sh chot` | Test trên nhánh sửa → gộp `--no-ff` vào `release/v1` → test lại. Sau đó `git push origin release/v1` |
| Bỏ phần chưa ưng | `./scripts/fix.sh bo fix/<ten>` | Xóa nhánh ở máy (hỏi xác nhận). `release/v1` không bị đụng |
| Xem tình hình | `./scripts/fix.sh trangthai` | Nhánh chưa chốt, đã chốt, các lần tự sửa chưa lên main |
| Lên main | `./scripts/fix.sh len-main` | Test + kiểm nhật ký → push `release/v1` → tạo/cập nhật PR `release/v1 → main` kèm checklist → hỏi gõ `main` để gộp (hoặc để sau, bấm Merge trên GitHub) |

## Nhật ký tự cập nhật thế nào?

- Entry được chọn theo thứ tự: trailer `AI-Log:` bạn tự thêm vào commit → nếu không có, entry của **commit AI gần nhất từng sửa các file đó** (ví dụ sửa `domain/report.go` thì vào entry `feature-reports`).
- Mỗi commit một dòng trong khối `<!-- human-edits:start/end -->`; chạy lại không bị trùng.
- **Lý do bạn viết ở tham số thứ hai chính là nội dung "vì sao" trong nhật ký** — viết như đang giải thích cho giảng viên.
- Muốn tự chọn entry: thêm dòng `AI-Log: docs/ai-log/entries/<file>.md` cuối commit message, hoặc ghi tay: `python3 scripts/ai-log/ai_log.py human-note --entry <file> <commit>`.
- Tắt tạm cho một commit: `WT_AILOG_AUTO=0 git commit …`.

## Nhờ Claude Code sửa thì sao?

Vẫn làm trên nhánh `fix/<ten>`. Phần Claude viết được commit với `AI-Assisted` + `AI-Log` như mọi khi (skill `ai-usage-log`). Phần **bạn** chỉnh lại sau đó thì lưu bằng `fix.sh luu` → thành `Human-Edit`. Hai loại không lẫn nhau — đây chính là bằng chứng "phần AI làm / phần tôi làm" khi vấn đáp.

## Vì sao lên main qua Pull Request?

Metric M23 (≥ 90% thay đổi đi qua PR có review). PR `release/v1 → main` có checklist review và CI chạy lại. `main` chỉ nhận merge commit từ PR — không commit thẳng.
