---
title: chot ui tu kiem tra
date: 2026-12-23
tool: Claude Code
model: claude-opus-5-5
surface: terminal
type: code
scope: CF-04, CF-07, CF-09, CF-10, CF-11, UC05, UC11
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
<!-- 1–2 câu: định làm gì, gắn mã yêu cầu nào -->
Chốt giao diện đợt SUS vòng 1 trên nhánh `fix/chot-ui` (chỉ frontend): S1 hướng dẫn Kanban, S2 Trợ lý AI, S3 Dashboard và báo cáo, S4 đổi nhãn "Tỷ lệ đúng hạn", S5 chữ ở cột Mức giờ, chi tiết công việc 2 cột, bấm thông báo mở công việc, mở `/reports` chỉ xem cho CEO (CF-04, CF-07, CF-09, CF-10, CF-11; UC05, UC11). Sau đó tự kiểm tra toàn bộ 12 luồng trên máy local bằng trình duyệt thật + dữ liệu demo thay cho thử tay, sửa lỗi frontend nhỏ tìm được, rồi commit.

## Prompt đã dùng
<!-- Dán NGUYÊN VĂN prompt chính (lấy từ: python3 scripts/ai-log/ai_log.py prompts --since-last-ai-commit).
     Mỗi prompt một dòng bắt đầu bằng ">". Dài quá thì rút gọn và ghi [rút gọn]. Không dán secret. -->
<!-- Trích từ `ai_log.py prompts --since-last-ai-commit`; các prompt dài chỉ giữ đoạn đầu. -->
> (22/12 03:40) Sửa giao diện WorkTrack một đợt để chốt UI theo góp ý người dùng thử (SUS vòng 1). Phần soát code đã xong và đã duyệt, làm thẳng theo dưới đây. … CHỈ sửa frontend. Không đổi API, CSDL, migration, phân quyền, công thức. [rút gọn]

> (23/12 16:34) WorkTrack (React, TypeScript, Vite; backend Go). Đợt sửa giao diện cuối trước khi đóng băng UI. Có hai việc: (A) mở rộng chi tiết công việc, (B) kiểm tra chuông thông báo có thật sự hoạt động. Mọi phần giao diện khác đã duyệt, không sửa. [rút gọn]

> (23/12 16:54) Mở màn Báo cáo hiệu suất (/reports) cho CEO ở chế độ chỉ xem. Lý do: người dùng thử vai CEO không tìm được người lệch giờ nhiều nhất, vì Dashboard công ty không có số liệu từng người và CEO không vào được /reports. [rút gọn]

> (23/12 17:00) Tự kiểm tra toàn bộ giao diện WorkTrack trên máy local bằng dữ liệu demo, thay cho việc tôi thử tay, rồi commit. Tôi cho phép chạy `make seed` và scripts/seed-demo.sql trên CSDL dev, kể cả việc đặt lại mật khẩu 4 tài khoản mẫu. … Bước 2. Thử từng luồng, mỗi mục chụp một ảnh (12 luồng) … Bước 3. Sửa: lỗi frontend nhỏ, rõ nguyên nhân thì sửa, thêm test … Bước 4. Commit: chỉ khi luồng 1, 3, 4, 5 đạt và test xanh. [rút gọn]

> (23/12 17:39) Thêm nút "?" và phần chỉ từng bước ngay trên màn hình cho WorkTrack (React 19, TypeScript, Vite). … ## Phần 1. Sửa nhỏ (trên fix/chot-ui, một commit riêng) 1. Log giờ 0 đang báo "Không được log số giờ âm". Đổi thành câu đúng cho cả 0 và số âm: "Số giờ phải lớn hơn 0." … 2. Từ chi tiết công việc bấm "Log giờ" rồi Hủy hoặc lưu xong: quay lại đúng chi tiết công việc đó, focus về nút "Log giờ". 3. Hộp chi tiết đang mở: tự tải lại bình luận mỗi 30 giây, chỉ khi hộp mở và tab đang hiện. … 4. "1 Story Point = X giờ": bỏ tooltip title, thay bằng dòng chữ nhỏ thấy ngay … 5. Màn không có quyền (messages.ts:115): đổi thành "Trang này không dành cho vai trò của bạn." … 6. Nút "Phân rã bằng AI" khi Admin tắt AI: nếu Manager đọc được trạng thái bật/tắt từ API sẵn có thì khóa nút kèm lý do. Không có API thì bỏ qua và báo. [rút gọn]

