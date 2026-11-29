# 00 — Kiến trúc và hạ tầng chung

> Đọc file này trước. Mọi chức năng sau đều đi qua cùng một khung: **domain → application → infrastructure → transport**. Hiểu khung một lần thì các file sau chỉ còn là "nội dung nghiệp vụ khác nhau".

## 1. Truy vết với thiết kế

| Thiết kế (TLCN) | Nội dung | Code tương ứng |
|---|---|---|
| Mục 2.1.2, Hình 4.6 | Clean Architecture, phụ thuộc chỉ trỏ vào trong | `backend/internal/{domain,application,infrastructure,transport}` |
| Mục 4.1.6 | "Interface khai báo ở gói dùng nó" (quy ước Go) | `internal/application/*/ports.go` |
| Hình 4.8 | Cổng ra Trợ lý AI, đổi nhà cung cấp chỉ cần thay adapter | `application/ai/ports.go` + `infrastructure/gemini/` |
| YCPCN-11, 12 | Domain/Application test được không cần web server hay CSDL | `internal/domain/*_test.go`, `internal/application/*/service_test.go` (dùng fake) |
| YCPCN-14 | Giao dịch ACID, phát hiện tranh chấp | `Transactor.InTx` + `SELECT … FOR UPDATE` + cột `version` |
| YCPCN-20 | Lưu UTC, hiển thị giờ Việt Nam | B10 trong `docs/decisions.md`; `domain/timelog.go` (`vnZone`) |
| YCHT-01..04 | Go, PostgreSQL, Node/Vite, Docker | `backend/go.mod`, `docker-compose.yml`, `frontend/package.json` |

⚠️ **Tên gói khác quyển.**
- Hình 4.6 ghi `internal/repository/postgres`, `internal/transport/http`, `internal/platform`, `cmd/server`.
- Code dùng `internal/infrastructure/postgres`, `internal/transport/httpapi`, `cmd/api`.
- Lý do đổi tên nằm trong `CONTRIBUTING.md` §10: gói không được trùng tên thư viện chuẩn `net/http`.

👉 Sửa Hình 4.6 trong quyển cho khớp. Việc này rẻ hơn đổi code.

## 2. Bản đồ thư mục backend

```text
backend/
├── cmd/
│   ├── api/main.go          ← "composition root": tạo mọi đối tượng, nối dây phụ thuộc
│   ├── api/config.go        ← đọc biến môi trường, kiểm hợp lệ (JWT_SECRET ≥ 32 byte, AI_TIMEOUT < 30s…)
│   └── seed/main.go         ← make seed: 4 tài khoản mẫu + 2 dự án mẫu
├── db/
│   ├── migrations/*.sql     ← goose, 11 file, CHỈ THÊM MỚI, không sửa file đã áp dụng
│   └── queries/*.sql        ← câu SQL viết tay; sqlc sinh code Go từ đây
└── internal/
    ├── domain/              ← quy tắc nghiệp vụ THUẦN: không import pgx, http, json
    ├── application/         ← use case: kiểm quyền, mở transaction, gọi domain, gọi port
    │   └── <tính năng>/ports.go   ← interface Store/Transactor/Publisher mà use case CẦN
    ├── infrastructure/      ← hiện thực các port: postgres, gemini, email (SMTP), realtime (hub), security (bcrypt, JWT)
    └── transport/httpapi/   ← router chi, handler, DTO JSON, ánh xạ lỗi → HTTP
```

🔎 **Tự kiểm chiều phụ thuộc.** Chạy lệnh dưới. Kết quả mong đợi là **không in ra gì**: domain không phụ thuộc tầng ngoài.

```bash
cd backend
go list -f '{{.ImportPath}}: {{join .Imports " "}}' ./internal/domain/... | grep -E 'pgx|net/http|infrastructure|transport|application'
```

Tương tự, application không được import infrastructure:

```bash
go list -f '{{.ImportPath}}: {{join .Imports " "}}' ./internal/application/... | grep -E 'infrastructure|transport|pgx'
```

## 3. Composition root: `cmd/api/main.go`

Đây là **nơi duy nhất** biết mọi lớp cụ thể. Đọc từ khoảng dòng 115 đến 180, bạn sẽ thấy:

