---
title: Validation thao tác CRUD màn Admin (backend)
date: 2026-12-16
tool: Claude Code
model: claude-opus-5-5
surface: terminal
type: code
scope: CF-01, CF-02
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Vòng C1 (backend): hoàn thiện validation cho các thao tác CRUD màn Admin [CF-01][CF-02]. Gồm API ảnh hưởng trước khi đổi vai trò/khóa tài khoản, chuẩn hóa Unicode tên, viết lại thông báo lỗi, khóa đổi giờ Story Point khi còn dự án chạy dở. Frontend để vòng C2.

## Prompt đã dùng
> Vòng C1 (backend): Validation thao tác CRUD màn Admin, gộp Admin C (test 1.5–1.11) [CF-01][CF-02]. Nhánh hiện tại: fix/validation-admin. Phiên này chỉ làm backend, frontend để vòng C2.
>
> ## Cách làm (bắt buộc)
> - Sửa file bằng công cụ Edit (tạo file mới bằng Write). Không viết script sửa file, không dùng sed -i, không dùng subagent.
> - Đọc file bằng `sed -n 'a,bp'`, mỗi lần tối đa 40 dòng. Tìm bằng grep -n trước rồi mới đọc đúng đoạn.
> - KHÔNG đọc nguyên docs/decisions.md (114KB) hay file lớn nào. Cần gì thì `grep -n` rồi `sed -n` đoạn đó.
> - Mọi lệnh chạy kèm `2>&1 | tail -30`. Chỉ chạy test của các package liên quan (liệt kê ở mục Kiểm chứng), không chạy toàn bộ.
> - Không đọc/sửa `.env*`. Không sửa code sinh tự động trong sqlcgen/ (sửa .sql rồi `make sqlc`). Không sửa migration cũ; vòng này không cần migration.
> - Không commit. Không push.
>
> ## Quyết định anh đã chốt (16/12/2026), dùng luôn, không hỏi lại
> 1. Backend vẫn là nơi chặn thật. Các chặn hiện có giữ nguyên: trùng tên không phân biệt hoa thường, xóa phòng ban còn con/còn nhân sự, xóa chức danh/kỹ năng/nhãn đang dùng, tự khóa, tự đổi vai trò, Admin active cuối cùng.
> 2. Đổi vai trò hoặc khóa một người đang tham gia dự án còn hoạt động (status `new`, `in_progress`, `paused`): **vẫn cho làm, không chặn**, nhưng giao diện phải hỏi lại và cảnh báo (vd. đang phụ trách N dự án, đang có M việc chưa xong). Backend chỉ cần cung cấp dữ liệu để cảnh báo.
> 3. Thông báo lỗi tiếng Việt theo mẫu "vì sao + làm gì tiếp".
> 4. Đổi số giờ cho 1 Story Point: chỉ được đổi khi không còn dự án nào chạy dở (backend chặn thật, giao diện hỏi lại trước khi lưu).
>
> ## Việc cần làm
> Đọc trước (theo cách đọc ở trên): backend/CLAUDE.md, internal/application/account/ports.go và service.go (hàm UpdateUser, LockUser, lockTarget), internal/transport/httpapi/router.go dòng 135–146, user_handler.go (hàm get), errors.go dòng 55–90 và 115–170, internal/domain/org.go (NormalizeOrgName), db/queries/app_user.sql và project.sql.
>
> 1. **API ảnh hưởng trước khi đổi vai trò/khóa**: `GET /api/v1/users/{userID}/impact` (đặt trong nhóm `/users`, quyền `ManageUsers` như các route cạnh đó). Trả JSON (tên trường camelCase theo quy ước hiện có):
>    - `managedProjects`: danh sách `{id, name}` các dự án còn hoạt động (status new/in_progress/paused) mà người này là `manager_id`, sắp theo tên.
>    - `memberProjectCount`: số dự án còn hoạt động người này là thành viên (project_member), tính cả dự án họ phụ trách.
>    - `openTaskCount`: số công việc giao cho người này (`task.assignee_id`) nằm ở cột có `status_group` khác `done`, trong dự án còn hoạt động.
>    Viết query sqlc (đặt ở app_user.sql hoặc project.sql, theo chỗ hợp lý hơn, ghi lý do), chạy `make sqlc`, thêm vào store của account, use case `GetUserImpact(actor, id)` có `authz.Require(actor, authz.ManageUsers)` và trả `ErrUserNotFound` khi không có người đó. Không thay đổi hành vi UpdateUser/LockUser.
> 2. **Chuẩn hóa Unicode tên (V5)**: trong `domain.NormalizeOrgName` và `normalizeFullName` (account) chuẩn hóa NFC (`golang.org/x/text/unicode/norm`, đã có trong go.mod dạng indirect, chạy `go mod tidy` để thành direct) trước khi gộp khoảng trắng và đếm ký tự. Test bảng: chuỗi dấu tổ hợp (NFD) "Kế toán" ra đúng "Kế toán" dạng NFC; khoảng trắng thừa giữa các từ bị gộp.
> 3. **Test integration trùng tên tiếng Việt** (trong org_integration_test.go, theo kiểu test sẵn có, `-tags=integration`): tạo chức danh "Điện tử" rồi tạo "ĐIỆN TỬ" và "  điện   tử " → `ErrJobTitleNameTaken`; tạo bản NFD của "Kế toán" sau bản NFC → bị chặn trùng. Nếu `lower()` của Postgres không hạ được chữ có dấu thì báo lại trong phần tóm tắt cuối phiên (KHÔNG tự đổi index hay migration).
> 4. **Viết lại thông báo lỗi (V3)** trong errors.go (giữ nguyên mã lỗi và HTTP status, chỉ đổi câu chữ). Sửa các test đang so khớp câu cũ:
>    - `USER_EMAIL_TAKEN`: "Email này đã có tài khoản. Hãy tìm người đó trong Danh sách nhân sự hoặc dùng email khác."
>    - `JOB_TITLE_NAME_TAKEN`: "Đã có chức danh này (không phân biệt hoa thường). Hãy dùng tên khác."
>    - `SKILL_NAME_TAKEN`: "Kỹ năng này đã có trong danh mục (không phân biệt hoa thường). Hãy dùng tên khác."
>    - `LABEL_NAME_TAKEN`: "Nhãn này đã có trong danh mục (không phân biệt hoa thường). Hãy dùng tên khác."
>    - `DEPARTMENT_NAME_TAKEN`: "Phòng ban cha này đã có phòng ban cùng tên (không phân biệt hoa thường). Hãy dùng tên khác."
>    - `JOB_TITLE_IN_USE`: "Chức danh đang được gán cho nhân sự. Hãy đổi chức danh của những người đó trước rồi xóa."
>    - `SKILL_IN_USE`: "Kỹ năng đang có trong hồ sơ nhân sự. Hãy gỡ kỹ năng khỏi hồ sơ của họ trước rồi xóa."
>    - `LABEL_IN_USE`: "Nhãn đang được gắn vào công việc. Hãy gỡ nhãn khỏi các công việc đó trước rồi xóa."
>    - `VALIDATION_FAILED`: "Dữ liệu gửi lên không hợp lệ. Hãy kiểm tra lại các ô đang báo lỗi rồi gửi lại."
>    Các câu khác đã đủ "vì sao + làm gì" thì giữ nguyên.
> 5. **Khóa đổi giờ Story Point khi còn dự án chạy dở**: "chạy dở" = dự án có status `in_progress` hoặc `paused`. Trong `setting.Service.Update` (giờ cho 1 Story Point), nếu số dự án chạy dở > 0 thì trả lỗi mới `domain.ErrSettingProjectsRunning` → 409 mã `SETTING_PROJECTS_RUNNING`, câu: "Đang có dự án chạy dở nên chưa đổi được số giờ cho 1 Story Point. Hãy đổi sau khi các dự án đó đã hoàn thành hoặc hủy." Nếu giá trị gửi lên bằng đúng giá trị hiện tại thì không báo lỗi. GET `/settings` trả thêm trường `runningProjectCount` (số dự án chạy dở) để giao diện báo trước. Viết query đếm bằng sqlc. Cấu hình Trợ lý AI KHÔNG bị khóa kiểu này.
> 6. **Test**: test cho bước 5 (có dự án in_progress → 409; chỉ có dự án new/completed/cancelled → đổi được; gửi đúng giá trị cũ → không lỗi). Test service cho GetUserImpact (Admin/CEO xem được; Manager/Member 403; người không tồn tại 404), test API trong httpapi theo kiểu test sẵn có, test integration cho query impact (một Manager phụ trách 1 dự án in_progress + 1 dự án completed → managedProjects chỉ có 1; việc ở cột done không đếm).
> 7. **Tài liệu** (chỉ grep vị trí rồi Edit):
>    - docs/decisions.md: tạo tiểu mục `### Validation thao tác Admin (người dùng chốt 2026-12-16)` ngay trước dòng `## B. Mặc định tạm` (`grep -n "^## B"`), dạng bảng Ngày | Quyết định như các tiểu mục trên, ghi 4 quyết định ở đầu prompt này và việc chuẩn hóa NFC.
>    - Nhật ký AI: tạo entry mới bằng `python3 scripts/ai-log/ai_log.py new` (chủ đề validation-admin, CF-01, CF-02), điền Mục tiêu, Prompt đã dùng (dán prompt này), Nội dung AI tạo ra, Lỗi/ảo giác nếu có, Kiểm chứng. Để trống "Phần tôi đã sửa / hoàn thiện" (anh tự viết). Về sau chỉ append.
>
> ## Kiểm chứng (chỉ chạy những lệnh này, mỗi lệnh kèm `2>&1 | tail -30`)
> - `cd backend && gofmt -l ./internal ./cmd`
> - `cd backend && go vet ./...`
> - `cd backend && go test ./internal/domain/... ./internal/application/account/... ./internal/application/org/... ./internal/application/label/... ./internal/application/setting/... ./internal/transport/httpapi/...`
> - `cd backend && TEST_DATABASE_URL=postgres://worktrack:worktrack@localhost:5432/worktrack_it_testcases?sslmode=disable go test -tags=integration -run 'Org|Impact|User|Setting' ./internal/infrastructure/postgres/...`
> - Nếu golangci-lint có sẵn: `cd backend && golangci-lint run ./...`
> Ghi kết quả vào mục Kiểm chứng của entry nhật ký. Không commit.
>
> Cuối phiên báo lại ngắn: file đã sửa/tạo, kết quả từng lệnh kiểm chứng, kết quả test chữ có dấu ở bước 3, và chỗ nào em phải tự chọn.