## Nội dung AI tạo ra
<!-- Liệt kê theo file/phần: AI viết gì. Có thể kèm git diff --stat của commit AI. -->
**Các phiên trước (22–23/12, chưa commit, gom vào commit này):**
- S1 hướng dẫn Kanban: `shared/ui/GuidePanel.tsx`, `shared/ui/useGuide.ts` (tự hiện lần đầu, "Đã hiểu" thì không tự hiện lại, nút "Hướng dẫn" mở lại), nội dung riêng cho Manager / Member / người chỉ xem trong `KanbanBoard.tsx` + `messages.ts`.
- S2 Trợ lý AI: `AiDecomposeDialog.tsx` (khung hướng dẫn, "Dùng ví dụ mẫu", hộp không cao quá màn hình qua `Dialog.tsx`), `AiSuggestAssignees.tsx`.
- S3 Dashboard và báo cáo: `CompanyDashboard.tsx`, `ReportCharts.tsx` (dự án đúng hạn thấp nhất trước, bấm hàng mở dự án), `GroupedBarChart.tsx` (dòng phụ, tooltip chi tiết), `SummaryCards.tsx` (hệ số Story Point có title), `reports/model/sort.ts` + test.
- S4 đổi nhãn "Tỷ lệ đúng hạn"; S5 chữ ở cột Mức giờ (`HoursLevelMark.tsx`, `ReportTables.tsx`) + test.
- Chi tiết công việc 2 cột (`TaskDetailDialog.tsx`); bấm thông báo mở công việc (`NotificationBell.tsx`, `TaskDetailById.tsx`, `notifications/api/queries.ts`).
- Mở `/reports` chỉ xem cho CEO (`app/layout/menu.ts`, `ProjectReport.tsx`) + test; cập nhật `docs/design/design-system.md` §10 và `docs/testing/manual-test-guide.md`.

**Phiên này (23/12, tự kiểm tra):**
- Dựng môi trường thử: phát hiện `.env` trỏ PostgreSQL Homebrew còn stack Docker dùng CSDL container (trống, thiếu 9 migration) → sao lưu bằng `pg_dump`, `goose up`, seed + seed-demo vào CSDL container; chạy Vite dev cổng 5174 (proxy sang API Docker 8080) vì container web dựng từ bản cũ. Script Playwright tạm để ngoài repo.
- Chạy 12 luồng với 4 tài khoản thật, 1366×768, hai phiên song song cho luồng thông báo; chụp ảnh từng luồng.
- Sửa 5 lỗi frontend nhỏ tìm được:
  1. `shared/ui/toast/ToastProvider.tsx`: toast rộng tối đa 360px làm cắt lý do chặn kéo thả ("…sang nhóm ho…") → 480px + `title` đủ câu; test trong `shared/ui/ui.test.tsx`.
  2. `shared/ui/charts/GroupedBarChart.tsx`: tên dự án trên Dashboard CEO bị cắt "…" → xuống tối đa 2 dòng (`line-clamp-2`); test trong `GroupedBarChart.test.tsx`.
  3. `features/kanban/model/a11y.ts` + `hooks/useBoardDrag.ts` + `KanbanBoard.tsx`: trình đọc màn hình báo "Đã thả thẻ … vào cột Hoàn thành" dù bị chặn → đọc lý do và "thẻ giữ nguyên chỗ cũ"; test trong `a11y.test.ts`.
  4. `shared/api/retry.ts` (mới) + `app/providers.tsx`: TanStack Query thử lại 3 lần cả lỗi 403/404 nên vào dự án không tham gia phải nhìn skeleton ~10 giây → không thử lại lỗi 4xx; test `retry.test.ts`.
  5. `shared/lib/messages.ts`: câu hướng dẫn Kanban không khớp giao diện (Manager: "Bấm Tạo công việc… ở form sửa việc" trong khi bảng chỉ có nút "+" và form tạo đã có Người nhận; "khối Nghiệm thu" không tồn tại; Member: "việc Chưa bắt đầu" trong khi thẻ ghi "Chưa giao") → sửa lại cho đúng.