1. `security.NewJWT(...)`, `email.NewSMTPMailer(...)`, rồi `postgres.NewPool(...)`.
2. Từng service: ví dụ `task.NewService(postgres.NewTaskRepo(pool), postgres.NewTaskTx(pool), projects, settings, hub)`.
   - Service nhận **interface**. `main.go` truyền **struct cụ thể** của gói postgres vào.
3. Phần AI:
   - Có `GEMINI_API_KEY` → dùng `gemini.New(...)`.
   - Không có → dùng `gemini.Fake` và log cảnh báo (quyết định C ngày 29/11).
4. `httpapi.NewRouter(deps)` nhận gói `Deps` chứa mọi service.

💬 **"Đổi PostgreSQL sang MySQL thì sửa những đâu?"**
Chỉ cần viết lại `infrastructure/postgres` (bản MySQL) và đổi vài dòng trong `main.go`. Domain và application không đổi, vì chúng chỉ biết interface trong `ports.go`.

Câu SQL thì có phần phải viết lại: CTE đệ quy, `FOR UPDATE`, ràng buộc `DEFERRABLE`, view có `LATERAL` là cú pháp riêng của PostgreSQL. Nói thật điểm này sẽ được đánh giá cao hơn nói "không phải sửa gì".

## 4. Đường đi của một request (ví dụ: kéo thẻ Kanban)

```text
Trình duyệt ──POST /api/v1/tasks/{id}/move {columnId, position, version}──▶
  chi router (router.go)
    ├─ middleware.RequestID → requestIDHeader → requestLogger → Recoverer → cors
    ├─ middleware.Timeout(30s)            (WebSocket KHÔNG qua lớp này)
    └─ requireAuth(tokens, now)           (auth_middleware.go: đọc Bearer, kiểm JWT, đặt Principal vào context)
  kanbanHandler.move (kanban_handler.go)
    ├─ decode JSON + validator (decode.go)  → lỗi 400 nếu sai định dạng
    └─ gọi kanban.Service.Move(ctx, principal, id, input)
  kanban.Service.Move (application/kanban/service.go)
    ├─ view(): nạp task + project, kiểm quyền xem (project.Service.Get)
    ├─ domain.BoardRole(): ai được kéo thẻ này
    ├─ tx.InTx(func(st){ lockTask → so version → checkRules → MoveColumn → reorder → InsertMoveHistory })
    │     └─ infrastructure/postgres/kanban_repo.go: BEGIN … SELECT … FOR UPDATE … COMMIT
    └─ pub.Publish(BoardEvent) SAU commit → realtime.Hub → các WebSocket cùng dự án
  handler trả JSON công việc mới (dto.go)
  lỗi domain → errors.go ánh xạ sang {status, code, message tiếng Việt}
```

🔎 Đặt breakpoint (hoặc `slog.Info`) ở `kanbanHandler.move`, `Service.Move` và `KanbanTx.InTx`, rồi kéo một thẻ trên giao diện để thấy đúng thứ tự trên.

## 5. Transaction và chống tranh chấp: ba kỹ thuật cần nói được

| Kỹ thuật | Ở đâu | Chống điều gì |
|---|---|---|
| **Khóa bi quan** `SELECT … FOR UPDATE`, khóa **dự án trước, công việc sau** (thứ tự cố định) | `lockTask` trong `application/kanban/service.go`, `lockForWrite` trong `application/task/service.go`, `lockTask` trong `application/subtask/service.go` | Hai người cùng kéo việc vào "đang làm" đều thấy "còn 1 chỗ WIP". Thứ tự khóa cố định tránh **deadlock** |
| **Khóa lạc quan** bằng cột `version`: `UPDATE … WHERE id=$1 AND version=$2` | `db/queries/task.sql` (khoảng dòng 147: `MoveColumn`); `task.Version != in.Version` trong `moveLocked` | Người kéo thẻ dựa trên dữ liệu cũ ghi đè thay đổi của người khác (R15) |
| **Ràng buộc ở CSDL** (CHECK, UNIQUE, FK, trigger) | `db/migrations/*.sql` | Dữ liệu sai kể cả khi có người sửa thẳng bằng SQL (R03, R14, R16) |

