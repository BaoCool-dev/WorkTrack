# Gate: feature/ai — CF-12 (Trợ lý AI: phân rã yêu cầu, gợi ý nhân sự)
**Ngày:** 2026-11-29 · **Commit cuối (code):** be18f95 · **Kết luận:** ĐẠT (kèm ghi chú — xem "Còn tồn đọng")

Phạm vi:
- **Backend:**
  - Migration `ai_usage_log`: người gọi, dự án, loại, model, `duration_ms`, thành công, mã lỗi. Không lưu prompt hay kết quả.
  - Domain `ai.go`:
    - `NormalizeAIRequirement` nhận 10–5000 ký tự.
    - `RedactSensitive` che email và số điện thoại.
    - `ValidateAIDraftTasks` dùng chính luật tiêu đề, mô tả, Story Point Fibonacci; tối đa 15 mục.
    - `ResolveAISuggestions` ánh xạ mã ẩn danh `U1..Un` về người thật; tối đa 3 người.
  - Use case `application/ai` đứng sau port `Assistant`:
    - Chỉ Manager phụ trách dự án được gọi.
    - Chỉ gợi ý người nhận cho công việc gốc.
    - Timeout tổng cho mỗi yêu cầu; thử lại 1 lần khi đầu ra sai.
    - Mỗi lần gọi ghi một dòng `ai_usage_log`, kể cả khi hết giờ hoặc bị hủy.
    - **Không ghi công việc hay phân công** (§5.9).
  - Adapter `infrastructure/gemini`:
    - SDK `google.golang.org/genai`, đầu ra JSON theo schema, parse chặt.
    - `Fake` được dùng khi không có `GEMINI_API_KEY`.
  - 2 endpoint:
    - `POST /projects/{id}/ai/decompose`
    - `POST /tasks/{id}/ai/suggest-assignees`
  - Giới hạn tần suất theo người dùng.
- **Frontend `features/ai`:**
  - Hộp thoại phân rã: nhập yêu cầu → bản xem trước → Chấp nhận / Sửa (tiêu đề, mô tả, Story Point) / Bỏ qua.
  - Khối gợi ý 3 người kèm lý do, số việc đang làm và giờ tuần này; Chấp nhận thì giao việc.
  - Nút Dừng hủy request. Có trạng thái chờ kèm đồng hồ, trạng thái lỗi kèm Thử lại.

Gate chạy 2 vòng sửa:
- **Vòng 1 (0ae6eb5):**
  - Giới hạn tần suất đổi từ theo IP sang theo người dùng.
  - Client hủy request → 499 thay vì 500.
  - FE hủy request khi rời màn hình; khóa đóng hộp thoại khi đang tạo việc.
- **Vòng 2 (be18f95), sửa theo các mục "Nên sửa" của go-reviewer và ui-reviewer:**
  - Mã lỗi riêng cho việc con.
  - Log lỗi Gemini.
  - Sửa được mô tả trong bản xem trước.
  - id input không trùng.

Không có mục **Chặn** nào từ go-reviewer hay ui-reviewer. Sau mỗi vòng đã chạy lại toàn bộ lệnh tự động, tất cả xanh.

## Tự động
Môi trường:
- Máy không có Docker (B12). PostgreSQL chạy bằng Homebrew.
- Integration test chạy trên CSDL `worktrack_gate_ai` tạo mới.
- `docker build` và `make test-integration` (testcontainers) chỉ chạy trong CI.
- Không có `GEMINI_API_KEY`: mọi test dùng `Fake` hoặc server `httptest`, không gọi Gemini thật.

| Lệnh | Kết quả |
|---|---|
| `make lint` (golangci-lint + eslint + `tsc -b` + prettier) | ✅ 0 lỗi (mã thoát 0) |
| `make test` (go test + vitest) | ✅ Go: tất cả gói ok · FE: 381/381 test pass |
| `go test -count=1 -tags=integration ./...` (PostgreSQL local) | ✅ ok. Gồm `TestAIRepo_LogUsageAndCandidates_CF12` |
| `make cover` (gói cốt lõi domain + application) | ✅ 90,7% |
| `go vet ./...` | ✅ ok |
| `gitleaks detect --no-banner` | ✅ no leaks found |
| `python3 scripts/ai-log/ai_log.py check` | ⚠️ Các commit của nhánh này không có lỗi. Còn 2 lỗi cũ từ `release/v1`, không thuộc nhánh: entry `2026-11-27-01-test-cases.md` và commit `8712025` thiếu trailer `AI-Log`. Mục "Phần tôi đã sửa" chưa điền (người dùng tự điền) |
| `docker build`, `make test-integration` (CI) | Xem mục CI |