- Sau `/code-review medium` trên diff: sửa 2 phát hiện ở `features/tasks/components/TaskDetailById.tsx` — (a) Manager mở việc từ chuông thấy tạm trạng thái "chỉ xem" (hoặc mãi mãi nếu tải dự án lỗi) → chờ dự án tải xong, lỗi thì báo lỗi có Thử lại; (b) 403 chỉ hiện "Không tải được" + Thử lại vô ích → 403/404 đều báo không tìm thấy. Thêm 2 test trong `NotificationBell.test.tsx`. Phát hiện thứ 3 (dự án đã đóng vẫn hiện nút ghi) là báo nhầm: DTO công việc đã có `projectStatus` (`task_handler.go:90`) và `TaskDetailDialog.tsx:74` dùng nó khi không truyền prop — không sửa.

**Phiên 23/12 17:39 — Phần 1, sửa nhỏ sau SUS vòng 1 (commit riêng):**
- `shared/lib/messages.ts`, `tasks/model/timeLogForm.ts`, `docs/design/design-system.md` §7: lỗi số giờ 0/âm đổi thành "Số giờ phải lớn hơn 0."; test `timeLogForm.test.ts`, `TimeLog.test.tsx` kiểm câu nguyên văn.
- `shared/ui/Dialog.tsx` (prop `initialFocus`), `TimeLogSection.tsx` (`logButtonRef`), `TaskDetailDialog.tsx`: Hủy hoặc lưu xong hộp Log giờ → về đúng chi tiết công việc, focus nút "Log giờ"; 2 test trong `TimeLog.test.tsx`.
- `tasks/api/queries.ts`: `useComments` tự tải lại mỗi 30 giây (`COMMENT_POLL_MS`), `refetchIntervalInBackground: false` (tab ẩn không tải); chỉ chạy khi hộp chi tiết mở vì chỉ `CommentsSection` dùng; ô nhập là state riêng nên không mất chữ. Test trong `api/queries.test.tsx`.
- `reports/components/SummaryCards.tsx`: bỏ `title`, thêm dòng chữ nhỏ "Giờ dự kiến tính theo hệ số lúc đặt Story Point"; sửa test `CompanyDashboard.test.tsx`.
- `auth/components/ForbiddenState.tsx` + `messages.ts`: câu chung "Trang này không dành cho vai trò của bạn." cho mọi vai trò, giữ nút "Về trang của tôi"; sửa test `app.test.tsx`.
- Mục 6 (khóa nút "Phân rã bằng AI" khi AI tắt): **không làm** — `GET /settings/ai` cần quyền `ManageSettings` (`backend/internal/application/setting/ai.go:89`), Manager không đọc được; nút vẫn báo lỗi `AI_DISABLED` sau khi bấm như cũ.

## Phần tôi đã sửa / hoàn thiện
Vấn đề tôi tự nêu:
- Hộp chi tiết công việc hẹp, kéo dài xuống, bỏ trống hai bên màn hình. Tôi yêu cầu dùng hết bề ngang.
- Nghi ngờ chuông thông báo chưa thật sự hoạt động. Khi kiểm tra thì lộ ra lỗi bấm thông báo không mở công việc.

Tôi đã chọn:
- Sửa giao diện theo góp ý SUS vòng 1: hướng dẫn Kanban và AI, xếp lại Dashboard và báo cáo, đổi nhãn "Tỷ lệ đúng hạn", thêm chữ cho cột Mức giờ.
- Mở màn Báo cáo hiệu suất cho Giám đốc, chỉ xem.
- Kiểm thử bằng trình duyệt thật với dữ liệu demo và 4 vai trò, không chỉ dựa vào test tự động.
- Dời SUS vòng 2 từ 24/12 sang 25/12.

