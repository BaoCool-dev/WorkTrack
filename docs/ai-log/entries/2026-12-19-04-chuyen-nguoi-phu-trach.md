---
title: Chuyển người phụ trách dự án (A1)
date: 2026-12-19
tool: Claude Code
model: claude-opus-5-5
surface: terminal
type: code
scope: CF-02, CF-03
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Admin và CEO chuyển được người phụ trách dự án ở trang Nhân sự (CF-02, CF-03), để dự án không bị kẹt khi Manager bị khóa hoặc hạ quyền. Người cũ vẫn là thành viên, việc và giờ đã ghi giữ nguyên.

## Prompt đã dùng
Lập kế hoạch:
> Theo CLAUDE.md §7 (việc LỚN: đụng API, CSDL, phân quyền). Trình plan đủ 4 bước, chờ tôi duyệt rồi mới code.
> Nhánh: đã tạo bằng `./scripts/fix.sh moi chuyen-phu-trach` (bỏ qua dòng "tạo nhánh từ c8eeecb" bên dưới).
>
> Yêu cầu plan:
> - Bước 2 phải có bảng vai trò × hành động cho PUT /projects/{id}/manager (Admin, CEO, Manager phụ trách, Manager khác, Member, người ngoài dự án → mã trả về).
> - Bước 4 chia ít nhất 2 lát: (1) API + test backend, (2) giao diện + test Vitest. Mỗi lát ghi sẵn tên test và kịch bản bấm tay. Mỗi lát một commit.
> - Phần tài liệu (decisions.md, ban-giao-tien-do.md, bang-chot-pham-vi.md) làm cuối, chỉ grep đúng chỗ.
> - Ước lượng số dòng code. Nếu vượt khoảng 400 dòng (không tính test) thì đề xuất tách nhánh.
>
> Yêu cầu nghiệp vụ (đã chốt 17/12), giữ nguyên:
> ## Việc cần làm
>
> ### Backend
> 1. Quyền mới `authz.TransferProject` (`projects.transfer`), thêm vào `adminPerms` (nên Admin và CEO đều có).
> 2. `PUT /api/v1/projects/{projectID}/manager`, body `{ "managerId": "<uuid>" }`. Đặt route ngoài nhóm cần là thành viên dự án (Admin không xem được dự án). Service `project.Service.TransferManager` trong một transaction:
>    - Khóa hàng dự án (`FOR UPDATE`). Không có dự án → 404.
>    - Người nhận phải có vai trò Manager và đang active. Sai → 422 `PROJECT_MANAGER_INVALID`, câu lỗi: "Người nhận phải là Quản lý dự án đang hoạt động. Chọn người khác."
>    - Trùng người đang phụ trách → 422 `PROJECT_MANAGER_SAME`: "Người này đang phụ trách dự án rồi."
>    - Cho phép với mọi trạng thái dự án, kể cả đã đóng (để còn người mở lại được).
>    - Nếu người nhận chưa là thành viên thì thêm vào `project_member`. Người cũ vẫn giữ là thành viên (giữ lịch sử việc, log giờ). Không đụng tới việc của người cũ.
>    - Ghi activity log: "chuyển người phụ trách A → B".
>    - Nếu module notification có sẵn hàm tạo thông báo thì báo cho người nhận: "Anh/chị được giao phụ trách dự án X". Không có sẵn thì bỏ qua, ghi vào entry.
> 3. API gợi ý người nhận: `GET /api/v1/users?role=manager&status=active` đã đủ thì dùng lại, không thêm API.
> 4. Test service: thành công (người mới thành thành viên, log có dòng), người nhận là Member/đã khóa/pending → lỗi, trùng người → lỗi, Manager thường gọi → 403, dự án đã đóng vẫn chuyển được. Test handler cho mã lỗi. Chạy chỉ các test package `project`, `authz`, `httpapi` liên quan.
> [rút gọn: bỏ phần Hiện trạng, Frontend, Tài liệu, Kiểm chứng; nội dung nằm trong kế hoạch đã duyệt bên dưới]

