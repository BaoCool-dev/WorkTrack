# Báo cáo kiểm tra độc lập WorkTrack — 07/12/2026

- Nhánh: `chore/bao-mat-header` @ `5d12eda`. Web thật: `https://172-197-178-142.sslip.io`.
- Bằng chứng thô: `.ai-log/audit/20261207-0132/` (gọi tắt là **`AUD/`** trong báo cáo này).
- Cách làm: đọc kết quả máy chạy qua đêm (`scripts/audit-night.sh`), rồi mở từng chỗ trong code để đối chiếu. Báo cáo không sửa code.
- Quy ước: chỗ nào chưa đủ bằng chứng thì ghi **CHƯA XÁC MINH**, kèm cách để xác minh.

## 1. Bảng tóm tắt

| Hạng mục | Kết luận | Mức độ | Bằng chứng |
|---|---|---|---|
| Test tự động | 1835 test, 0 lỗi, 0 bỏ qua. Độ phủ gói lõi 90,7% | Tốt | `AUD/tests/summary.md`, `AUD/tests/coverage.txt`, `AUD/tests.log` |
| N+1 | Cả 5 vòng lặp có truy vấn bên trong đều có giới hạn nhỏ (theo số cột hoặc tối đa 2 lần). Các danh sách dùng `JOIN`/`ANY`/`LATERAL`. **Không có N+1 thật** | Tốt | `AUD/n1-scan.txt`, `AUD/n1-batch-queries.txt`, mục 3 |
| Phân trang | Các danh sách có thể dài đều có `LIMIT` và nút phân trang. Kanban: 20 thẻ/cột + "Xem thêm", trần an toàn 500 | Tốt (2 chỗ CHƯA XÁC MINH ở giao diện) | `AUD/pagination-scan.txt`, `AUD/pagination-ui.txt`, mục 4 |
| SQLi | sqlc tham số hoá; live trả 400, không phải 200/500 | Tốt | `AUD/security-static.txt`, `AUD/security-live.txt` mục 2, 2b |
| XSS | React tự escape, không có `dangerouslySetInnerHTML`. **CSP chưa có trên web thật** | Cần lưu ý | `AUD/security-static.txt`, `AUD/security-live.txt` mục 1 |
| CSRF | Token chỉ nằm trong bộ nhớ, cookie `SameSite=Strict`, WebSocket kiểm Origin | Tốt | `auth_handler.go:147-154`, `ws_handler.go:38-48` |
| DDoS/lạm dụng | Giới hạn tần suất đăng nhập chạy đúng trên web thật (7×401 → 7×429). API sau đăng nhập chưa giới hạn | Cần lưu ý | `router.go:52-54,116-119`, `AUD/security-live.txt` mục 6 |
| Phishing/clickjacking | Code đã có `frame-ancestors 'none'` + `X-Frame-Options: DENY` nhưng **chưa triển khai**. Thư gửi từ Gmail, chưa có SPF/DKIM theo tên miền | Cần lưu ý | `deploy/Caddyfile:18-20`, `AUD/security-live.txt` mục 1, 5 |
| Lỗ hổng thư viện | npm: 0. Go: 1 lỗ hổng `grpc v1.82.1` (GO-2026-6348) trên đường gọi, có bản sửa v1.83.1 | Cần lưu ý | `AUD/npm-audit.json`, `AUD/govulncheck.txt`, `backend/go.mod:85` |

Không có hạng mục nào ở mức **Lỗi**. Việc gấp nhất: **triển khai lại bản có CSP** (P0, mục 7).

## 2. Test tự động

| Bộ test | Đạt | Lỗi | Bỏ qua |
|---|---|---|---|
| Backend Unit (`go test ./...`) | 945 | 0 | 0 |
| Backend API (httptest) | 500 | 0 | 0 |
| Backend Integration (testcontainers, PostgreSQL thật) | 7 | 0 | 0 |
| Frontend Vitest | 383 | 0 | 0 |
| **Tổng** | **1835** | **0** | **0** |

