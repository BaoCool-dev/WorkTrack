---
title: Nút hiện/ẩn mật khẩu ở ô mật khẩu (đăng nhập, kích hoạt)
date: 2026-11-30
tool: Claude (claude.ai, kết nối máy)
model: claude-opus-5-5
surface: claude.ai
type: code
scope: màn Đăng nhập, Kích hoạt tài khoản
---

## Mục tiêu
Người dùng tự phát hiện khi kích hoạt tài khoản thật trên bản deploy: không xem lại được mật khẩu vừa gõ, dễ gõ sai ở cả hai ô. Yêu cầu thêm nút hiện/ẩn mật khẩu.

## Prompt đã dùng
> ban nghi nen them mot nut co the xem hien an mat khau khong. Toi nghi nen co

## Nội dung AI tạo ra
- `shared/ui/Input.tsx`: khi `type="password"` thì có nút con mắt (lucide `Eye`/`EyeOff`) ở mép phải, bấm để đổi `type` giữa `password` và `text`. Nút là `type="button"` (không submit form), có `aria-label` "Hiện mật khẩu"/"Ẩn mật khẩu", `aria-pressed`, `aria-controls`. Ô khác giữ nguyên markup cũ.
- Áp dụng tự động cho mọi ô mật khẩu: Đăng nhập và hai ô ở Kích hoạt tài khoản (mỗi ô bật/tắt riêng).
- `messages.ts`: thêm `common.showPassword`, `common.hidePassword`.
- `ui.test.tsx`: 2 test (bấm hiện → `text`, bấm ẩn → `password`; ô thường không có nút).

## Phần tôi đã sửa / hoàn thiện
**Các lần tự sửa (tự ghi từ commit Human-Edit):**
<!-- human-edits:start -->
- 13/12/2026 `8350a4f` — **docs(ai-log): duyệt phần tự sửa 2026-11-30-01-hien-mat-khau**
  File: (không đổi mã)
<!-- human-edits:end -->

(Câu chữ do Claude tổng hợp từ lịch sử git ngày 2026-12-13; tôi đã đọc và duyệt.)
Tôi đã đọc và dùng nguyên bản AI tạo, không chỉnh sửa riêng.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI

| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Bản đầu bọc mọi ô nhập trong `div.relative`, làm ô thường mất chiều rộng đầy đủ | AI quên rằng ô nhập chỉ giãn full chiều ngang nhờ là con trực tiếp của `flex-col` | AI tự rà lại diff trước khi commit | Chỉ bọc khi là ô mật khẩu; ô thường giữ markup cũ |
| `onClick={() => setShown(...)}` vi phạm luật lint `no-confusing-void-expression` | Không đối chiếu cấu hình ESLint của dự án | Chạy `eslint` | Thêm ngoặc nhọn cho thân hàm |

## Kiểm chứng
- `tsc --noEmit` (tsconfig.app.json) sạch; `eslint`, `prettier --check` sạch cho các file đã sửa.
- **Chưa** chạy `vitest` (node_modules trên máy là bản macOS, máy ảo Linux không chạy được) — người dùng chạy `npm test` hoặc `./scripts/run-all-tests.sh` trước khi chốt.
- Người dùng kiểm tay: mở /login và /activate, bấm con mắt ở từng ô.
