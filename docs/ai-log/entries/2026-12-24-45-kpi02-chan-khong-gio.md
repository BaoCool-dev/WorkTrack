---
title: chặn hoàn thành công việc gốc khi chưa có giờ
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: KPI-02, CF-04, CF-08, CF-09
---

## Mục tiêu
Công việc gốc chỉ được hoàn thành khi tổng giờ của nó và các việc con lớn hơn 0; không để việc xóa giờ đưa việc đã hoàn thành về 0 giờ [KPI-02].

## Prompt đã dùng
> Nhiệm vụ: chặn hoàn thành công việc gốc khi chưa có giờ nào (KPI-02). Tôi đã duyệt đổi backend cho đúng việc này, không mở rộng sang việc khác. [...] BƯỚC 1 - CHỈ ĐỌC VÀ LẬP KẾ HOẠCH, CHƯA SỬA CODE [...] BƯỚC 2 - SAU KHI TÔI DUYỆT [...] [rút gọn]
> Tôi duyệt kế hoạch, gồm cả hai commit. Bổ sung: 1. Khóa đồng thời: xóa giờ và chuyển sang hoàn thành phải khóa cùng một dòng việc gốc, theo cùng thứ tự, kể cả khi dòng giờ nằm ở việc con. Thêm test Postgres chạy hai thao tác cùng lúc: kết quả không bao giờ là việc gốc hoàn thành với 0 giờ. 2. Test cũ bị đỏ thì chỉ thêm giờ vào dữ liệu test. Liệt kê từng test đã sửa và lý do. [...] 4. Hai việc cũ trên web thật giữ nguyên, không thêm giờ, không sửa dữ liệu. [...] [rút gọn]

## Kế hoạch đã duyệt
- Lát 1: luật `CheckHoursToFinish` ở domain, kiểm trong `kanban.checkRules` (kéo thả và duyệt cùng đi qua), 422 `TASK_HOURS_REQUIRED`.
- Lát 2: luật `CheckLogDeleteKeepsHours`, `timelog.Delete` khóa dự án → việc gốc → việc con, 409 `TIME_LOG_LAST_ON_DONE`.
- Không migration, không đổi SQL, không đổi quyền, không sửa giao diện, không sửa dữ liệu cũ.

## Nội dung AI tạo ra
- `backend/internal/domain/`: hai luật, hai lỗi mới và bảng ca kiểm thử.
- `backend/internal/application/kanban/service.go`, `timelog/service.go`: gọi luật trong transaction đã khóa; hàm `lockWithRoot`.
- `backend/internal/transport/httpapi/errors.go`: hai mã lỗi.
- `backend/internal/infrastructure/postgres/kpi02_integration_test.go`: test Postgres, gồm test chạy đồng thời và test thứ tự khóa.
- Tài liệu: `docs/decisions.md`, skill `worktrack-domain`, `docs/testing/manual-test-guide.md`.
- Test cũ chỉ thêm giờ vào dữ liệu, không đổi điều kiện kiểm: hàm dựng dữ liệu `add` của gói `kanban` (9 test), `TestDelete_MoreCases_CF08`, `TestMove_R02_TodoToDoneWithoutStoryPoint_DB`, `TestReviewRepo_RejectThenApprove_CF09`, `TestReviewRepo_PendingSubtasksDoNotBlock_DB_CF09`.

## Phần tôi đã sửa / hoàn thiện
Các quyết định tôi đã chốt với Claude (ghi theo yêu cầu của tôi):
- Duyệt đổi backend cho đúng việc này, không mở rộng sang việc khác.
- Yêu cầu xóa giờ và chuyển sang hoàn thành phải khóa cùng một dòng việc gốc, thêm test Postgres chạy hai thao tác cùng lúc.
- Test cũ bị đỏ thì chỉ được thêm giờ vào dữ liệu test. Hai việc cũ trên web thật giữ nguyên, không sửa dữ liệu.
- Sau khi deploy, tôi tự thử trên web thật và thấy việc chưa ghi giờ đã bị chặn.
- Tôi không tự sửa tay dòng code nào. Khi có lỗi, tôi nêu ý tưởng để Claude sửa và chạy lại, đọc kết quả test thấy ổn mới chốt. Tôi đã đọc hết diff.

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Kế hoạch chỉ nói kiểm "trong transaction của `timelog.Delete`", không nêu rằng hàm này khóa việc con chứ không khóa việc gốc khi dòng giờ nằm ở việc con | Dựa vào khóa dự án có sẵn, không soi khóa dòng | Người dùng yêu cầu khóa cùng dòng việc gốc khi duyệt | Thêm `lockWithRoot` và test giữ khóa việc gốc |
| Bản đầu của test chạy đồng thời luôn để "hoàn thành" thắng 60/60 lượt, chưa thử chiều ngược lại | Xóa giờ đọc nhiều hơn trước khi khóa nên luôn tới sau | Đếm số lượt thắng của mỗi bên | Lượt lẻ cho xóa giờ đi trước 2 ms, kết quả 8/7 |
| Khi tách hai commit, script cắt code chạy tiếp dù bước sao lưu đã lỗi, tạo một commit không build được và làm mất phần test của lát 2 | zsh không tách biến chứa danh sách file; script không dừng khi có lỗi | Đọc output của lệnh commit | Khôi phục từ script và transcript trong phiên, chạy lại toàn bộ kiểm tra, sửa lại commit chưa push |

## Kiểm chứng
- `make lint` xanh; `make test` xanh (backend 26 gói, frontend 848/848 test); `make test-integration` xanh (PostgreSQL 16 trong container tạm, qua `TEST_DATABASE_URL`).
- Cố ý bỏ khóa việc gốc: `TestDelete_KPI02_LocksRootBeforeChild` và `TestConcurrent_KPI02_WaitsOnRootRow_DB` đỏ như mong đợi, sau đó khôi phục.
- Chromium điều khiển bằng script, bản local với CSDL tạm: kéo thả bị chặn và thẻ về cột cũ; duyệt bị chặn; ghi giờ xong thì duyệt và kéo được; xóa dòng giờ cuối bị chặn.
- Chưa push, chưa deploy lên web thật.