- Nguồn: `AUD/tests/summary.md`, `AUD/tests.log`. Độ phủ các gói lõi là 90,7% (`AUD/tests/coverage.txt`).
- Không có test lỗi nên không cần mục nguyên nhân/cách sửa.
- **Chưa chạy trong đêm:** Playwright E2E. Nếu thầy hỏi về E2E thì đó là phần CHƯA XÁC MINH trong lần kiểm tra này. Muốn xác minh thì chạy bộ Playwright trên môi trường `make dev`.

## 3. N+1

**N+1 là gì:** lấy 1 danh sách N dòng, rồi với mỗi dòng lại gọi thêm 1 truy vấn. Kết quả là 1 + N truy vấn, nên chậm dần khi dữ liệu lớn. Cách tránh: `JOIN`, hoặc gom id lại rồi truy vấn một lần bằng `WHERE id = ANY($1)`.

### 3.1 Từng chỗ máy quét báo (`AUD/n1-scan.txt`)

| Vị trí | Đọc/Ghi | Vòng lặp chạy bao nhiêu lần | N+1 thật? |
|---|---|---|---|
| `backend/internal/application/project/service.go:85` (tạo dự án) | Ghi `CreateColumn` | Đúng bằng số cột mặc định (`domain.DefaultColumns()`), cố định, chỉ một lần lúc tạo dự án, trong transaction | Không |
| `project/service.go:443` (xoá cột) | Ghi `SetColumnPosition` | Số cột còn lại của 1 dự án (nhỏ), chỉ ghi cột bị đổi vị trí | Không. Có thể gộp 1 câu `UPDATE … FROM unnest()` |
| `project/service.go:467` (sắp lại cột) | Ghi `SetColumnPosition` | Số cột. Trước đó `ValidateColumnOrder` đã bắt danh sách id phải khớp đúng các cột đang có, nên người gọi không thể gửi danh sách dài tuỳ ý | Không |
| `backend/internal/application/timelog/service.go:188` (`checkWindows`) | Đọc `LastDoneAt` | Tối đa 2 lần: công việc và cha của nó (người gọi ở khoảng dòng 170-177) | Không |
| `backend/internal/infrastructure/postgres/project_repo.go:340` (`ReplaceTransitions`) | Ghi `CreateWorkflowTransition` | Số luật chuyển cột, tối đa khoảng số cột², trong transaction, chỉ khi Manager lưu cấu hình luồng | Không. Có thể gộp bằng `CopyFrom`/`unnest` |

### 3.2 Các màn danh sách chính lấy dữ liệu liên quan như thế nào

| Màn | Truy vấn | Cách lấy dữ liệu đi kèm |
|---|---|---|
| Kanban | `ListBoardTasks` (`backend/db/queries/task.sql:127`) | 1 câu cho mọi thẻ. Nhãn lấy gộp bằng `ListTaskLabels … task_id = ANY(@task_ids)` (`task.sql:98-102`) |
| Danh sách dự án | `ListProjects` (`backend/db/queries/project.sql:1`) | `JOIN app_user` lấy tên Manager (`project.sql:8`) |
| Thành viên dự án | `ListProjectMembers` (`project.sql:61`) | `JOIN app_user` + vai trò |
| Quản lý người dùng | `ListUsers` (`app_user.sql:95`) | `LEFT JOIN department/job_title` + CTE đệ quy phạm vi phòng ban |
| Báo cáo | `ListProjectReportTasks` / `ListCompanyReportTasks` (`report.sql:5`, `:27`) | `LEFT JOIN LATERAL` lấy lần vào Done gần nhất (`report.sql:16-20`, `:35-39`) — 1 câu |
| Gợi ý nhân sự AI | `ListAssigneeCandidates` (`ai_usage_log.sql:6`) + `ListUserSkillsByUserIDs` (`user_skill.sql:6`, dùng `ANY`) | 2 câu cố định |

**Kết luận:** không có N+1. 5 chỗ báo đều là vòng lặp **ghi** trên tập nhỏ có giới hạn, hoặc **đọc** tối đa 2 lần. Bằng chứng gộp truy vấn nằm ở `AUD/n1-batch-queries.txt`.

## 4. Phân trang

**Phân trang** là chia danh sách thành từng trang bằng `LIMIT`/`OFFSET`, để một yêu cầu không tải cả bảng. Có 25 truy vấn `:many` (trả nhiều dòng), liệt kê trong `AUD/pagination-scan.txt`.