Tôi không chọn:
- Đổi nhiệm vụ SUS của Giám đốc để khỏi sửa giao diện.
- Sửa backend trong đợt này, nên việc duyệt và chờ nghiệm thu vẫn chưa có thông báo.
- Làm lại ô nhập ngày dd/mm/yyyy, vì sửa lớn và không phải góp ý của người dùng.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Chạy seed lần đầu lỗi `relation "activity_log" does not exist`, `make seed` đã kịp upsert 4 tài khoản + cơ cấu tổ chức | Không kiểm tra phiên bản migration của CSDL container trước khi seed | Đọc lỗi của `go run ./cmd/seed` | So `goose_db_version` với thư mục migration, chạy `goose up` rồi seed lại |
| Suýt seed nhầm CSDL: `make seed` đọc `.env` (localhost) sẽ ghi vào PostgreSQL Homebrew, không phải CSDL mà app Docker dùng | Hai PostgreSQL cùng nghe cổng 5432 | `lsof` thấy 2 tiến trình, truy vấn thử cả hai CSDL | Seed bằng cùng lệnh nhưng `DATABASE_URL` trỏ container (qua IP LAN) |
| Báo nhầm "kéo vào Hoàn thành không có toast lý do" và đọc sai cột của thẻ | Script tạm tính tọa độ thả theo vị trí cố định, khung hướng dẫn đẩy bảng xuống; hàm tìm cột viết sai | Đối chiếu ảnh chụp và bảng `task` trong CSDL, chạy lại riêng thao tác thả | Lấy tọa độ từ tiêu đề cột thật, kiểm tra kết quả bằng CSDL |
| Code phiên trước trong `TaskDetailById.tsx` hiện sai quyền tạm thời cho Manager và coi 403 là lỗi thử lại được | Chỉ kiểm mã `TASK_NOT_FOUND`; `canEdit` tính từ `useProject` khi chưa tải xong | `/code-review medium` | Chờ dự án tải; 403/404 báo không tìm thấy; thêm test |
| Test tự tải lại bình luận lần đầu giả lập `setInterval` bằng `vi.useFakeTimers` → không có lần gọi API nào, test đỏ | Giả lập timer làm MSW/fetch và cơ chế chờ của thư viện test không chạy trong jsdom | Chạy riêng `queries.test.tsx` | Kiểm cấu hình observer (`refetchInterval`, `refetchIntervalInBackground`) thay vì đếm theo giờ giả |
| Lần đầu thử "AI bị tắt" kết luận AI tắt vẫn trả kết quả | Script không bấm nút xác nhận "Tắt Trợ lý AI" nên cấu hình chưa lưu | Truy vấn `ai_setting.enabled` vẫn `t` | Bấm xác nhận, kiểm lại CSDL; sau khi thử thì bật lại |

## Kiểm chứng
<!-- Lệnh đã chạy và kết quả thật: make lint, make test, test nào, kiểm thử tay luồng nào. -->
- Tự kiểm tra bằng Chromium (Playwright tạm ngoài repo) trên dữ liệu demo thật, API thật, 1366×768, 4 tài khoản mẫu: luồng 1–12 đều ĐẠT sau khi sửa; số giây chuông thông báo tăng không F5: giao việc 26,2 s, bình luận 25,8 s, từ chối nghiệm thu 24,8 s (chu kỳ hỏi 30 s).
- Thử lại sau khi sửa: toast lý do rộng 351px không cắt; câu đọc màn hình đúng; 10/10 tên dự án trên biểu đồ CEO không bị cắt; dự án không tham gia hiện "Không tìm thấy dự án" ngay (trước ~10 s).
- `npm run format:check`, `npm run lint`, `npm run typecheck`: xanh.
- `make lint`: 0 issues (golangci-lint) + eslint + tsc + prettier xanh.
- `make test`: 26 gói Go ok; Vitest 52 file, 649 test pass (sau khi sửa theo code-review).
- Thử lại trên trình duyệt: Member và Manager bấm thông báo mở đúng việc; Manager có đủ nút Sửa / Nghiệm thu / Từ chối.
- Phần 1 (23/12 17:44): `npm run lint`, `npm run typecheck` xanh; Vitest 52 file, 650 test pass.