## Nội dung AI tạo ra
Đường dẫn tính từ `backend/`.

- **API ảnh hưởng** (`GET /api/v1/users/{userID}/impact`): query `ListActiveManagedProjects`, `GetUserWorkload` trong `db/queries/app_user.sql`; `ProjectRef`, `UserImpact`, `GetImpact` trong `internal/application/account/ports.go`; use case `GetUserImpact` trong `account/service.go`; `GetImpact` trong `internal/infrastructure/postgres/user_repo.go`; handler `impact` và route trong `internal/transport/httpapi/user_handler.go`, `router.go`.
- **Chuẩn hóa NFC**: `NormalizeOrgName` (`internal/domain/org.go`, dùng chung cho phòng ban, chức danh, kỹ năng, nhãn) và `normalizeFullName` (`account/service.go`). `go.mod`: `golang.org/x/text` từ indirect thành direct.
- **Khóa đổi giờ Story Point**: query `CountRunningProjects` (`db/queries/project.sql`), `ErrSettingProjectsRunning` (`internal/domain/errors.go`), kiểm tra trong `internal/application/setting/service.go`, `SettingRepo.CountRunningProjects` (`postgres/task_repo.go`), trường `runningProjectCount` (`httpapi/task_handler.go`).
- **Thông báo lỗi**: viết lại 9 câu trong `httpapi/errors.go`, thêm `SETTING_PROJECTS_RUNNING` (409). Mã lỗi và HTTP status cũ giữ nguyên.
- **Code sinh lại bằng `make sqlc`**: `sqlcgen/app_user.sql.go`, `project.sql.go`, `querier.go`.
- **Test**: `domain/org_test.go`, `account/profile_test.go`, `account/service_test.go` (fake), `setting/setting_test.go`, `httpapi/org_api_test.go`, `httpapi/auth_api_test.go` (fake), `httpapi/task_api_test.go`, `postgres/org_integration_test.go`, file mới `postgres/impact_integration_test.go`.
- **Tài liệu**: tiểu mục "Validation thao tác Admin" trong `docs/decisions.md` (gốc repo).

