---
name: implement-ticket
description: Quy trình bắt buộc khi bắt đầu làm một issue, user story, use case hoặc tính năng mới của WorkTrack (backend Go hoặc frontend React). Dùng khi người dùng nói "làm issue #..", "làm UC..", "cài đặt CF-..", "code tính năng ..".
---

# Quy trình làm một việc

Làm đúng thứ tự. Không bỏ bước.

## 0. Đúng nhánh
- Đang ở nhánh `fix/<ten>` tạo từ `release/v1` (`./scripts/fix.sh moi <ten>`, xem `CLAUDE.md` §7d). Đang ở `release/v1` hoặc `main` → dừng, nhắc người dùng. (Chế độ tự chạy: tự tạo nhánh, theo CLAUDE.md §7c.)

## 1. Hiểu việc
1. Nếu có số issue: `gh issue view <số>` để đọc nội dung thật. Không đoán nội dung issue.
2. Tìm mã yêu cầu (CF-xx, UCxx, YCCN-xx, Rxx) và đọc đoạn tương ứng trong `docs/requirements/`.
3. Kiểm tra việc có thuộc **Lõi** (CF-01..CF-12) không. Nếu là **Mở rộng** hoặc **Ngoài phạm vi** → dừng, báo người dùng.
4. Gặp lựa chọn nghiệp vụ hoặc phân quyền chưa có trong `docs/decisions.md` mục A/B (tra bằng grep) → dừng và hỏi một lần, kèm phương án. Chế độ tự chạy: ghi vào 'Cần anh quyết' theo CLAUDE.md §7c.

## 2. Lập kế hoạch theo CLAUDE.md §7 (trình plan, chờ người dùng duyệt rồi mới code)
- Theo đúng cỡ việc và 4 bước ở CLAUDE.md §7. Lát dọc = mỗi lát đi qua UI–API–DB và chạy được một mình.

## 3. Test trước
- Domain/use case: test table-driven ở trạng thái đỏ.
- API: test `httptest` cho 2xx, 400, 401, 403.
- FE: test RTL + MSW cho trạng thái tải/rỗng/lỗi/thành công.

## 4. Code
- Theo skill `go-backend`, `db-migration-sqlc`, `react-feature`, `worktrack-domain`.
- Tra API thư viện bằng Context7 khi không chắc (pgx, sqlc, chi, coder/websocket, TanStack Query, Tailwind v4).

## 5. Kiểm tra
- Theo mục 'Trước khi báo xong' ở CLAUDE.md §7 (make lint, make test, skill code-review, báo cáo 3 mục, ai-usage-log). Không mở PR; người dùng chốt bằng fix.sh.

## 6. Kết thúc
- Như mục 5.