Làm tiếp lát 1–3:
> Tiếp tục việc A1 trên nhánh fix/chuyen-phu-trach. Plan ĐÃ DUYỆT nằm ở .ai-log/plans/a1-chuyen-phu-trach.md: đọc file đó trước (từng đoạn 40 dòng), làm đúng theo, không đổi quyết định.
>
> Hiện trạng: code backend lát 1 đã viết (xem git status, git diff --stat), CHƯA có test. Làm tiếp:
> 1. Kiểm nhanh code lát 1 khớp plan (đọc diff theo từng file, không đọc cả lúc). Thiếu gì thì bổ sung.
> 2. Viết test lát 1 theo plan, chạy test liên quan + tích hợp bằng TEST_DATABASE_URL (lệnh trong plan). Xong lát 1 thì báo ngắn rồi làm tiếp lát 2, lát 3.
>
> Giữ ngữ cảnh nhỏ: đọc tối đa 40 dòng một lần, mọi lệnh test/lint đều | tail -30, KHÔNG đọc docs/decisions.md trừ grep đúng dòng, không đọc file sqlcgen. Dùng Edit, không commit.

Lát 4, sau khi bấm thử:
> Lát 4 trên nhánh fix/chuyen-phu-trach (người dùng yêu cầu thêm sau khi bấm thử). Chỉ sửa LockUserDialog và hộp đổi vai trò trong features/admin, cùng test của chúng.
> - Câu chính giữ ngắn: "Người này sẽ không đăng nhập được cho tới khi được mở khóa."
> - Phần dự án đặt trong một khung cảnh báo (token warn của design-system, icon cảnh báo, không in hoa): dòng đậm "Đang phụ trách N dự án"; liệt kê tối đa 3 tên, còn lại "+M dự án khác"; dòng đậm cuối "Sau khi khóa, hãy chuyển các dự án này: menu ⋯ → Chuyển dự án." (hộp đổi vai trò: "Trước khi đổi vai trò, ...").
> - Icon cảnh báo ở tiêu đề hộp đang gần như không thấy: kiểm lại kích thước/màu theo design-system.
> Test Vitest: N=1, N=3, N=10 (hiện 3 tên + "+7"), không có dự án thì không có khung. Chạy prettier/eslint/typecheck/vitest src/features/admin | tail -30. Không commit. Báo cáo 3 mục rồi dừng.

Review và thử giao diện ban đêm (chế độ tự chạy, không sửa code):
> Chạy skill code-review (mức medium) trên git diff hiện tại của nhánh (A1 lát 1–4, chưa commit). KHÔNG sửa code, chỉ liệt kê phát hiện kèm file:dòng và mức độ.
> Test giao diện thật chức năng A1 (chuyển người phụ trách dự án) bằng công cụ mcp__pwui__* (Playwright headless). KHÔNG sửa code.
> [rút gọn: bỏ tài khoản, mật khẩu và 8 bước kịch bản]

Ba sửa nhỏ và entry này:
> Nhánh fix/chuyen-phu-trach, A1 đã duyệt (plan ở .ai-log/plans/a1-chuyen-phu-trach.md). Làm 3 sửa nhỏ do code-review và test giao diện đêm qua tìm ra (.ai-log/night/20261219-0344/bao-cao.md), không làm gì khác:
> 1. project/service.go TransferManager: đọc người nhận bằng FOR SHARE trong cùng transaction (thêm query sqlc nếu cần, make sqlc). Thêm/cập nhật test.
> 2. frontend useTransferManager onSuccess: invalidate thêm reportKeys (Dashboard công ty).
> 3. TransferProjectsDialog: danh sách dự án cuộn bên trong, nút Đóng luôn hiện ở chân hộp (1366x768 và 1024x768). Thêm test nếu hợp lý.
> Ghi vào entry mục "Cần anh quyết đã chốt": hai Admin cùng chuyển → chấp nhận; Manager cũ ghi đúng lúc chuyển (task/subtask/timelog) → chấp nhận, ghi tồn đọng; nút cho người đã hạ quyền → nhánh sau; thông báo cho người nhận → để sau.
> Sau đó tạo entry AI log cho toàn bộ A1 (skill ai-usage-log, tên 2026-12-19-04-chuyen-nguoi-phu-trach.md), để trống "Phần tôi đã sửa".
> Kiểm chứng: make lint, make test, test tích hợp bằng TEST_DATABASE_URL như plan, | tail -30. Không commit. Báo cáo 3 mục rồi dừng.