Chỗ AI tự chọn:
- Query impact đặt ở `app_user.sql` vì là câu hỏi về một tài khoản và `UserRepo` dùng; query đếm dự án chạy dở đặt ở `project.sql`.
- `openTaskCount` đếm cả công việc cha lẫn công việc con.
- Dự án trùng tên thì sắp tiếp theo id để thứ tự ổn định.
- Giá trị ngoài 1–40 báo `SETTING_INVALID` trước khi xét dự án chạy dở.
- Kiểm tra dự án chạy dở rồi mới ghi, không nằm trong một transaction: nếu đúng lúc đó có dự án chuyển sang chạy thì vẫn có thể lọt.
- Test trùng tên tiếng Việt đi qua `org.Service` vì việc chuẩn hóa nằm ở service, không ở repository.

## Phần tôi đã sửa / hoàn thiện
(Claude soạn theo trao đổi trong luồng ngày 17/12/2026; anh đọc lại và sửa nếu cần trước khi chốt.)
- Yêu cầu rà lại toàn bộ thao tác CRUD của Admin (trùng tên, xóa mục đang dùng, tự khóa/tự hạ vai trò) vì người dùng thật hay thao tác nhầm; gộp với Admin C (test 1.5–1.11).
- Đọc bảng audit V1–V5, Q1–Q6 và chốt: đổi vai trò chỉ hỏi lại khi người đó ở dự án còn hoạt động; hạ/khóa Manager đang phụ trách dự án vẫn cho làm nhưng cảnh báo tên dự án; giờ cho 1 Story Point chỉ đổi được khi không còn dự án chạy dở; tắt Trợ lý AI phải hỏi lại.
- Chốt 5 nguyên tắc validation và hộp xác nhận để áp cho các vai trò khác.
- Tự chạy vòng C1 trong terminal, đọc báo cáo kiểm chứng; chuyển cảnh báo bảo mật của script tự chạy cho Claude siết quyền trước khi chạy tiếp.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Không ghi nhận lỗi nào trong phiên này | | | |

