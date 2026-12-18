# CLAUDE.md — WorkTrack

> Hướng dẫn cấp dự án cho Claude Code (terminal và VS Code dùng chung file này).
> Đọc file này trước mọi việc. Khi file này mâu thuẫn với một skill/plugin bên ngoài, **file này thắng**.
> Trả lời người dùng bằng **tiếng Việt**. Code, tên biến, commit message type giữ tiếng Anh.

## 1. Dự án là gì

**WorkTrack** — web app quản trị công việc và cộng tác nội bộ cho doanh nghiệp CNTT vừa và nhỏ (SME).
Ý tưởng cốt lõi: thay chấm công theo giờ có mặt bằng **ghi giờ thực tế trên từng đầu việc** (Task-based Timesheet),
dùng dữ liệu đó đo hiệu suất minh bạch, kèm **Trợ lý AI (Gemini)** chỉ gợi ý — quyết định luôn thuộc về con người.

- Đồ án tốt nghiệp, **1 sinh viên**, code từ tuần 10 đến tuần 15. Phạm vi nhỏ, chạy ổn định quan trọng hơn nhiều tính năng.
- 4 vai trò: **Admin, Manager, Member, CEO**. Desktop-first, tối thiểu 1366×768. Không làm mobile.
- Nguồn sự thật nghiệp vụ: `docs/requirements/` (UC, YCCN, quy tắc R.., quyết định D..). Tham chiếu bằng mã: `UC05`, `YCCN-12`, `R09`, `CF-04`. **Không tự đặt mã mới.**
- Phạm vi cam kết: `docs/requirements/commitment.md` — 12 chức năng Lõi `CF-01..CF-12`. Phần "Mở rộng" **không làm** cho tới khi Lõi xong.

## 2. Tech stack (đã chốt — không tự đổi)

| Lớp | Lựa chọn |
|---|---|
| Backend | Go (xem `backend/go.mod`), Clean Architecture, router **chi**, **pgx v5**, **sqlc** (pgx/v5), migration **goose**, **golang-jwt v5**, **go-playground/validator v10** |
| Realtime | WebSocket, **coder/websocket**; xác thực JWT lúc kết nối + kiểm tra quyền theo dự án |
| CSDL | PostgreSQL |
| AI | Google Gemini API, gọi qua một cổng (interface) trong tầng application |
| Frontend | React 19 + TypeScript strict + Vite + TailwindCSS v4 |
| Đóng gói | Docker, docker compose; CI GitHub Actions |

Thư viện frontend phụ (TanStack Query, Zustand, dnd-kit, react-hook-form + zod, Recharts, Vitest/RTL/MSW, Playwright) là **đề xuất** — xem `frontend/CLAUDE.md`. Thêm dependency mới phải ghi 1 dòng lý do trong PR.

**Bị cấm:** ORM (GORM, ent…), framework web khác (gin, echo, fiber), .NET/CQRS/MediatR (đã bỏ), Redux, axios-interceptor tự chế thay TanStack Query, CSS-in-JS, UI kit nặng (MUI, Ant Design).

## 3. Cấu trúc repo

```
.claude/                      skills, agents, hooks, settings của Claude Code (quy trình AI)
.githooks/                    hook git: commit-msg kiểm tra nhật ký AI
.github/                      PR template, workflows CI
backend/                      Go API — đọc backend/CLAUDE.md khi làm ở đây
frontend/                     React app — đọc frontend/CLAUDE.md khi làm ở đây
docs/
  ai-log/                     Nhật ký sử dụng AI, mỗi việc 1 file (rubric M15–M18)
  design/design-system.md     Hệ thống thiết kế UI — bắt buộc khi làm giao diện
  design/artboards/           13 artboard đã chốt (NN-ten-man-hinh.html)
  gates/                      Báo cáo cổng kiểm tra từng nhánh tính năng
  requirements/               UC, YCCN, business rules, bản cam kết (nguồn sự thật)
  testing/                    test-plan.md, traceability-matrix.md, evidence/
  setup.md                    Cài công cụ, plugin, MCP (terminal + VS Code)
scripts/                      setup-dev.sh, ai-log/ai_log.py
CLAUDE.md · CONTRIBUTING.md · README.md · Makefile · .env.example · .mcp.json
```
Quy ước đặt tên: `CONTRIBUTING.md` §10. Tạo file/thư mục mới phải theo đúng bảng đó.