## Kế hoạch đã duyệt
- API `PUT /api/v1/projects/{projectID}/manager`, quyền mới `projects.transfer` cho Admin và CEO. Manager, Member nhận 403, kể cả với dự án không tồn tại. Không migration.
- Người nhận phải là Manager đang hoạt động (422 `PROJECT_MANAGER_INVALID`); trùng người đang phụ trách thì 422 `PROJECT_MANAGER_SAME`, xét trùng trước. Dự án đã đóng vẫn chuyển được.
- `GET /users/{id}/impact` trả mọi dự án đang phụ trách kèm `status`; hộp khóa và hộp đổi vai trò tự lọc dự án còn hoạt động, chỉ nhắc, không chặn.
- Menu "⋯" của hàng Manager (kể cả đã khóa) luôn có "Chuyển dự án"; chỉ gọi impact khi mở hộp thoại.
- Ba lát: API và test backend; giao diện và Vitest; tài liệu. Lát 4 (khung cảnh báo) và ba sửa nhỏ được yêu cầu thêm sau.
- Ngoài phạm vi: thông báo cho người nhận, chuyển nhiều dự án một lần, chuyển từ trang dự án, chặn khóa/hạ quyền, giao lại việc của người cũ.

## Cần anh quyết đã chốt
- Hai Admin cùng chuyển một dự án (hộp thoại mở từ trước có thể lấy dự án khỏi người vừa nhận): **chấp nhận**, không thêm 409.
- Manager cũ ghi đúng lúc dự án đang được chuyển (`task`, `subtask`, `timelog`): **chấp nhận, ghi tồn đọng**. Các service này xét quyền bằng `ManagerID` đọc trước khi khóa dự án. Riêng `project/service.go` đã xét lại sau khóa.
- Nút "Chuyển dự án" cho người đã bị hạ quyền mà còn phụ trách dự án: **làm ở nhánh sau**.
- Thông báo cho người nhận dự án: **để sau**, vì bảng `notification` bắt buộc `task_id` nên cần migration.

## Nội dung AI tạo ra
- **Lát 1, backend:** quyền `TransferProject` (`authz.go`); `Service.TransferManager` và xét lại người phụ trách sau khi khóa dự án (`lockOpen`, `Update` trong `project/service.go`); query `UpdateProjectManager`, `ListManagedProjects`; handler, route, mã lỗi; test authz, service, API và tích hợp.
- **Lát 2, giao diện:** `TransferProjectsDialog.tsx`, `useTransferManager`, mục menu ở `UsersPanel.tsx`, câu chữ trong `messages.ts`; test Vitest.
- **Lát 3, tài liệu:** `decisions.md` (mục A, C), `ban-giao-tien-do.md`, `bang-chot-pham-vi.md`.
- **Lát 4:** `ManagedProjectsNotice.tsx`, `managedProjects.ts`: khung cảnh báo tối đa 3 tên dự án, dùng chung cho hộp khóa và hộp đổi vai trò.
- **Ba sửa nhỏ:**
  - Query `GetMemberCandidateForShare` (`FOR SHARE`); `TransferManager` dùng query này để đọc người nhận. Thêm 2 test tích hợp chạy đồng thời.
  - `useTransferManager` làm mới thêm `reportKeys.all`; test mới `queries.test.tsx`.
  - Danh sách trong `TransferProjectsDialog` cuộn bên trong (`max-h-96`), nút "Đóng" luôn hiện.