## Kiểm chứng
Chạy trong `backend/`, ngày 2026-12-16:
- `gofmt -l ./internal ./cmd`: không in file nào.
- `go vet ./...`: sạch. Chạy thêm `go vet -tags=integration ./internal/infrastructure/postgres/`: sạch.
- `go test` cho 6 package (domain, account, org, label, setting, httpapi): tất cả `ok`.
- `go test -tags=integration -run 'Org|Impact|User|Setting' ./internal/infrastructure/postgres/...` trên CSDL `worktrack_it_testcases`: `ok`. Chạy lại với `-v -count=1`: 8 test PASS, không test nào bị bỏ qua.
- `golangci-lint run ./...`: `0 issues.`
- Chữ có dấu: `lower()` của Postgres hạ được chữ tiếng Việt. "ĐIỆN TỬ", "  điện   tử " và "Kế toán" dạng NFD đều bị chặn với `ErrJobTitleNameTaken`; không cần đổi index hay migration.

## Vòng C2 — frontend (16/12/2026)

### Prompt vòng C2 (tóm tắt)
> Chế độ tự chạy, chỉ sửa frontend trên nhánh `fix/validation-admin`, không commit/push. Làm theo 5 nguyên tắc chốt 16/12/2026 (backend chặn thật, giao diện khóa nút kèm lý do; giới hạn form theo backend; lỗi gồm vì sao và làm gì; hỏi lại khi xóa, khóa, đổi quyền, đổi cấu hình dùng chung; form sửa dở thì hỏi "Bỏ thay đổi chưa lưu?"). Việc cần làm: 0 đổi câu email trùng; V1 tên tối đa 100 ký tự; V2 hộp xóa bị khóa kèm lý do; V4 hỏi bỏ thay đổi; Q1/Q2 hỏi khi đổi vai trò (dùng API impact); Q2/Q3 hộp khóa nêu dự án phụ trách và số việc chưa xong; Q4 hỏi khi tắt AI; Q5 hỏi khi đổi giờ Story Point và khóa khi còn dự án chạy dở; thêm test; cập nhật tài liệu. Không dùng window.confirm, dùng Dialog trong `@/shared/ui`. Lựa chọn nghiệp vụ chưa có thì ghi vào "Cần anh quyết".

