---
title: tắt JIT của PostgreSQL trên môi trường triển khai
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: NFR-01, NFR-02
---

## Mục tiêu
Tắt JIT của PostgreSQL trên web thật, theo kết quả đo tải ngày 24/12/2026 (`docs/testing/evidence/load/ket-qua-do-tai.md`) [NFR-01][NFR-02].

## Prompt đã dùng
> Tôi duyệt merge kết quả đo tải và tắt JIT trên web thật (worktrackvn.com). Vòng dùng thử diễn ra tối nay nên phải giữ web ổn định. 1. Tạo nhánh mới từ origin/main mới nhất, cherry-pick 8d20199. [...] 2. Trong docker-compose.prod.yml, ngay dưới image: postgres:16-alpine, thêm: command: ['postgres', '-c', 'jit=off'] Không đổi gì khác. Chạy docker compose config, make lint, make test. 3. Đọc workflow deploy, nói rõ merge vào main có tự deploy không và container nào bị tạo lại. Đưa tôi xem diff so với origin/main, rồi CHỜ tôi đồng ý. [rút gọn]

## Nội dung AI tạo ra
- `deploy/docker-compose.prod.yml`: thêm một dòng `command` cho service `postgres`.

## Phần tôi đã sửa / hoàn thiện
Các quyết định tôi đã chốt với Claude (ghi theo yêu cầu của tôi):
- Duyệt tắt JIT trên web thật theo kết quả đo tải, chỉ thêm một dòng cấu hình, không đổi gì khác.
- Yêu cầu nói rõ merge có tự deploy không, container nào bị tạo lại, và cho xem diff trước khi tôi đồng ý.
- Tôi không tự sửa tay dòng code nào. Khi có lỗi, tôi nêu ý tưởng để Claude sửa và chạy lại, đọc kết quả test thấy ổn mới chốt. Tôi đã đọc hết diff.

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|

## Kiểm chứng
- `docker compose config` (giá trị giả) hợp lệ; so với `origin/main` chỉ khác phần `command` của `postgres`.
- `make lint` xanh; `make test` xanh (backend 26 gói, frontend 848/848 test).
- Lúc commit chưa deploy lên web thật.
