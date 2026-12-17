Vòng C1 (backend): Validation thao tác CRUD màn Admin, gộp Admin C (test 1.5–1.11) [CF-01][CF-02]. Nhánh hiện tại: fix/validation-admin. Phiên này chỉ làm backend, frontend để vòng C2.

## Cách làm (bắt buộc)
- Sửa file bằng công cụ Edit (tạo file mới bằng Write). Không viết script sửa file, không dùng sed -i, không dùng subagent.
- Đọc file bằng `sed -n 'a,bp'`, mỗi lần tối đa 40 dòng. Tìm bằng grep -n trước rồi mới đọc đúng đoạn.
- KHÔNG đọc nguyên docs/decisions.md (114KB) hay file lớn nào. Cần gì thì `grep -n` rồi `sed -n` đoạn đó.
- Mọi lệnh chạy kèm `2>&1 | tail -30`. Chỉ chạy test của các package liên quan (liệt kê ở mục Kiểm chứng), không chạy toàn bộ.
- Không đọc/sửa `.env*`. Không sửa code sinh tự động trong sqlcgen/ (sửa .sql rồi `make sqlc`). Không sửa migration cũ; vòng này không cần migration.
- Không commit. Không push.

## Quyết định anh đã chốt (16/12/2026), dùng luôn, không hỏi lại
1. Backend vẫn là nơi chặn thật. Các chặn hiện có giữ nguyên: trùng tên không phân biệt hoa thường, xóa phòng ban còn con/còn nhân sự, xóa chức danh/kỹ năng/nhãn đang dùng, tự khóa, tự đổi vai trò, Admin active cuối cùng.
2. Đổi vai trò hoặc khóa một người đang tham gia dự án còn hoạt động (status `new`, `in_progress`, `paused`): **vẫn cho làm, không chặn**, nhưng giao diện phải hỏi lại và cảnh báo (vd. đang phụ trách N dự án, đang có M việc chưa xong). Backend chỉ cần cung cấp dữ liệu để cảnh báo.
3. Thông báo lỗi tiếng Việt theo mẫu "vì sao + làm gì tiếp".
4. Đổi số giờ cho 1 Story Point: chỉ được đổi khi không còn dự án nào chạy dở (backend chặn thật, giao diện hỏi lại trước khi lưu).

## Việc cần làm
Đọc trước (theo cách đọc ở trên): backend/CLAUDE.md, internal/application/account/ports.go và service.go (hàm UpdateUser, LockUser, lockTarget), internal/transport/httpapi/router.go dòng 135–146, user_handler.go (hàm get), errors.go dòng 55–90 và 115–170, internal/domain/org.go (NormalizeOrgName), db/queries/app_user.sql và project.sql.

1. **API ảnh hưởng trước khi đổi vai trò/khóa**: `GET /api/v1/users/{userID}/impact` (đặt trong nhóm `/users`, quyền `ManageUsers` như các route cạnh đó). Trả JSON (tên trường camelCase theo quy ước hiện có):
   - `managedProjects`: danh sách `{id, name}` các dự án còn hoạt động (status new/in_progress/paused) mà người này là `manager_id`, sắp theo tên.
   - `memberProjectCount`: số dự án còn hoạt động người này là thành viên (project_member), tính cả dự án họ phụ trách.
   - `openTaskCount`: số công việc giao cho người này (`task.assignee_id`) nằm ở cột có `status_group` khác `done`, trong dự án còn hoạt động.
   Viết query sqlc (đặt ở app_user.sql hoặc project.sql, theo chỗ hợp lý hơn, ghi lý do), chạy `make sqlc`, thêm vào store của account, use case `GetUserImpact(actor, id)` có `authz.Require(actor, authz.ManageUsers)` và trả `ErrUserNotFound` khi không có người đó. Không thay đổi hành vi UpdateUser/LockUser.
