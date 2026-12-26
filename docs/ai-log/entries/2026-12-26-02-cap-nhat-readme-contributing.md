---
title: Cập nhật README, CONTRIBUTING và tài liệu liên quan cho khớp repo
date: 2026-12-26
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: docs
scope: README, CONTRIBUTING, CLAUDE.md, docs
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Cập nhật `README.md` và `CONTRIBUTING.md` cho khớp repo hiện tại, mọi câu kiểm được trong repo. Sau đó mở rộng sang `CLAUDE.md`, `docs/README.md`, `docs/setup.md`, `docs/deploy.md`, `docs/design/README.md`, `docs/design/design-system.md`. Không đổi code.

## Prompt đã dùng
> Cập nhật README.md và CONTRIBUTING.md cho khớp repo hiện tại. Chỉ sửa hai file này. Tạo nhánh docs/cap-nhat-readme-contributing từ origin/main mới nhất, mở PR, KHÔNG merge.
> Nguyên tắc: mọi câu phải kiểm được trong repo. Không đoán số liệu; chỗ nào không chắc thì liệt kê cho tôi. Không ghi mật khẩu, IP máy chủ, thông tin cá nhân. Đọc đúng file cần, không quét cả repo.
> README: Bỏ "Đang thiết lập dự án", ghi trạng thái thật. […] CONTRIBUTING: Giữ cấu trúc, số mục và mã metric. Đối chiếu từng quy tắc với code, CI, Makefile. […] Quy tắc nào code chưa tuân thủ thì báo tôi, không tự hạ chuẩn. [rút gọn]

Người dùng đồng ý thêm entry này làm file thứ ba của PR (hook `commit-msg` yêu cầu).

> Tôi đồng ý mở rộng phạm vi PR 44, chỉ sửa tài liệu:
> - docs/deploy.md: sửa "repo private" thành public.
> - CLAUDE.md, docs/README.md, docs/setup.md: bỏ hoặc sửa các chỗ nhắc 13 artboard không còn trong repo.
> Giữ nguyên mọi thứ khác, cập nhật entry nhật ký AI cho khớp. Không sửa code, không merge. […] [rút gọn]

> Đồng ý thêm 2 file vào PR 44: docs/design/README.md và docs/design/design-system.md. Bỏ các chỗ nhắc artboard không có trong repo; câu yêu cầu mở artboard khi làm từng màn hình thì đổi thành bám theo design-system.md. Giữ nguyên quy tắc thiết kế khác. […] [rút gọn]

## Nội dung AI tạo ra
- `README.md`: viết lại trạng thái, link web, tính năng theo CF, kiến trúc, cách chạy, kiểm thử, CI/CD, bảng tài liệu.
- `CONTRIBUTING.md`: giữ cấu trúc và số mục; sửa cách gộp PR (merge commit), test tích hợp, E2E theo thực tế, nơi khai báo gói cốt lõi, bcrypt, và thay các ví dụ trỏ tới file/tên không tồn tại bằng tên có thật.
- `docs/deploy.md`: "repo private" thành "repo public".
- `CLAUDE.md` (§3, §7), `docs/README.md`, `docs/setup.md` (§8): bỏ các chỗ nhắc 13 artboard không có trong repo.
- `docs/design/README.md`: bỏ danh sách file artboard, trỏ về `design-system.md`.
- `docs/design/design-system.md`: phần đầu, tiêu đề §7, bảng §9 (bỏ tên file artboard, giữ màn hình, feature, vai trò) và cách gọi ở §10; không đổi quy tắc thiết kế.

## Phần tôi đã sửa / hoàn thiện
Tôi yêu cầu cập nhật tài liệu cho khớp repo hiện tại, quyết định phạm vi sửa, chọn bỏ các chỗ nhắc 13 artboard không còn dùng, và đã đọc lại README, CONTRIBUTING trước khi gộp.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|

## Kiểm chứng
- Độ phủ chạy lại: 91,3% (2471/2705); từ `e42e37e` tới `origin/main` chỉ đổi file trong `docs/`.
- Script đối chiếu: mọi đường dẫn (trừ mẫu đặt tên) tồn tại, mọi lệnh `make` có trong `Makefile`.
- `https://worktrackvn.com/` trả 200, `/healthz` trả `{"status":"ok"}`.
- `make lint` xanh. `make test`: Go xanh; Vitest lần 1 đỏ 4/849, lần 2 đỏ 1/849 (`TimeLog.test.tsx`, không tìm thấy phần tử kịp thời gian chờ). PR không đổi code; chạy riêng file đó thì 30/30 xanh, tức test chập chờn; chưa sửa test này.
