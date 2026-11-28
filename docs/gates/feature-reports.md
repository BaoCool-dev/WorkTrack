# Gate: feature/reports — CF-10, CF-11 (Báo cáo hiệu suất, Dashboard)
**Ngày:** 2026-11-29 · **Commit cuối (code):** 6890ded · **Kết luận:** ĐẠT (kèm ghi chú — xem "Còn tồn đọng")

Phạm vi:
- **Backend:**
  - Domain `report.go`:
    - `ReportTask.Deadline()` trả đúng hạn / trễ / không hạn / chưa xong, so theo ngày lịch giờ VN. Có thêm `Overdue(now)`.
    - `HoursLevelOf` trả ok / warn (vượt < 20%) / bad.
    - `SummarizeTasks`, `BuildProjectReport`, `BuildCompanyReport` (tổng công ty tính lại từ toàn bộ việc gốc) và `WeekRange`.
    - Tỷ lệ tuân thủ = đúng hạn ÷ tổng việc gốc Done. Giờ tổng chỉ cộng việc Done.
    - Giờ con cộng lên cha qua `task_view.actual_minutes`.
  - Truy vấn sqlc `db/queries/report.sql` lấy việc gốc kèm giờ cha + con, ngày Done và cờ bị trả lại (`task_review`). Có thêm danh sách dự án kèm Manager và tổng phút theo tuần.
  - Use case `application/report`: luật quyền theo vai trò và mục tiêu 40 giờ/tuần.
  - 3 endpoint, chỉ GET: `GET /projects/{id}/reports`, `GET /reports/company`, `GET /me/week-hours`.
- **Frontend `features/reports`:**
  - Màn báo cáo dự án cho Manager và CEO, gồm thẻ chỉ số, bảng theo người, bảng từng việc, biểu đồ giờ theo người.
  - Dashboard công ty cho CEO, chỉ xem, không nút ghi.
  - Widget "Giờ của tôi tuần này" ở sidebar cho Manager và Member.
- **KPI 3:**
  - Bộ dữ liệu mẫu 32 công việc gốc, bảng tính tay ở `docs/testing/kpi3-report-fixture.md`.
  - `TestBuildProjectReport_KPI3` khớp 100% ở tổng, từng người và từng dòng.

Gate chạy 1 vòng sửa: chạy toàn bộ lệnh tự động, rồi go-reviewer, ui-reviewer, qa-tester.
- **Mục Chặn (go-reviewer, 1 mục):** mẫu số tỷ lệ tuân thủ sai. Đã sửa ở 6890ded, kèm test biên và tính lại bảng KPI 3.
- **Mục Nên sửa:**
  - Các mục về nghiệp vụ được ghi thành giả định mục C.
  - Mục giao diện và test bổ sung đưa vào #21.

Sau khi sửa đã chạy lại toàn bộ lệnh tự động, tất cả xanh.

## Tự động
Môi trường: máy không có Docker (B12). PostgreSQL chạy bằng Homebrew. Integration test chạy trên CSDL `worktrack_gate_reports` tạo mới. `docker build` và `make test-integration` (testcontainers) chỉ chạy trong CI.

| Lệnh | Kết quả |
|---|---|
| `make lint` (golangci-lint + eslint + `tsc -b` + prettier) | ✅ 0 lỗi |
| `make test` (go test + vitest) | ✅ Go: tất cả gói ok · FE: 34 file, 364/364 test pass |
| `go test -count=1 -tags=integration ./...` (PostgreSQL local) | ✅ ok. Gồm `report_integration_test.go`: việc cha + con, log 90 + 30 phút, Duyệt → Done; chỉ đếm việc gốc, giờ 120, giờ tuần, quyền |
| `make cover` (gói cốt lõi domain + application) | ✅ 90,4% |
| `gitleaks detect --no-banner` | ✅ no leaks found |
| `python3 scripts/ai-log/ai_log.py check` | ⚠️ Các commit của nhánh này không có lỗi. Còn 2 lỗi cũ từ `release/v1`, không thuộc nhánh: entry `2026-11-27-01-test-cases.md` và commit `8712025` thiếu trailer `AI-Log`. Có cảnh báo mục "Phần tôi đã sửa" chưa điền |
| `docker build`, `make test-integration` (CI) | ✅ xanh trên CI (xem mục CI) |