### Nội dung AI tạo ra
Đường dẫn tính từ `frontend/src/`.
- **Câu chữ**: `shared/lib/messages.ts`, gồm các nhóm `common.discard*`, `admin.users.lock*`, `admin.userForm.roleChange*`, `admin.org` (nameTooLong, jobTitleInUse, skillInUse, departmentHasChildren, departmentHasMembers), `ai.settings.disable*`, và nhóm mới `tasks.settings`. Câu email trùng cũng được đổi.
- **Tên 100 ký tự**: `admin/model/schemas.ts`, gồm `ORG_NAME_MAX`, `normalizeOrgName` (NFC, cắt, gộp khoảng trắng). Đếm ký tự bằng `Array.from` sau khi chuẩn hóa.
- **Hỏi bỏ thay đổi**: file mới `admin/hooks/useDiscardGuard.ts` và `admin/components/DiscardButtons.tsx`. Đã gắn vào `NameDialog.tsx` và `UserFormDialog.tsx`.
- **Xóa bị khóa kèm lý do**: thêm prop `blockedReason` cho `ConfirmDeleteDialog.tsx`, `childCountOf` cho `departmentTree.ts`. Lý do lấy từ `DepartmentsPanel.tsx` (xét phòng con trước, rồi nhân sự) và `CatalogPanel.tsx`.
- **API ảnh hưởng**: `getUserImpact` (`admin/api/adminApi.ts`), type `UserImpact`, `useUserImpact` và `useFetchUserImpact` (`admin/api/queries.ts`).
- **Đổi vai trò**: `UserFormDialog.tsx` có thêm bước xác nhận trong cùng hộp, nêu số dự án và tên dự án đang phụ trách. Hạ quyền thì nút màu đỏ.
- **Khóa tài khoản**: `LockUserDialog.tsx` nêu dự án đang phụ trách và số việc chưa xong.
- **Tắt AI**: `ai/components/AiSettingsPanel.tsx` hỏi lại khi chuyển từ bật sang tắt.
- **Story Point**: thêm `runningProjectCount` vào `tasks/model/types.ts`. `tasks/components/SettingsPanel.tsx` hỏi khi đổi số giờ, và khóa ô cùng nút Lưu kèm lý do khi còn dự án chạy dở. Lỗi `SETTING_PROJECTS_RUNNING` hiện bằng FormAlert.
- **Test**: `AdminOrgView.test.tsx` (khóa xóa phòng ban/chức danh/kỹ năng, 100/101 ký tự, bỏ thay đổi, đổi vai trò), `LockUserDialog.test.tsx`, `AiSettingsPanel.test.tsx`, `SettingsPanel.test.tsx`, `model.test.ts` (NFC, gộp khoảng trắng). `LabelsPanel.test.tsx` được cập nhật theo câu mới.
- **Tài liệu**: thêm mục "Validation và hộp xác nhận" vào `docs/review/kiem-tra/nguyen-tac-giao-dien.md`. Sửa dòng Admin C trong `ban-giao-tien-do.md`. Tạo mới `audit-validation-role-khac.md` với 2 dòng "Cần anh quyết".