| File `.sql` | Truy vấn | LIMIT | Cần LIMIT? | Màn hình | Nút phân trang |
|---|---|---|---|---|---|
| task | ListProjectTasks | Có (`task.sql:15`) + Count | Cần | Danh sách việc dự án | Có, `ProjectTasksPanel.tsx` |
| task | ListMyTasks | Có (`task.sql:39`) | Cần | Việc của tôi | Có, `MyTasksView.tsx` |
| task | ListBoardTasks | Có, `LIMIT @max_rows` (`task.sql:132`) = 500 | Cần | Kanban | "Xem thêm" 20 thẻ/cột (`frontend/src/features/kanban/model/boardState.ts:10,13`) |
| task | ListTaskLabels | Không | Không (lọc theo danh sách id đã giới hạn) | Kanban/danh sách | — |
| task | ListColumnTaskIDs | Không | Không (dùng nội bộ khi sắp lại vị trí trong 1 cột) | — | — |
| project | ListProjects | Có (`project.sql:15`) | Cần | Danh sách dự án | Có, `ProjectList.tsx` |
| project | ListProjectMembers | Không | Không gấp (số thành viên 1 dự án nhỏ) | Thành viên dự án | — |
| project | ListMemberCandidates | Có, 20 (`project.sql:90`) | Cần | Ô tìm thêm thành viên | Không cần (ô gợi ý) |
| app_user | ListUsers | Có (`app_user.sql:117`) + Count | Cần | Admin › Người dùng | Có, `UsersPanel.tsx` |
| comment | ListTaskComments | Có | Cần | Bình luận công việc | Có, `CommentsSection.tsx` |
| time_log | ListTaskTimeLogs | Có | Cần | Log time của công việc | Có, `TimeLogSection.tsx` |
| notification | ListNotifications | Có | Cần | Thông báo | **CHƯA XÁC MINH**: không thấy `<Pagination` (`AUD/pagination-ui.txt`) |
| task_review | ListTaskReviews | Có | Cần | Lịch sử nghiệm thu | **CHƯA XÁC MINH**, như trên |
| board_column | ListBoardColumns, ListWorkflowTransitions | Không | Không (số cột nhỏ) | Kanban, cấu hình luồng | — |
| department / job_title / label / skill | List* | Không | Không (danh mục nhỏ do Admin quản lý) | Danh mục | — |
| subtask | ListSubtasks | Không | Không (con 1 cấp của 1 công việc) | Chi tiết công việc | — |
| report | ListProjectReportTasks, ListCompanyReportTasks, ListReportProjects | Không | Không. Báo cáo là phép **tổng hợp**, cắt trang sẽ làm sai số liệu; đã lọc theo khoảng thời gian/dự án | Báo cáo, Dashboard CEO | — |
| ai_usage_log | ListAssigneeCandidates | Không | Không (giới hạn bởi thành viên dự án) | Gợi ý AI | — |
| user_skill | ListUserSkillsByUserIDs | Không | Không (theo danh sách id) | Gợi ý AI | — |

**Kanban:**
- Backend tải tối đa `BoardMaxTasks = 500` công việc cha (`backend/internal/application/kanban/ports.go:16`, dùng ở `kanban/service.go:39`).
- Frontend hiện 20 thẻ mỗi cột, bấm "Xem thêm" để hiện tiếp (`boardState.ts:9-13`). Có test `KanbanBoard.test.tsx:91`.
- Hạn chế: dự án có hơn 500 việc cha thì bảng không hiện đủ. Nên ghi điều này vào mục Hạn chế.

**Việc còn lại:** để xác minh 2 dòng CHƯA XÁC MINH, tìm nơi gọi API thông báo và lịch sử nghiệm thu trong `frontend/src`, rồi xem là "Xem thêm", giới hạn cố định hay thiếu điều khiển.

## 5. Bảo mật

Kết quả live lấy từ `AUD/security-live.txt` (chạy 07/12/2026). Ngoài ra, sau khi gửi body 2 MB, `/healthz` vẫn trả 200, và `/api/v1/projects` không có token trả 401.