⚠️ **Quyển (R10) mô tả "nhận việc" bằng câu `UPDATE … WHERE assignee_id IS NULL`** rồi đếm số dòng bị ảnh hưởng. Code (`task.Service.Claim`) làm khác: **khóa dòng** `FOR UPDATE`, kiểm `AssigneeID != nil`, rồi mới ghi. Hai cách đều đúng khi có truy cập đồng thời:
- Cách của quyển: một câu lệnh nguyên tử.
- Cách của code: khóa dòng trong transaction. Nó cần thêm vì còn phải kiểm WIP trên cùng dữ liệu đã khóa.

👉 Sửa đoạn mã minh họa R10 trong mục 4.1.5 cho khớp code, hoặc giữ đoạn mã và thêm câu "bản cài đặt dùng khóa dòng vì cần kiểm WIP trong cùng giao dịch".

💬 **"Vì sao không chỉ kiểm ở giao diện?"**
Quy tắc cứng số 1 trong `CLAUDE.md` §5: *server là nguồn sự thật về quyền*. Giao diện có thể bị bỏ qua bằng `curl`. Ví dụ là các test `TestKanbanAPI_OutsiderGetsNotFound_CF04` và `TestTaskAPI_ForbiddenWrites_CF06`.

## 6. Ánh xạ lỗi: domain → HTTP

- `internal/domain/errors.go` khai báo lỗi nghiệp vụ dạng `var ErrX = errors.New("…")`, bằng tiếng Anh, chỉ dùng nội bộ.
- `internal/transport/httpapi/errors.go` có khoảng 90 ánh xạ `domain.ErrX` → `{status, code, message tiếng Việt}`. Định dạng trả về: `{"error":{"code":"TASK_WIP_LIMIT","message":"…"}}` (quyết định B6).
- Lỗi lạ (không có trong bảng) → 500, chỉ log ở server, không lộ chi tiết.

🔎 Mở `errors.go`, tìm `ErrTaskVersionConflict`, xem nó ra mã HTTP nào (409) và câu tiếng Việt nào.

💬 **"Vì sao trả 404 chứ không phải 403 khi người ngoài xem dự án?"**
Để không lộ việc dự án đó **có tồn tại** (quyết định C 20/11, `feature/projects`).

## 7. sqlc, goose và view `task_view`

- **goose** chạy migration theo tên file có dấu thời gian.
  - `make migrate-up` áp các file chưa chạy.
  - Bảng `goose_db_version` trong CSDL lưu file nào đã chạy.
- **sqlc** đọc `db/queries/*.sql` cùng schema, rồi sinh `internal/infrastructure/postgres/sqlcgen/`.
  - **Không sửa tay** thư mục sinh ra (hook `protect-generated.sh` chặn).
  - Muốn đổi câu SQL thì sửa `.sql` rồi chạy `make sqlc`.
- **`task_view`** là view gộp `task` + tên dự án + tên cột + nhóm trạng thái + tên người nhận + **giờ thực tế (`actual_minutes` = giờ cha + giờ con)** + số việc con. View được tạo lại ở 3 migration:
  - `…095746_create_task_tables`
  - `…204233_add_kanban_wip_version_history`
  - `…114535_add_time_log`

🔎 Trong psql chạy `\d+ task_view` để thấy định nghĩa hiện hành.

⚠️ **Quyển mô tả `task.actual_hours` là cột cộng dồn** (R05: "cộng dồn trong cùng giao dịch"). Code **không có cột này**. Giờ thực tế được **tính khi đọc** bằng `SUM(time_log.minutes)` trong `task_view`.
- Ưu điểm: không bao giờ lệch giữa tổng và chi tiết, vì không có hai nơi lưu cùng một số.
- Nhược điểm: đọc chậm hơn khi dữ liệu lớn. Có chỉ mục `ix_time_log_task` hỗ trợ.

Xem file 07.

## 8. Realtime: `infrastructure/realtime/hub.go`

- Hub giữ, trong bộ nhớ, map `projectID → danh sách subscriber`. Mỗi subscriber có bộ đệm 32 tin.
- `Publish(event)` được application gọi **sau commit**. Hub gửi tới mọi kết nối của dự án đó.
- Client chậm làm đầy bộ đệm thì bị đóng với mã 1008. Frontend tự kết nối lại và tải lại bảng.
- Giới hạn: chỉ đúng khi chạy **một tiến trình API**. Nhiều bản sao cần Redis pub/sub hoặc `LISTEN/NOTIFY` (báo cáo gộp bước 08, mục f).

Chi tiết ở file 05.

## 9. Bảo mật nền (dùng chung)