## 4. Lệnh chuẩn (chạy từ gốc repo)

```bash
make dev            # docker compose: postgres + api + web
make test           # go test ./... + vitest run
make lint           # golangci-lint run + eslint + tsc --noEmit
make sqlc           # sinh lại code từ backend/db/queries/*.sql
make migrate-up     # goose up
make migrate-new name=<ten_migration>
make cover          # coverage các gói cốt lõi
```

Trước khi báo "xong" một việc: **`make lint` và `make test` phải xanh.** Không có ngoại lệ.

## 5. Quy tắc cứng — không phá nếu chưa được người dùng đồng ý

1. **Server là nguồn sự thật về quyền.** Mọi endpoint kiểm tra vai trò + quyền theo dự án ở backend. Ẩn nút ở UI không phải là phân quyền.
2. **CEO xem Dashboard tổng quan toàn công ty ở chế độ chỉ xem** — không endpoint ghi nào cho màn này.
3. **Admin không tạo dự án. Member không giao việc cho người khác.** Chỉ Manager tạo dự án và công việc cha.
4. **Công việc cha / con:** Story Point chỉ ở cha (CHECK `story_point IS NULL` ở con). Con 1 cấp, Member tự tạo, tự chuyển cột, không đi qua luật `workflow_transition`. Nghiệm thu chỉ ở cha.
5. **Chỉ Manager chuyển công việc sang nhóm hoàn thành.** Cột "Chờ nghiệm thu" thuộc nhóm `in_progress`.
6. **WIP chỉ đếm công việc cha** (`parent_task_id IS NULL`).
7. **Log time:** không âm, không log vào việc đã Done quá 24 giờ. Giờ của con cộng lên cha trong báo cáo.
8. **Năng suất và tỷ lệ tuân thủ chỉ tính trên công việc gốc.** Công thức trong skill `worktrack-domain`.
9. **Kết quả AI luôn là bản xem trước**, không tự ghi vào CSDL. Mỗi lần gọi Gemini ghi `ai_usage_log` kèm thời gian phản hồi. Có timeout.
10. **Không secret trong repo.** Cấu hình qua biến môi trường. Không đọc/sửa `.env*` (đã chặn trong settings).
11. **Không sửa code sinh tự động** (`backend/internal/infrastructure/postgres/sqlcgen/`). Sửa file `.sql` rồi `make sqlc`.
12. **Không sửa migration đã áp dụng.** Tạo migration mới.
13. **Toàn bộ chữ hiển thị cho người dùng bằng tiếng Việt**, giữ thuật ngữ quen thuộc (Kanban, Story Point, Log time, Dashboard).

## 6. Quyết định đã chốt và mặc định tạm

**`docs/decisions.md` là nguồn sự thật cho mọi lựa chọn.** File rất lớn: KHÔNG đọc cả file. Tra bằng `grep -n "<từ khóa>" docs/decisions.md` rồi `sed -n` đúng đoạn cần.
- Mục **A (đã chốt)** và **B (mặc định tạm)**: dùng luôn, **không hỏi lại** người dùng.
- Gặp lựa chọn chưa có trong file: nghiệp vụ hoặc phân quyền → dừng và hỏi; chi tiết kỹ thuật → chọn phương án an toàn, phổ biến, ghi 1 dòng vào mục C. Chế độ tự chạy: xem §7c.

## 7. Quy trình làm việc: duyệt plan rồi mới code

Mọi việc có sửa code đều đi qua plan. Dùng plan mode của Claude Code: trình plan, **chờ người dùng duyệt rồi mới sửa file**.
Plan được duyệt thì chép tóm tắt vào entry AI log, mục "Kế hoạch đã duyệt".

**Cỡ việc** quyết định plan dài hay ngắn:
- **Nhỏ**: chỉ giao diện/chữ, ≤ 3 file, không đụng API, CSDL, quyền → chỉ cần bước 1 và 4, vài dòng.
- **Lớn**: còn lại → đủ 4 bước.