| Loại | Phòng thủ trong code | Kết quả live | Còn hở | Mức rủi ro | Khuyến nghị |
|---|---|---|---|---|---|
| **SQLi** (chèn câu SQL qua ô nhập) | Mọi truy vấn sinh bằng sqlc từ `backend/db/queries/*.sql`, tham số `$1`/`@ten`. Không có SQL ghép chuỗi (`AUD/security-static.txt`) | `' OR '1'='1` → **400** VALIDATION_FAILED. Kiểu comment `--` → **400** | Không thấy | Thấp | Giữ quy tắc "chỉ sqlc" |
| **XSS** (chèn script chạy trong trình duyệt người khác) | React tự escape; không có `dangerouslySetInnerHTML`/`innerHTML`/`eval` (`AUD/security-static.txt`). Email `text/plain`. **CSP** (Content-Security-Policy — header bảo trình duyệt chỉ chạy script của chính tên miền) ở `deploy/Caddyfile:18` | Header `/login` **không có CSP** (mục 1) | 1) **Bản có CSP chưa triển khai.** Web thật có `last-modified` 29/11, còn CSP thêm ở commit `53b9027`. 2) `style-src 'unsafe-inline'` | Thấp (React đã escape; CSP là lớp thứ hai) | P0: deploy lại. Thử XSS bằng tay (mục 5 của `docs/review/14`) — CHƯA XÁC MINH |
| **CSRF** (trang lạ lợi dụng cookie để gửi yêu cầu thay người dùng) | Access token chỉ trong bộ nhớ (`frontend/src/features/auth/model/session.ts:15`, `shared/api/http.ts:24`), gửi bằng header `Authorization`. Cookie refresh `HttpOnly`+`Secure`+`SameSite=Strict` (`backend/internal/transport/httpapi/auth_handler.go:147-154`). **SameSite=Strict**: trình duyệt không gửi cookie khi yêu cầu xuất phát từ trang khác. WebSocket chỉ nhận Origin của frontend (`ws_handler.go:38-48`, `router.go:81`). CORS chỉ cho đúng 1 origin (`middleware.go:45-49`) | Không token → **401** | Kiểm tra cờ cookie trên trình duyệt thật: CHƯA XÁC MINH | Thấp | Mở DevTools xem cookie (mục 6 của `docs/review/14`) |
| **DDoS / lạm dụng** | Giới hạn tần suất theo IP kiểu "xô token" (token bucket) (`router.go:52-54`): đăng nhập 10 lần rồi hồi 1 lần/6 giây (`:116-118`); refresh (`:119`); AI theo người (`:180`, `:203`). Body tối đa 1 MB (`decode.go:13,21`). Timeout server (`backend/cmd/api/main.go:82-85`) | 15 lần sai: `401×7 → 429×7 → 401`. Trước đó 3 yêu cầu của bước 2, 2b, 3 đã dùng 3 lượt (`scripts/audit-night.sh:107-115`): 3 + 7 = 10 lượt, khớp code. Lần cuối 401 vì sau khoảng 6 giây hồi được 1 lượt. Body 2 MB → **400**, server vẫn sống | API sau đăng nhập chưa giới hạn; bộ đếm nằm trong RAM 1 tiến trình; 1 VM, không CDN/WAF | Trung bình | P1: giới hạn chung theo người dùng. Về sau: Cloudflare, Redis |
| **Clickjacking** (trang giả nhúng app trong iframe để lừa bấm) | `frame-ancestors 'none'` (`Caddyfile:18`) + `X-Frame-Options "DENY"` (`Caddyfile:20`) | **Không có** cả hai header trên web thật | Chưa triển khai | Trung bình cho đến khi deploy | P0: deploy lại |
| **Phishing** (thư/trang giả mạo để lừa lấy mật khẩu) | HSTS bắt buộc HTTPS (có trên live). Mật khẩu băm bcrypt (`backend/internal/infrastructure/security/bcrypt.go:15-30`). Mã kích hoạt 32 byte, chỉ lưu SHA-256, dùng 1 lần (`docs/review/14` §Phishing). Lỗi đăng nhập không lộ email có tồn tại hay không | HSTS `max-age=31536000`, `nosniff`, `Referrer-Policy` có mặt | Gửi từ Gmail + tên miền sslip.io, không có SPF/DKIM/DMARC (bản ghi DNS chứng minh thư thật đến từ tên miền) | Trung bình | P2: tên miền riêng + dịch vụ mail có SPF/DKIM; thêm câu "không bao giờ hỏi mật khẩu" vào thư |