2. **Chuẩn hóa Unicode tên (V5)**: trong `domain.NormalizeOrgName` và `normalizeFullName` (account) chuẩn hóa NFC (`golang.org/x/text/unicode/norm`, đã có trong go.mod dạng indirect, chạy `go mod tidy` để thành direct) trước khi gộp khoảng trắng và đếm ký tự. Test bảng: chuỗi dấu tổ hợp (NFD) "Kế toán" ra đúng "Kế toán" dạng NFC; khoảng trắng thừa giữa các từ bị gộp.
3. **Test integration trùng tên tiếng Việt** (trong org_integration_test.go, theo kiểu test sẵn có, `-tags=integration`): tạo chức danh "Điện tử" rồi tạo "ĐIỆN TỬ" và "  điện   tử " → `ErrJobTitleNameTaken`; tạo bản NFD của "Kế toán" sau bản NFC → bị chặn trùng. Nếu `lower()` của Postgres không hạ được chữ có dấu thì báo lại trong phần tóm tắt cuối phiên (KHÔNG tự đổi index hay migration).
4. **Viết lại thông báo lỗi (V3)** trong errors.go (giữ nguyên mã lỗi và HTTP status, chỉ đổi câu chữ). Sửa các test đang so khớp câu cũ:
   - `USER_EMAIL_TAKEN`: "Email này đã có tài khoản. Hãy tìm người đó trong Danh sách nhân sự hoặc dùng email khác."
   - `JOB_TITLE_NAME_TAKEN`: "Đã có chức danh này (không phân biệt hoa thường). Hãy dùng tên khác."
   - `SKILL_NAME_TAKEN`: "Kỹ năng này đã có trong danh mục (không phân biệt hoa thường). Hãy dùng tên khác."
   - `LABEL_NAME_TAKEN`: "Nhãn này đã có trong danh mục (không phân biệt hoa thường). Hãy dùng tên khác."
   - `DEPARTMENT_NAME_TAKEN`: "Phòng ban cha này đã có phòng ban cùng tên (không phân biệt hoa thường). Hãy dùng tên khác."
   - `JOB_TITLE_IN_USE`: "Chức danh đang được gán cho nhân sự. Hãy đổi chức danh của những người đó trước rồi xóa."
   - `SKILL_IN_USE`: "Kỹ năng đang có trong hồ sơ nhân sự. Hãy gỡ kỹ năng khỏi hồ sơ của họ trước rồi xóa."
   - `LABEL_IN_USE`: "Nhãn đang được gắn vào công việc. Hãy gỡ nhãn khỏi các công việc đó trước rồi xóa."
   - `VALIDATION_FAILED`: "Dữ liệu gửi lên không hợp lệ. Hãy kiểm tra lại các ô đang báo lỗi rồi gửi lại."
   Các câu khác đã đủ "vì sao + làm gì" thì giữ nguyên.
5. **Khóa đổi giờ Story Point khi còn dự án chạy dở**: "chạy dở" = dự án có status `in_progress` hoặc `paused`. Trong `setting.Service.Update` (giờ cho 1 Story Point), nếu số dự án chạy dở > 0 thì trả lỗi mới `domain.ErrSettingProjectsRunning` → 409 mã `SETTING_PROJECTS_RUNNING`, câu: "Đang có dự án chạy dở nên chưa đổi được số giờ cho 1 Story Point. Hãy đổi sau khi các dự án đó đã hoàn thành hoặc hủy." Nếu giá trị gửi lên bằng đúng giá trị hiện tại thì không báo lỗi. GET `/settings` trả thêm trường `runningProjectCount` (số dự án chạy dở) để giao diện báo trước. Viết query đếm bằng sqlc. Cấu hình Trợ lý AI KHÔNG bị khóa kiểu này.
6. **Test**: test cho bước 5 (có dự án in_progress → 409; chỉ có dự án new/completed/cancelled → đổi được; gửi đúng giá trị cũ → không lỗi). Test service cho GetUserImpact (Admin/CEO xem được; Manager/Member 403; người không tồn tại 404), test API trong httpapi theo kiểu test sẵn có, test integration cho query impact (một Manager phụ trách 1 dự án in_progress + 1 dự án completed → managedProjects chỉ có 1; việc ở cột done không đếm).
7. **Tài liệu** (chỉ grep vị trí rồi Edit):
   - docs/decisions.md: tạo tiểu mục `### Validation thao tác Admin (người dùng chốt 2026-12-16)` ngay trước dòng `## B. Mặc định tạm` (`grep -n "^## B"`), dạng bảng Ngày | Quyết định như các tiểu mục trên, ghi 4 quyết định ở đầu prompt này và việc chuẩn hóa NFC.
   - Nhật ký AI: tạo entry mới bằng `python3 scripts/ai-log/ai_log.py new` (chủ đề validation-admin, CF-01, CF-02), điền Mục tiêu, Prompt đã dùng (dán prompt này), Nội dung AI tạo ra, Lỗi/ảo giác nếu có, Kiểm chứng. Để trống "Phần tôi đã sửa / hoàn thiện" (anh tự viết). Về sau chỉ append.

## Kiểm chứng (chỉ chạy những lệnh này, mỗi lệnh kèm `2>&1 | tail -30`)
- `cd backend && gofmt -l ./internal ./cmd`
- `cd backend && go vet ./...`
- `cd backend && go test ./internal/domain/... ./internal/application/account/... ./internal/application/org/... ./internal/application/label/... ./internal/application/setting/... ./internal/transport/httpapi/...`
- `cd backend && TEST_DATABASE_URL=postgres://worktrack:worktrack@localhost:5432/worktrack_it_testcases?sslmode=disable go test -tags=integration -run 'Org|Impact|User|Setting' ./internal/infrastructure/postgres/...`
- Nếu golangci-lint có sẵn: `cd backend && golangci-lint run ./...`
Ghi kết quả vào mục Kiểm chứng của entry nhật ký. Không commit.

Cuối phiên báo lại ngắn: file đã sửa/tạo, kết quả từng lệnh kiểm chứng, kết quả test chữ có dấu ở bước 3, và chỗ nào em phải tự chọn.