Chỗ AI tự chọn (kỹ thuật):
- Mở rộng `ConfirmDeleteDialog` bằng prop `blockedReason`, không tạo hộp mới.
- Không dùng `maxLength` cho ô tên: thuộc tính này đếm theo đơn vị UTF-16 trước khi chuẩn hóa và cắt chữ mà không báo, nên chữ có dấu dạng tách (NFD) có thể bị chặn sai.
- Dialog không mở chồng lên nhau được, nên bước "Bỏ thay đổi?" và "Đổi vai trò?" đổi tiêu đề và nút ngay trong cùng hộp. Form được ẩn bằng `hidden` để giữ giá trị đã nhập. Bấm Esc ở bước hỏi thì quay lại form.
- Tải impact bị lỗi: đổi vai trò vẫn hỏi xác nhận, khóa tài khoản vẫn cho làm (vì backend là nơi chặn thật). Mở khóa thì không gọi impact.
- Giữ nguyên số giờ Story Point cũ mà bấm Lưu thì lưu luôn, không hỏi.
- Nút xác nhận ghi "Tắt Trợ lý AI" và "Đổi số giờ".

### Lỗi / ảo giác của AI (vòng C2)
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Lỗi có sẵn: frontend so mã `EMAIL_TAKEN` trong khi backend trả `USER_EMAIL_TAKEN`, nên câu email trùng không bao giờ hiện dưới ô | Mã lỗi viết tay ở frontend không khớp `httpapi/errors.go` | Đối chiếu khi đổi câu báo email trùng | Sửa so khớp thành `USER_EMAIL_TAKEN`, có test |
| Hai lần định nghĩa component bên trong component (AiSettingsPanel, SettingsPanel) để bọc Dialog và form | AI viết vội | Tự soát lại code trước khi chạy test | Bỏ component lồng, trả về fragment `<>…</>` |
| `let hint = t.hint` bị TypeScript suy ra kiểu literal, gán câu khác thì lỗi | Suy kiểu của `as const` trong messages | `npm run typecheck` | Khai báo `let hint: string` |
| Import `Role` từ đường dẫn sâu | Đoán đường dẫn | Typecheck và quy tắc chỉ import qua `features/<x>/index.ts` | Đổi sang `@/features/auth` |
| Test dùng tên nút "Xóa phòng Phòng Backend", trong khi nhãn đã bỏ chữ "phòng" lặp | Không đọc helper đặt nhãn trước khi viết test | vitest báo không tìm thấy nút | Sửa thành "Xóa Phòng Backend" / "Xóa Phòng Kinh doanh" |
| Dùng `qc.fetchQuery`, hàm đã bị đánh dấu deprecated | Theo thói quen API cũ của TanStack Query | eslint `no-deprecated` | Đổi sang `qc.query(options)` theo gợi ý của lint |

### Kiểm chứng (vòng C2)
Chạy trong `frontend/`, ngày 2026-12-16:
- `npx prettier --check src/features/admin src/features/tasks src/features/ai src/shared/lib/messages.ts`: All matched files use Prettier code style.
- `npx eslint src/features/admin src/features/tasks src/features/ai`: sạch, sau khi sửa 3 lỗi (fetchQuery deprecated, 2 arrow trả về void).
- `npm run typecheck`: sạch.
- `npx vitest run src/features/admin src/features/tasks/components src/features/ai`: 14 file, 223 test đều pass.
- Chưa chạy `make lint`, `make test` toàn bộ và chưa kiểm thử tay trên giao diện (frontend làm ở vòng C2).