**Kết luận về CSP:** code đã có CSP và chống clickjacking (`deploy/Caddyfile:18-20`), nhưng **bản build có CSP chưa được triển khai** lên `172-197-178-142.sslip.io`. Header thật chỉ có HSTS, `X-Content-Type-Options` và `Referrer-Policy`.

## 6. Lỗ hổng thư viện

| Công cụ | Kết quả | Bằng chứng |
|---|---|---|
| `npm audit --omit=dev` | **0 lỗ hổng** (22 gói chạy thật, 318 gói dev, tổng 339) | `AUD/npm-audit.json` |
| `govulncheck` | **1 lỗ hổng trên đường gọi:** GO-2026-6348, `google.golang.org/grpc@v1.82.1`. Khung HTTP/2 DATA bị chia nhỏ có thể làm **máy chủ** gRPC hết bộ nhớ. Đã sửa ở v1.83.1. Ngoài ra có 2 lỗ hổng trong gói được import và 4 trong module được require, nhưng **không được gọi** | `AUD/govulncheck.txt` |

**Nhận định về grpc:**
- `grpc` là phụ thuộc gián tiếp (`backend/go.mod:85 // indirect`). Rất có thể nó đến từ SDK Gemini `google.golang.org/genai` (`go.mod:15`).
- WorkTrack không chạy máy chủ gRPC nào. Đường gọi govulncheck in ra cũng lạ (`securetoken.New → rand.Read`). Vì vậy rủi ro thực tế thấp.
- Nguồn gốc grpc vẫn là CHƯA XÁC MINH. Cách xác minh: `cd backend && go mod why google.golang.org/grpc`.
- Cách sửa: `go get google.golang.org/grpc@v1.83.1 && go mod tidy`, rồi chạy `make test` và `govulncheck` lại.

## 7. Việc cần làm

| Ưu tiên | Việc | File | Công sức |
|---|---|---|---|
| **P0** | Deploy lại bản hiện tại để web thật có CSP + X-Frame-Options. Chạy lại lệnh 1 trong `docs/review/14` để xác nhận | `deploy/Caddyfile`, quy trình deploy | 15–30 phút |
| **P0** | Chạy tay 2 kiểm tra còn thiếu: XSS (tạo việc tên `<img src=x onerror=alert(1)>`) và cờ cookie trong DevTools; điền kết quả vào bảng | `docs/review/14-kiem-tra-bao-mat.md` | 15 phút |
| P1 | Nâng grpc lên v1.83.1, chạy lại govulncheck | `backend/go.mod`, `backend/go.sum` | 15 phút |
| P1 | Giới hạn tần suất chung theo người dùng cho mọi API sau đăng nhập (ví dụ 300 yêu cầu/phút) | `backend/internal/transport/httpapi/router.go`, `ratelimit.go` | 1–2 giờ (kèm test) |
| P1 | Xác minh giao diện Thông báo và Lịch sử nghiệm thu có xem thêm/phân trang | `frontend/src/features/…` (tìm nơi gọi 2 API này) | 30 phút |
| P2 | Gộp ghi vị trí cột và luật chuyển cột thành 1 câu (`unnest`/`CopyFrom`) | `backend/db/queries/board_column.sql`, `project/service.go:443,467`, `project_repo.go:340` | 1–2 giờ |
| P2 | Tên miền riêng + mail có SPF/DKIM/DMARC; Cloudflare phía trước; chuyển bộ giới hạn sang Redis khi chạy nhiều instance | hạ tầng, `smtp.go` | Ghi vào Hướng phát triển |
| P2 | Ghi vào Hạn chế: Kanban tối đa 500 việc cha mỗi bảng | báo cáo đồ án | 5 phút |

## 8. Câu thầy có thể hỏi