| Yêu cầu | Cài đặt | File |
|---|---|---|
| YCPCN-10 mật khẩu băm có muối | bcrypt cost mặc định | `infrastructure/security/bcrypt.go` |
| YCPCN-05 JWT | HS256, access 15 phút, refresh 7 ngày xoay vòng | `infrastructure/security/jwt.go`, `application/auth/service.go` |
| Token kích hoạt/refresh chỉ lưu bản băm | SHA-256 | `application/securetoken/securetoken.go` |
| Giới hạn tần suất | token bucket trong bộ nhớ theo IP (login, refresh) và theo người dùng (AI) | `transport/httpapi/ratelimit.go` |
| CORS một origin | `CORS_ORIGIN` | `transport/httpapi/middleware.go` |
| 0 secret trong repo | gitleaks trong CI | `.github/workflows/ci.yml` |

❌ **YCPCN-15 (mọi thay đổi ghi nhật ký người làm + thời điểm) chưa có bảng `activity_log`.**
- Hiện chỉ có nhật ký từng phần: `task_move_history` (chuyển cột), `task_review` (nghiệm thu), `time_log.created_at`, `ai_usage_log`.
- Hầu hết bảng chỉ có `created_at`/`updated_at`, thiếu `updated_by`. Cũng **không có xóa mềm** (`is_deleted`), trái với Bảng 4.5.

Xem file 13 để quyết cách xử lý.

## 10. Câu hỏi phản biện

💬 **Q1. Clean Architecture thể hiện ở đâu trong code, chỉ cho tôi một ví dụ cụ thể?**
Gợi ý:
- Mở `application/timelog/ports.go` để thấy interface `Store`.
- Mở `infrastructure/postgres/timelog_repo.go` để thấy struct hiện thực interface đó.
- Mở `main.go` để thấy chỗ nối hai thứ.
- Domain `timelog.go` chỉ có hàm thuần như `CheckLogWindow`, test bằng `go test` không cần CSDL.

💬 **Q2. Tại sao có cả `domain` lẫn `application`, gộp lại có được không?**
Gợi ý:
- Domain là luật "luôn đúng", ví dụ "Member không kéo vào nhóm done".
- Application là "kịch bản": nạp dữ liệu, khóa, kiểm quyền, gọi luật, ghi, phát sự kiện.
- Tách ra thì test luật nhanh, và một luật được dùng lại ở nhiều kịch bản. Ví dụ: `CheckMove` dùng cho cả kéo thả lẫn nghiệm thu.

💬 **Q3. Nếu hai người cùng sửa một công việc thì sao?**
Gợi ý:
- Kéo thả và nghiệm thu: có `version`, người sau nhận 409.
- Form sửa (`PUT /tasks/{id}`): có khóa dòng nhưng **không so version từ client**, nên người lưu sau ghi đè (xem file 04 mục 6). Hãy nói thật và nêu cách sửa.

💬 **Q4. Làm sao biết migration nào đã chạy trên server?**
Gợi ý: `SELECT * FROM goose_db_version ORDER BY id;` hoặc `goose -dir db/migrations postgres "$DATABASE_URL" status`.

💬 **Q5. Vì sao dùng sqlc mà không dùng ORM (GORM)?**
Gợi ý:
- SQL tường minh, kiểm được bằng `EXPLAIN`.
- Lỗi kiểu bị bắt lúc biên dịch.
- Không có "phép màu" ẩn như lọc xóa mềm tự động.
- Đánh đổi: phải viết tay câu SQL, và đổi schema thì phải chạy `make sqlc` lại.

## Checklist

- [ ] Chạy 2 lệnh `go list` ở mục 2 và hiểu vì sao không có kết quả
- [ ] Đọc `cmd/api/main.go` từ dòng 115 đến 180, kể được 3 service và các phụ thuộc của chúng
- [ ] Lần theo một request kéo thẻ qua đủ 5 file ở mục 4
- [ ] Giải thích được khác nhau giữa `FOR UPDATE` và `version`
- [ ] Mở `errors.go`, tìm được 3 mã lỗi bất kỳ
- [ ] Chạy `\d+ task_view` trong psql, chỉ ra cột `actual_minutes`
- [ ] Ghi quyết định cho 2 chỗ ⚠️ (tên gói, R10) và 1 chỗ ❌ (activity_log)