### Plan gồm 4 bước
1. **Product review**: vấn đề (ai gặp, ở màn nào); hành vi mong muốn theo từng vai trò liên quan; mock-up (artboard trong `docs/design/artboards/` hoặc phác ASCII); **Ngoài phạm vi**: những gì KHÔNG làm.
2. **Kiến trúc**: lớp/thư mục bị đụng; hợp đồng API (method, path, request, response, mã lỗi); data model và migration mới; **luật không được phá**: bảng *vai trò × hành động* (ai được làm, ai nhận 403/404), quy tắc §5 và dòng decisions.md liên quan (ghi số dòng).
3. **Program design** (chỉ khi có API hoặc CSDL): type/struct mới, chữ ký hàm, call graph `handler → service → repo → query .sql`.
4. **Lát dọc**: chia thành các lát UI–API–DB, mỗi lát chạy được một mình. Mỗi lát ghi sẵn **cách kiểm tra trước khi code**: tên test sẽ viết (có test 403 nếu đụng quyền, test tích hợp nếu đụng CSDL) và kịch bản bấm tay. Mỗi lát là một commit.

### Khi code
- Chỉ sửa trong phạm vi plan. Thấy lỗi ngoài phạm vi thì ghi vào báo cáo cuối, **không sửa lan**.
- Phải lệch khỏi plan (đổi API, thêm migration, đổi quyền) thì **dừng và hỏi**, không tự quyết.
- Không quyết thay người dùng về nghiệp vụ hay phân quyền. Mục C của decisions.md chỉ dành cho chi tiết kỹ thuật.
- Không xóa, nới hay `t.Skip`/`.skip` test để cho xanh.
- Một nhánh `fix/*` một mục tiêu. Quá khoảng 400 dòng code (không tính test) hoặc hơn 1 migration thì chia nhánh.
- Tra thư viện bằng Context7, tra code Go bằng gopls. Không chắc thì nói không chắc, không bịa API hay số liệu.

### Trước khi báo xong
1. `make lint` và `make test` xanh (§4). Trong lúc sửa chỉ chạy test liên quan cho nhanh.
2. Chạy skill `code-review` trên diff.
3. Báo cáo 3 mục: **Đã đổi gì** (theo lát) · **Ảnh hưởng chỗ nào** (vai trò, màn hình, API, bảng) · **Chưa kiểm được gì**.
4. Ghi AI log qua skill `ai-usage-log` (trailer `AI-Assisted` + `AI-Log`). Commit theo Conventional Commits kèm mã yêu cầu: `feat(kanban): chặn Member kéo sang Done [CF-04][UC05]`. Không tự `git push`.

## 7a. Những gì được commit lên GitHub

**Commit:** mã nguồn (`backend/`, `frontend/`), cấu hình build/chạy/CI, **và toàn bộ quy trình AI** (`.claude/`, `CLAUDE.md`, `.mcp.json`, `.githooks/`, `scripts/`, `docs/` gồm nhật ký AI và báo cáo gate) — để hội đồng thấy và người dùng giải thích được khi vấn đáp.
**Không bao giờ commit:** `.env*` (trừ `.env.example`), `.ai-log/` (prompt thô riêng tư), `dist/`, `.claude/settings.local.json`, `CLAUDE.local.md`. Đã có trong `.gitignore`.
Dùng `git add <đường dẫn cụ thể>`; xem `git status` trước khi add.

## 7b. Nhánh
- Các nhánh tính năng CF-01..CF-12 đã gộp xong vào `release/v1`. Mọi sửa đổi giờ đi theo §7d (nhánh `fix/*` tạo từ `release/v1`).
- Phần người dùng tự chỉnh sửa đi qua commit `Human-Edit: yes` (skill `ai-usage-log` §6).

## 7d. Giai đoạn rà soát: tự sửa → chốt → lên main
Sau khi gộp đủ vào `release/v1`, mọi chỉnh sửa đi qua `scripts/fix.sh` (chi tiết: `docs/quy-trinh-tu-sua-len-main.md`):
- Mỗi chỗ sửa một nhánh `fix/<ten>` tạo từ `release/v1` (`./scripts/fix.sh moi <ten>`).
- Người dùng tự sửa → `./scripts/fix.sh luu "<tiêu đề>" "<lý do>"` (commit `Human-Edit: yes`); hook `post-commit` tự ghi vào mục "Phần tôi đã sửa / hoàn thiện" của entry liên quan.
- Claude được nhờ sửa trên nhánh `fix/*` thì commit như thường (AI-Assisted + AI-Log, skill `ai-usage-log`); **không** dùng `fix.sh luu` cho phần Claude viết (Human-Edit chỉ dành cho phần người dùng tự làm).
- `./scripts/fix.sh chot` (test + gộp vào `release/v1`) và `./scripts/fix.sh len-main` (PR → main, hỏi xác nhận) do **người dùng tự chạy**. Claude không chạy `fix.sh chot` hay `len-main`, không merge vào main.