1. **"Em chống SQL Injection thế nào?"**
   - Mọi truy vấn viết trong file `.sql`, sqlc sinh code Go có tham số. Giá trị người dùng đi riêng, không ghép vào câu SQL.
   - Trên web thật, gửi `' OR '1'='1` vào form đăng nhập nhận về 400, không phải 200 hay 500 (`AUD/security-live.txt`).
2. **"Lưu token ở localStorage à? XSS lấy được thì sao?"**
   - Không. Access token chỉ nằm trong bộ nhớ (`session.ts:15`).
   - Refresh token là cookie `HttpOnly`, nên JavaScript không đọc được (`auth_handler.go:147-154`).
3. **"Vậy CSRF thì sao, cookie vẫn tự gửi mà?"**
   - Cookie refresh có `SameSite=Strict` và giới hạn đường dẫn, nên trang khác không kích được.
   - Các API ghi dữ liệu cần header `Authorization`, mà trang lạ không tự thêm được.
4. **"Có CSP không? Mở web lên tôi xem header."**
   - Code có CSP (`deploy/Caddyfile:18`). Nhưng nếu chưa làm P0 thì web thật **chưa có**, nên phải deploy trước buổi bảo vệ.
   - CSP là lớp bảo vệ thứ hai; lớp chính là React tự escape.
5. **"Ai đó dò mật khẩu liên tục thì sao?"**
   - Mỗi IP được 10 lần đăng nhập, sau đó chỉ hồi 1 lần mỗi 6 giây; vượt quá thì nhận 429 (`router.go:52,116`).
   - Mật khẩu băm bằng bcrypt (`bcrypt.go:15-30`).
   - Đã đo trên web thật: 7 lần 401 rồi chuyển sang 429.
6. **"Hệ thống chịu DDoS được không?"**
   - Chỉ chống được lạm dụng mức ứng dụng: rate limit, body tối đa 1 MB, timeout.
   - DDoS lớn cần CDN/WAF. Hiện chưa có, mới nằm ở Hướng phát triển. Cũng phải nói thật là API sau đăng nhập chưa giới hạn tần suất.
7. **"Kanban có bị N+1 không? 100 thẻ thì bao nhiêu truy vấn?"**
   - Không. Thẻ lấy bằng 1 câu `ListBoardTasks`, nhãn của mọi thẻ lấy bằng 1 câu `ANY(@task_ids)` (`task.sql:98-102,127`).
   - Số truy vấn cố định, không tăng theo số thẻ.
8. **"Bảng có 10.000 việc thì sao?"**
   - Danh sách việc, dự án, người dùng, bình luận và Log time đều có `LIMIT/OFFSET` + nút phân trang.
   - Kanban tải tối đa 500 việc cha, hiện 20 thẻ mỗi cột và có "Xem thêm" (`ports.go:16`, `boardState.ts:10-13`). Hạn chế: quá 500 việc thì không hiện đủ.
9. **"Sao báo cáo không phân trang?"**
   - Báo cáo là phép tổng hợp (năng suất, tỷ lệ đúng hạn); cắt trang sẽ làm sai số liệu.
   - Truy vấn đã lọc theo dự án/khoảng thời gian và dùng 1 câu `LEFT JOIN LATERAL` (`report.sql:16-20`).
10. **"Thư viện có lỗ hổng không?"**
    - npm: 0.
    - Go: 1 lỗ hổng ở grpc (gián tiếp, có lẽ qua SDK Gemini). Lỗi đó ảnh hưởng **máy chủ** gRPC, mà WorkTrack không chạy máy chủ gRPC. Vẫn nên nâng lên v1.83.1.
11. **"Làm sao biết code đúng?"**
    - 1835 test tự động, 0 lỗi; độ phủ gói lõi 90,7%.
    - Có 7 test integration chạy trên PostgreSQL thật (`AUD/tests/summary.md`).
12. **"Thư kích hoạt có bị giả mạo được không?"**
    - Token 32 byte ngẫu nhiên, chỉ lưu bản băm SHA-256, dùng 1 lần, hạn 72 giờ.
    - Điểm yếu: gửi từ Gmail trên tên miền sslip.io, chưa có SPF/DKIM. Người dùng vì thế khó phân biệt thư thật với thư giả; cách khắc phục nằm ở Hướng phát triển.