## Phần tôi đã sửa / hoàn thiện
- Phát hiện vấn đề khi rà nghiệp vụ vai trò Admin (17/12): khóa hoặc hạ quyền một Manager thì dự án của họ "mồ côi", không ai sửa hay nghiệm thu được. Tôi chốt cho Admin/CEO chuyển người phụ trách; người cũ vẫn là thành viên; khóa/hạ quyền chỉ nhắc, không chặn.
- Đây là việc đầu tiên làm theo quy trình mới (CLAUDE.md §7): tôi đọc plan 4 bước, kiểm bảng vai trò × hành động, và yêu cầu chạy test tích hợp bằng TEST_DATABASE_URL thay vì bỏ qua vì "cần Docker".
- Bấm thử trên giao diện thấy cảnh báo ở hộp khóa quá dài, không nổi bật, nên yêu cầu thêm lát 4: khung cảnh báo màu vàng, chữ đậm, tối đa 3 tên dự án.
- Cho agent chạy kiểm chứng và test giao diện ban đêm, sáng đọc báo cáo. Chốt các điểm review: hai Admin cùng chuyển và Manager cũ ghi đúng lúc chuyển → chấp nhận (công ty nhỏ, rất hiếm); khóa dòng người nhận (FOR SHARE), làm mới cache Dashboard, nút Đóng cố định → sửa luôn; nút chuyển cho người đã hạ quyền → nhánh sau; thông báo cho người phụ trách mới → để sau.
- Muốn đổi tên dự án demo cho hợp công ty phần mềm; làm ở nhánh riêng.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| `TransferManager` đọc người nhận không khóa hàng, nên dự án có thể về tay người vừa bị khóa hoặc hạ quyền | Plan và code chỉ khóa hàng dự án, bỏ sót hàng tài khoản | Skill `code-review` | Đọc bằng `FOR SHARE` trong cùng transaction; test tích hợp đỏ khi bỏ khóa |
| Chuyển xong, Dashboard công ty còn hiện người phụ trách cũ tối đa 30 giây | Chỉ làm mới cache impact và dự án, quên cache báo cáo | Skill `code-review` | Làm mới thêm `reportKeys.all`, có test |
| Người phụ trách nhiều dự án phải cuộn hết hộp thoại mới thấy nút "Đóng" | Không thử với danh sách dài khi viết giao diện | Thử giao diện bằng Playwright với 11 dự án | Cho riêng danh sách cuộn |

## Tồn đọng
- `task`, `subtask`, `timelog`: xét lại người phụ trách sau khi khóa dự án (đã chấp nhận, xem trên).
- Thông báo bình luận ở việc có sẵn vẫn gửi cho người tạo việc (thường là Manager cũ), người phụ trách mới không nhận. Code-review lần đầu nêu, chưa được chốt.

## Kiểm chứng
- `make lint`: xanh (backend 0 issues; eslint, tsc, prettier sạch).
- `make test`: xanh (Go; frontend 44 file, 578 test).
- Tích hợp với `TEST_DATABASE_URL`, `-tags=integration ./internal/infrastructure/postgres/...`: ok. Các test `TransferManager` và `Impact` đều PASS, không SKIP.
- Kiểm ngược: bỏ `FOR SHARE` thì 2 test đồng thời đỏ; bỏ `reportKeys` thì test cache đỏ. Đã khôi phục cả hai.
- Đo hộp thoại trên Chromium với API giả lập, 11 dự án, ở 1366x768 và 1024x768: nút "Đóng" luôn trong khung, hộp không cuộn, không cuộn ngang; câu hỏi lại ở dòng cuối hiện trọn trong vùng cuộn.
- Đêm 19/12, trước ba sửa nhỏ: thử trên app thật 8 bước đều đạt (`.ai-log/night/20261219-0344/ket-qua-ui.md`, không commit).
- Skill `code-review` (mức low) sau ba sửa nhỏ: không có phát hiện.