## 7c. Chế độ tự chạy (người dùng không ngồi trước máy)

Chỉ dùng chế độ tự chạy để **thực hiện một plan đã được duyệt**. Gặp quyết định nghiệp vụ hoặc phân quyền chưa có trong plan và decisions.md mục A/B: ghi vào "Cần anh quyết" và bỏ qua mục đó, không tự chọn (điều 2 bên dưới chỉ áp dụng cho chi tiết kỹ thuật).
Trong chế độ tự chạy, mục này thắng §7 và các skill: mọi chỗ ghi "dừng và hỏi" (lệch plan, đổi API, thêm migration, nghiệp vụ, phân quyền) → ghi vào "Cần anh quyết", bỏ qua mục đó, làm tiếp phần còn lại. Đang ở `release/v1` → tự tạo nhánh `fix/<ten>`.

Áp dụng khi prompt có cụm **"chế độ tự chạy"** hoặc phiên chạy bằng `scripts/role-run*.sh` hoặc `scripts/audit-night.sh`.

**Không hỏi người dùng.** Không dùng câu hỏi trắc nghiệm, không chờ xác nhận. Gặp lựa chọn:
1. Có trong `docs/decisions.md` mục A/B → làm theo.
2. Không có → chọn phương án **phổ biến nhất, an toàn nhất, ít phụ thuộc nhất**, phù hợp CLAUDE.md; ghi **một dòng** vào `docs/decisions.md` mục C (ngày, nhánh, giả định, lý do) và nhắc lại trong báo cáo cuối.
3. Cần thư viện ngoài danh sách mục A → chỉ thêm khi thư viện chuẩn không làm được, giấy phép MIT/Apache-2.0/BSD, được duy trì; ghi vào mục C.

**Được làm không cần hỏi:** sửa file trong repo; chạy build/test/lint; `docker compose up` cho môi trường dev; `make migrate-up` trên CSDL dev; tạo nhánh `fix/*` từ `release/v1`; commit (kèm nhật ký AI).

**Tuyệt đối không:** `git push`; `gh pr create`; `./scripts/fix.sh chot`/`len-main`; push hoặc merge vào `main`; force-push; `gh pr merge`; xóa dữ liệu hay volume; sửa migration đã commit ở nhánh trước; đổi quyết định mục A.

**Dừng hẳn và ghi báo cáo** (`docs/gates/<nhanh>.md`, kết luận CHƯA ĐẠT, nêu rõ cần người dùng làm gì) khi:
- `feature-gate` vẫn đỏ sau 3 lần sửa;
- thiếu thứ chỉ người dùng cấp được (API key Gemini, quyền GitHub…) — trừ khi làm tiếp được bằng giả lập.

**Mỗi nhánh kết thúc bằng:** `make lint` + `make test` xanh → ghi báo cáo 3 mục (§7) và "Cần anh quyết" vào entry → commit kèm nhật ký AI. Không push, không chạy `fix.sh chot`; người dùng tự chốt theo §7d.

## 8. Bản đồ skill / agent

| Khi nào | Dùng |
|---|---|
| Bắt đầu một issue/tính năng | plan theo §7 (plan mode), rồi skill `implement-ticket` |
| Viết Go: handler, use case, repository | skill `go-backend` |
| Thêm bảng, cột, truy vấn | skill `db-migration-sqlc` |
| Màn hình, component, gọi API ở FE | skill `react-feature` + `docs/design/design-system.md` |
| Quy tắc nghiệp vụ (WIP, cha/con, Log time, nghiệm thu, báo cáo) | skill `worktrack-domain` |
| Kanban realtime, WebSocket | skill `realtime-websocket` |
| Gemini: phân rã, gợi ý nhân sự, cảnh báo trễ | skill `gemini-ai` |
| Commit bất kỳ thay đổi có AI tham gia; xuất nhật ký để nộp | skill `ai-usage-log` |
| Trước khi báo xong một việc | skill `code-review` trên diff; `feature-gate` khi xong cả một tính năng |
| Review code Go trước PR | agent `go-reviewer` |
| Viết/chạy test, đối chiếu AC | agent `qa-tester` |
| Thiết kế test case, bug report, báo cáo kiểm thử | skill `test-case-design` + `docs/testing/test-design-standard.md` |
| Soát giao diện theo docs/design/design-system.md | agent `ui-reviewer` |