## CI (PR #24)
| Mục | Kết quả |
|---|---|
| Run | [46233066895](https://github.com/BaoCool-dev/WorkTrack/actions/runs/46233066895) — commit `7f6c399` |
| Backend (build → lint → test, gồm integration testcontainers) | ✅ success |
| Frontend (build → lint → test) | ✅ success |
| Secret scan (gitleaks) | ✅ success |
| Docker build | ✅ success |

## Bảo mật / Validate / UX
| Hạng mục | Ca đã kiểm | Kết quả | Test hoặc minh chứng |
|---|---|---|---|
| Xác thực | Không token → 401 trên cả 2 endpoint | ✅ | `TestAIAPI_Errors_CF12` |
| Phân quyền | <ul><li>Manager phụ trách gọi được.</li><li>Member, CEO, Manager khác trong dự án → 403.</li><li>Admin hoặc người ngoài dự án → 404.</li></ul> | ✅ | `TestDecomposeAuthz`, `TestSuggestAuthz`, `TestAIAPI_Errors_CF12` |
| IDOR | ID dự án hoặc công việc hợp lệ của dự án khác → 404, không gọi AI, không ghi log | ✅ | `TestDecomposeAuthz`, `TestSuggestAuthz` |
| AI chỉ là bản xem trước (§5.9) | Use case chỉ ghi `ai_usage_log`. Công việc được tạo hay giao qua API sẵn có **sau khi** người dùng bấm Chấp nhận | ✅ | `service_test.go` (store giả chỉ có `LogUsage`), `AiAssistant.test.tsx` |
| `ai_usage_log` + thời gian phản hồi | <ul><li>Mỗi lần gọi một dòng, kể cả lần thử lại, hết giờ và hủy.</li><li>Ghi log thất bại → yêu cầu thất bại.</li></ul> | ✅ | `TestDecomposeSuccessRedactsAndLogs`, `TestDecomposeRetriesOnceOnBadOutput`, `TestDecomposeTimeout`, `TestDecomposeLogFailureIsError`, integration repo |
| Timeout | `AI_TIMEOUT` (mặc định 15s, < 30s) → 504 `AI_TIMEOUT` | ✅ | `TestDecomposeTimeout`, `TestAIAPI_Errors_CF12` |
| Không gửi dữ liệu nhạy cảm | <ul><li>Email và số điện thoại bị che.</li><li>Tên và ID người không vào prompt; dùng mã `U1..Un`.</li><li>Truy vấn ứng viên không lấy email.</li><li>Log lỗi không chứa prompt.</li></ul> | ✅ | `TestDecomposeSuccessRedactsAndLogs`, `TestSuggestAnonymizesAndMapsBack`, test adapter Gemini (`httptest`) |
| Giới hạn tần suất | 5 lượt liền, hồi 1 lượt mỗi 12s, theo người dùng → 429 `RATE_LIMITED` + `Retry-After` | ✅ | `TestAIAPI_RateLimited_PerUser_Returns429_CF12` |
| SQL / lỗi 500 | Mọi truy vấn qua sqlc, không nối chuỗi. Lỗi 500 trả câu chung. Client hủy → 499 | ✅ | go-reviewer, `TestAIAPI_ClientCanceled_Returns499_CF12` |
| Secret | Key chỉ đọc từ biến môi trường `GEMINI_API_KEY`. Không có trong repo | ✅ | gitleaks |
| Validate | <ul><li>Yêu cầu < 10 hoặc > 5000 ký tự, hay chỉ khoảng trắng → 422, không gọi AI.</li><li>UUID sai → 400.</li><li>Việc con → 422 `AI_SUGGEST_ROOT_ONLY`.</li><li>Dự án không có ứng viên → 409 `AI_NO_CANDIDATES`.</li></ul> | ✅ | `TestDecomposeInvalidRequirementNoCall`, `TestSuggestNoCandidates`, `TestAIAPI_Errors_CF12`, `ai_test.go` |
| Đầu ra AI sai | <ul><li>JSON hỏng, Story Point ngoài thang hoặc số thực, mã người lạ hoặc trùng → thử lại 1 lần.</li><li>Vẫn sai → 502 `AI_BAD_OUTPUT`.</li></ul> | ✅ | `TestDecomposeRetriesOnceOnBadOutput`, `TestSuggestRetriesWhenAllRefsInvalid`, test parse adapter |
| FE = BE | Độ dài yêu cầu 10–5000, mô tả ≤ 5000, Story Point Fibonacci giống backend. Backend vẫn chặn khi gọi API trực tiếp | ✅ | `AiAssistant.test.tsx`, `ai_api_test.go` |
| UX | <ul><li>Có đủ trạng thái chờ (đồng hồ, Dừng), lỗi + Thử lại, thành công (toast) và rỗng.</li><li>Nút AI chỉ hiện cho Manager phụ trách, và chỉ ở việc cha chưa xong.</li><li>Khi tạo tuần tự mà một việc lỗi: dừng lại, báo số việc đã tạo, giữ phần còn lại.</li><li>Khóa đóng hộp thoại khi đang tạo.</li><li>Chữ tiếng Việt nằm trong `messages.ts`.</li></ul> | ✅ (mục nhỏ ở #23) | `AiAssistant.test.tsx` (RTL + MSW); ui-reviewer 0 mục Chặn. Không có artboard riêng cho AI (`docs/design/artboards/` không tồn tại); soát theo `design-system.md` |

## Lỗi tìm thấy và đã sửa
| # | Mô tả | Mức | Commit sửa |
|---|---|---|---|
| 1 | Giới hạn tần suất theo IP: người dùng sau NAT chung bị chặn lẫn nhau, và một người đổi IP thì lách được | Trung bình | 0ae6eb5 |
| 2 | Client bấm Dừng bị log và trả như lỗi 500 | Trung bình | 0ae6eb5 |
| 3 | Rời màn hình khi AI đang chạy nhưng request không bị hủy; đóng được hộp thoại khi đang tạo việc | Thấp | 0ae6eb5 |
| 4 | Gợi ý cho việc con trả mã lỗi của luật việc con, thông điệp sai ngữ cảnh — go-reviewer | Thấp | be18f95 |
| 5 | Lỗi gọi Gemini không được log nên vận hành không tra được nguyên nhân — go-reviewer | Thấp | be18f95 |
| 6 | Chế độ Sửa trong bản xem trước không sửa được mô tả; id input trùng giữa các dòng — ui-reviewer | Thấp | be18f95 |

## Còn tồn đọng
- **Người dùng cần làm:**
  - Điền mục "Phần tôi đã sửa / hoàn thiện" trong `docs/ai-log/entries/2026-11-29-01-feature-ai.md`.
  - Đặt `GEMINI_API_KEY` vào `.env` để chạy Gemini thật. Hiện app dùng adapter giả lập `fake`. Sau đó chạy thử §4.9 trong `docs/testing/manual-test-guide.md`.
  - Xử lý lỗi `ai_log.py check` cũ ở nhánh `release/v1`: entry `2026-11-27-01-test-cases.md` và commit `8712025`.
- **Issue [#23](https://github.com/BaoCool-dev/WorkTrack/issues/23)** (không chặn):
  - Backend:
    - hậu tố `_CF12` trong tên test;
    - che cả nhãn trong prompt;
    - dừng lúc khởi động nếu production thiếu key;
    - chạy giới hạn tần suất sau validate;
    - thêm câu chống prompt injection;
    - không đếm việc ở dự án đã lưu trữ;
    - gom cách gán `AITimeout`.
  - Frontend:
    - kiểu nút bị vô hiệu hóa;
    - `aria-invalid` cho tiêu đề rỗng;
    - trả focus về sau Dừng / Bỏ qua;
    - 8 gợi ý nhỏ.