## CI (PR #22)
| Mục | Kết quả |
|---|---|
| Run | [46186148196](https://github.com/BaoCool-dev/WorkTrack/actions/runs/46186148196) — commit `839ec08` |
| Backend (build → lint → test, gồm integration testcontainers) | ✅ success |
| Frontend (build → lint → test) | ✅ success |
| Secret scan (gitleaks) | ✅ success |
| Docker build | ✅ success |

## Bảo mật / Validate / UX
| Hạng mục | Ca đã kiểm | Kết quả | Test hoặc minh chứng |
|---|---|---|---|
| Xác thực | Không token → 401 trên cả 3 endpoint | ✅ | `report_api_test.go` |
| Phân quyền | <ul><li>Báo cáo dự án: Manager phụ trách và CEO xem được. Member → 403. Admin hoặc người ngoài dự án → 404.</li><li>Dashboard công ty: chỉ CEO; vai trò khác → 403.</li><li>Giờ tuần: chỉ trả giờ của chính người gọi.</li></ul> | ✅ | `application/report` (test bảng theo vai trò), `report_api_test.go`, `report_integration_test.go` |
| CEO chỉ xem (§5.2) | POST/PUT/PATCH/DELETE vào các đường dẫn báo cáo → 405 hoặc 404, không có endpoint ghi. FE Dashboard công ty không có nút ghi | ✅ | `report_api_test.go`, `CompanyDashboard` test |
| IDOR | Người ngoài dự án dùng ID dự án hợp lệ → 404, không lộ dữ liệu | ✅ | `report_api_test.go` |
| SQL / lỗi 500 | Mọi truy vấn qua sqlc (`report.sql`), không nối chuỗi. Lỗi 500 trả câu chung | ✅ | go-reviewer |
| Quy tắc nghiệp vụ (R8, R7) | <ul><li>Chỉ tính công việc gốc.</li><li>Giờ con cộng lên cha.</li><li>Tuân thủ chia cho tổng Done; hạn so theo ngày VN (biên 23:30 / 00:30).</li><li>Ngưỡng mức giờ 20% đúng biên (143 → warn, 144 → bad).</li><li>Tổng công ty không lấy trung bình tỷ lệ.</li><li>Mẫu số 0 → `null` / "—".</li></ul> | ✅ | `report_test.go` (KPI 3 + ca biên), `kpi3-report-fixture.md` |
| KPI 3 | 32 việc gốc khớp 100% với bảng tính tay: tổng 60,0%, An/Chi 50,0%, Bình 71,4%, làm lại 25,0%, công ty 57,1% | ✅ | `TestBuildProjectReport_KPI3`, `BuildCompanyReport` test |
| Validate | UUID dự án sai → 400 | ✅ | `report_api_test.go` |
| UX | <ul><li>Có trạng thái tải / rỗng / lỗi / 403 ở từng màn.</li><li>Menu và widget ẩn theo vai trò; server vẫn là nơi chặn.</li><li>Ghi chú tuân thủ nêu cả số việc không hạn.</li><li>Biểu đồ có `role="img"` + `aria-label`.</li></ul> | ✅ (mục nhỏ ở #21) | RTL + MSW tests, `SummaryCards.test.tsx`; ui-reviewer 0 mục Chặn |

## Lỗi tìm thấy và đã sửa
| # | Mô tả | Mức | Commit sửa |
|---|---|---|---|
| 1 | Mẫu số tỷ lệ tuân thủ lấy đúng hạn + trễ, trái công thức `worktrack-domain` (÷ tổng việc Done) — go-reviewer | Cao (Chặn) | 6890ded |
| 2 | Giờ tổng cộng cả việc chưa Done | Trung bình | 6890ded |
| 3 | Ghi chú tuân thủ trên UI không nêu số việc không hạn | Thấp | 6890ded |

## Còn tồn đọng
- **Người dùng cần làm:**
  - Điền mục "Phần tôi đã sửa / hoàn thiện" trong `docs/ai-log/entries/2026-11-28-02-feature-reports.md`.
  - Xử lý lỗi `ai_log.py check` cũ ở nhánh `release/v1`: entry `2026-11-27-01-test-cases.md` và commit `8712025`.
  - Chạy thử luồng curl §4.8 trong `docs/testing/manual-test-guide.md` trên app dev. Luồng này cần mật khẩu tài khoản mẫu trong `.env`, Claude không đọc được.
- **Issue [#21](https://github.com/BaoCool-dev/WorkTrack/issues/21)** (không chặn):
  - các mục giao diện "Nên sửa": tiêu đề trang, nhãn vai trò, `ForbiddenState` dùng chung;
  - integration test: Từ chối rồi Duyệt, việc con ở cột done, dự án thứ hai;
  - các khoảng trống QA G3–G12;
  - E2E Playwright cho báo cáo.
- **Giả định mục C:** 12 dòng trong `docs/decisions.md` cho nhánh `feature/reports` (ngày 2026-11-28 và 2026-11-29):
  - tuân thủ ÷ tổng Done, so hạn theo ngày VN;
  - mẫu số 0 → "—";
  - tỷ lệ làm lại đọc từ `task_review`;
  - mục tiêu 40 giờ/tuần, thứ Hai–Chủ nhật;
  - chỉ GET;
  - quyền 403/404;
  - tổng công ty tính lại, không lấy trung bình;
  - chưa có artboard nên dựng theo design-system;
  - lệch giờ vẫn hiện ở việc chưa Done nhưng không vào tổng;
  - việc Done không SP bị tính `bad`;
  - ngày Done lấy từ lần chuyển cột gần nhất, thiếu thì dùng `updated_at`;
  - biểu đồ tự dựng, không thêm thư viện.
