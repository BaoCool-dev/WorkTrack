# Trả lời 12 nhận xét của giảng viên (16/12/2026)

Anh chép nguyên văn 12 nhận xét ngày 16/12/2026. Em kiểm lại từng mục trên nhánh `fix/validation-role-khac`. Đường dẫn rút gọn: `BE/` = `backend/internal/`, `FE/` = `frontend/src/`.

Tóm tắt:

| # | Nhận xét | Tình trạng |
| --- | --- | --- |
| 1 | Done rồi lại thấy chưa xong | Đã sửa 13/12 (`3c4104c`) |
| 2 | Cập nhật Story Point khi phát sinh thêm | Đã sửa 13/12 (`f04cc4f`) |
| 3 | Tên cột không trùng | Đã sửa 13/12 (`d8bae64`) |
| 4 | Member gặp lỗi thì liên hệ Admin | Đã sửa 13/12 (`d7dfd60`) |
| 5 | SP khi task nằm ở 2 sprint | Đã làm theo phương án anh chốt `H-GV5(a)` (`502d830`, `e3f12eb`) |
| 6 | Việc con thành checklist | Đã sửa 13/12 (`2f7fac9`) |
| 7 | Đổi người giữa chừng, tính SP cho lương | Đã làm theo phương án anh chốt `H-GV7(b)+(d)` (`d0c5cc1`, `502d830`, `e3f12eb`) |
| 8 | Trễ deadline xử lý thế nào | Đã sửa 13/12 (`e8a6c67`). 2 lỗ hổng đã làm theo phương án anh chốt `H-GV8(b)+(d)` (`d0c5cc1`, `502d830`, `e3f12eb`) |
| 9 | Lưu trữ dự án | Đã sửa 13/12 (`5611589`) |
| 10 | 50+ nhân sự, AI phân bổ thế nào | Đã làm theo phương án anh chốt `H-GV10(b)`, N = 15 (`502d830`, `e3f12eb`) |
| 11 | Deploy chỉ trên main | **Đã sửa hôm nay** (`.github/workflows/deploy.yml`, `docs/deploy.md`) |
| 12 | Đưa lên internet có domain, host | Code và script đã sẵn. Anh cần tự chuẩn bị VPS, domain và secret (mục 12) |

Các mã `H-GV*` nằm trong mục "Cần anh quyết" của `docs/review/kiem-tra/audit-validation-role-khac.md`.

**Về "nhật ký" ở mục 1, 2, 7, 8:** nhật ký hoạt động lưu ở bảng `activity_log` và xem qua API `GET /api/v1/projects/{projectID}/activity` (chỉ đọc, dành cho Manager phụ trách dự án và CEO). Giao diện chưa có màn hình xem nhật ký, dự kiến làm ở bản sau.

---

## 1. "Trường hợp nếu done mà sau thì chưa thấy done thì phải giải quyết như thế nào"

**Hiện trạng trong code**
- Việc cha đã Done vẫn kéo về cột đang làm được, nhưng phải nhập lý do. Logic nằm ở `BE/domain/kanban.go:63` (`IsReopen`) và `BE/domain/kanban.go:89` (`ValidateReopenReason`, 1–500 ký tự). Thiếu lý do thì trả 422 `TASK_REOPEN_REASON_REQUIRED` (`BE/transport/httpapi/errors.go:139`).
- Giao diện mở hộp nhập lý do khi kéo việc ra khỏi nhóm done (`FE/features/kanban/components/KanbanBoard.tsx:281`, `ReopenReasonDialog`). Lý do được ghi vào nhật ký hoạt động.
- Báo cáo lấy **lần vào Done gần nhất** làm ngày hoàn thành (`backend/db/queries/report.sql:7,16-23`). Việc mở lại rồi Done lần nữa sẽ tính theo ngày Done mới.
- Việc mở lại mà từng được nghiệm thu thì bị tính vào tỷ lệ làm lại (cột `rejected`, `report.sql:14`).

**Đã làm:** commit `3c4104c`.

**Câu trả lời cho thầy/cô:** "Manager kéo việc từ Done về cột đang làm. Hệ thống bắt nhập lý do và ghi vào nhật ký. Khi việc Done lại, báo cáo tính theo ngày Done mới. Nếu ngày đó đã qua hạn thì việc bị tính là trễ."

## 2. "Còn thêm thì phải cập nhật story point"

**Hiện trạng trong code**
- Manager sửa được Story Point ở mọi cột trước Done. Mỗi lần sửa ghi `SP: cũ -> mới` vào nhật ký. Giờ ước tính được tính lại theo SP mới (`BE/application/task/service.go:343-351`).
- Việc đã Done thì khóa SP (`BE/domain/task.go:105-110`, 409 `TASK_STORY_POINT_LOCKED`, `errors.go:122`). Câu báo hướng dẫn mở lại việc nếu cần đổi. Ô SP trên form bị vô hiệu kèm lý do (`FE/features/tasks/components/TaskFormDialog.tsx:129-130,193`).

**Đã làm:** commit `f04cc4f`.

**Câu trả lời:** "Phát sinh thêm phần việc thì Manager tăng SP. Hệ thống tính lại giờ ước tính và lưu lịch sử thay đổi. Sau khi Done thì SP bị khóa để số liệu năng suất đã chốt không bị sửa ngầm. Muốn đổi thì phải mở lại việc, và bước mở lại bắt nhập lý do."

## 3. "Thêm ràng buộc tạo cột không trùng tên"

**Hiện trạng trong code**
- Có 3 lớp chặn:
  - Domain kiểm trùng trong cùng yêu cầu (`BE/domain/project.go:188`).
  - CSDL có unique index trên `lower(name)` (`backend/db/migrations/20261120003549_create_project_tables.sql:58`).
  - Repo đổi lỗi vi phạm unique thành `ErrColumnNameTaken` (`BE/infrastructure/postgres/project_repo.go:77`).
- Lỗi trả 409 `COLUMN_NAME_TAKEN` kèm câu "Tên cột đã có trong dự án. Hãy đặt tên khác (không phân biệt hoa thường)." (`errors.go:105`). Form cột hiện lỗi ngay tại ô Tên cột.

**Đã làm:** commit `d8bae64`.

**Câu trả lời:** "Trong một dự án, tên cột không được trùng, kể cả khi chỉ khác chữ hoa chữ thường. Ràng buộc nằm ở cả CSDL lẫn backend, và form báo lỗi ngay tại ô nhập."

## 4. "Member sẽ báo lỗi, có gì liên hệ admin"

**Hiện trạng trong code**
- Mọi lỗi 403 về quyền đều được nối thêm câu "Nếu cần quyền này, hãy liên hệ Quản lý dự án hoặc Quản trị viên." (`BE/transport/httpapi/errors.go:47`, hằng `forbiddenHint`).
- Lỗi 403 do tài khoản bị khóa hoặc chưa kích hoạt giữ câu riêng.
- Trang "không có quyền" ở giao diện dùng cùng câu hướng dẫn (`FE/features/auth/components/ForbiddenState.tsx`).

**Đã làm:** commit `d7dfd60`.

**Câu trả lời:** "Member bấm vào thao tác không có quyền thì thấy câu báo nêu lý do và hướng dẫn liên hệ Quản lý dự án hoặc Quản trị viên. Backend vẫn là nơi chặn thật."

## 5. "Nói về cách tính SP khi một task nằm ở 2 sprint"

**Hiện trạng trong code**
- Hệ thống **không có khái niệm sprint**. Em đã chạy `git grep -iw sprint` trên `backend`, `frontend/src` và `docs/requirements` và không có kết quả nào ngoài `fmt.Sprint`.
- Đơn vị quản lý hiện tại là dự án, cộng với hạn của từng công việc.
- SP của một việc được tính **trọn một lần** khi việc ở nhóm Done (`BE/domain/report.go:161-167`). Không có SP từng phần.
- Báo cáo dự án và Dashboard CEO là **lũy kế**, không lọc theo khoảng thời gian. Chỉ có "giờ đã ghi tuần này" dùng khoảng tuần (`BE/application/report/service.go:67`).

**Đã làm:** chưa. Đây là quyết định nghiệp vụ, em không code. Phương án ở `H-GV5`, tóm tắt:
- (a) Không thêm sprint. Quy ước "SP tính cho kỳ mà việc Done", giống Scrum: việc dở dang không được tính điểm và chuyển sang kỳ sau. Thêm bộ lọc kỳ (từ–đến) theo `done_at` cho báo cáo.
- (b) Thêm thực thể Sprint: bảng `sprint`, cột `task.sprint_id`, bước chuyển việc chưa xong sang sprint sau, biểu đồ velocity.
- (c) Chia SP theo tỷ lệ giờ đã log trong mỗi kỳ.

Em đề xuất **(a)**.

**Cập nhật 16/12 (đợt 2): đã làm theo phương án anh chốt `H-GV5(a)`.** Commit `502d830` (API) và `e3f12eb` (giao diện).
- Báo cáo dự án và Dashboard CEO nhận tham số `from`/`to` (`parsePeriod`, `BE/transport/httpapi/report_handler.go:28`). SP và việc Done được lọc theo ngày Done (`done_at`).
- Nếu "từ" lớn hơn "đến", API trả 400 `PERIOD_INVALID` và form báo lỗi ngay.
- Vẫn không có bảng sprint.

**Câu trả lời:** "WorkTrack dùng Kanban liên tục, không chia sprint. Theo cách làm của Scrum, task kéo dài qua 2 sprint thì sprint đầu không được tính điểm. Toàn bộ SP được ghi cho kỳ mà task Done, nên không có chuyện tính 2 lần hay chia nhỏ. Báo cáo có bộ lọc từ ngày đến ngày theo ngày Done, nên thầy chọn kỳ nào thì SP hiện đúng kỳ đó."

## 6. "Đổi việc con thành một checklist"

**Hiện trạng trong code**
- Mỗi việc con trong chi tiết việc cha có ô tick (`FE/features/tasks/components/SubtasksSection.tsx:229`):
  - Tick thì việc con chuyển sang cột done đầu tiên.
  - Bỏ tick thì việc con về cột đang làm đầu tiên.
- Phần này dùng lại API chuyển cột việc con, không đổi CSDL.

**Đã làm:** commit `2f7fac9`.

**Câu trả lời:** "Việc con hiện dạng checklist ngay trong việc cha: tick là xong, vẫn thấy người nhận và giờ đã log của từng dòng."

## 7. "Nếu 1 task có sự cố cần phải thay phiên nhân viên thì lúc đó tính SP kiểu gì để phù hợp sau này tính lương"

**Hiện trạng trong code**
- Manager được đổi người nhận ở mọi cột. Nếu việc đang làm thì hệ thống kiểm WIP của người mới (`BE/application/task/service.go:355-360`). Lần đổi được ghi "người nhận: A -> B" vào nhật ký (`BE/application/task/activity.go:28-34`).
- **SP và toàn bộ giờ thực tế của việc được tính cho người nhận hiện tại**:
  - Báo cáo gom theo `assignee_id` lúc xem báo cáo (`BE/domain/report.go:244-249`).
  - `actual_minutes` là tổng giờ log của mọi người trên việc đó (`report.sql:3`).
- Người làm trước mất toàn bộ SP. Giờ họ đã log vẫn nằm trong `time_log.user_id`, nên vẫn tách ra được theo người.
- **Lỗ hổng thêm:** việc đã Done vẫn đổi được người nhận. `Update` chỉ khóa SP (`service.go:336`), không khóa người nhận. Vì vậy đổi người nhận sau Done sẽ chuyển SP đã chốt sang người khác.

**Đã làm:** chưa. Đây là quyết định nghiệp vụ, em không code. Phương án ở `H-GV7`, tóm tắt:
- (a) Giữ cách hiện tại, chỉ khóa đổi người nhận sau Done.
- (b) Chia SP theo tỷ lệ giờ mỗi người đã log trên việc đó. Không đổi CSDL.
- (c) Manager chốt phần trăm công cho từng người lúc nghiệm thu. Cần bảng mới.

Em đề xuất **(b)** và khóa người nhận sau Done.

**Cập nhật 16/12 (đợt 2): đã làm theo phương án anh chốt `H-GV7(b)` và `H-GV7(d)`.**
- (d) Sau khi việc Done thì không đổi được người nhận. API trả 409 `TASK_ASSIGNEE_LOCKED`, form khóa ô người nhận và ghi lý do. Commit `d0c5cc1` (API), `e3f12eb` (giao diện).
- (b) Bảng theo người trong báo cáo có thêm cột "SP được ghi nhận". SP của việc gốc đã Done được chia theo tỷ lệ phút mỗi người đã log trên việc đó. Không đổi CSDL. Commit `502d830` (API), `e3f12eb` (giao diện).

**Câu trả lời:** "Hệ thống không tính lương. Nó cung cấp dữ liệu minh bạch để người quản lý quyết định. Khi thay người giữa chừng, SP của task được chia theo tỷ lệ giờ thực tế mỗi người đã log, và báo cáo hiện cột 'SP được ghi nhận' cho từng người. Sau khi task Done thì người nhận bị khóa, nên số liệu đã chốt không đổi được."

## 8. "Khi một người làm task mà trễ deadline thì giải quyết như nào cho hợp lý"

**Hiện trạng trong code**
- Thẻ Kanban hiện "Quá hạn N ngày" cho việc chưa Done (`FE/features/kanban/components/TaskCard.tsx:80`).
- Gia hạn hoặc bỏ hạn bắt buộc nhập lý do. Logic ở `BE/domain/task.go:120-135`; thiếu lý do trả 422 `TASK_DUE_DATE_REASON_REQUIRED` (`errors.go:125`). Form có ô lý do (`TaskFormDialog.tsx:206-225`). Lý do chỉ ghi vào nhật ký hoạt động.
- Báo cáo tuân thủ (CF-10) xếp việc Done thành đúng hạn / trễ / không có hạn theo **ngày Done so với hạn hiện tại** (`BE/domain/report.go:43-53`). Việc chưa Done mà quá hạn được đếm riêng ở ô "Quá hạn" (`report.go:56-58,180-181`), cả theo dự án lẫn theo từng người.

**Còn 2 chỗ trễ hạn không được ghi nhận** (đưa vào `H-GV8`):
1. **Gia hạn xóa dấu vết trễ.** Báo cáo so với hạn *sau khi gia hạn*. Ví dụ: hạn 10/12, Manager lùi sang 20/12 kèm lý do, việc Done 18/12. Báo cáo ghi "đúng hạn", và không lưu hạn ban đầu ở đâu ngoài chuỗi trong nhật ký.
2. **Việc đã Done vẫn gia hạn được.** `Update` chỉ khóa SP khi Done, không khóa hạn (`service.go:336-342`). Gia hạn sau khi Done biến một việc "trễ" thành "đúng hạn".

Ngoài ra hệ thống chưa có cảnh báo trễ hạn chủ động (không có thông báo hay AI cảnh báo). Trợ lý AI hiện chỉ có phân rã và gợi ý nhân sự (`BE/domain/ai.go:20-21`).

**Đã làm:** commit `e8a6c67` (quá hạn N ngày, gia hạn bắt buộc lý do).

**Cập nhật 16/12 (đợt 2): đã làm theo phương án anh chốt `H-GV8(b)` và `H-GV8(d)`.**
- (d) Việc đã Done không đổi được hạn. API trả 409 `TASK_DUE_DATE_LOCKED`, form khóa ô hạn và ghi lý do. Commit `d0c5cc1` (API), `e3f12eb` (giao diện).
- (b) Migration mới thêm `original_due_date` (hạn gốc, giữ nguyên khi gia hạn) và `extension_count` (số lần gia hạn). Báo cáo có thêm cột "Đúng hạn theo hạn gốc" và "Số lần gia hạn", bên cạnh tỷ lệ đúng hạn theo hạn hiện tại. Commit `502d830` (API), `e3f12eb` (giao diện).

**Câu trả lời:** "Trễ hạn được xử lý qua 3 bước:
1. Thẻ đỏ 'Quá hạn N ngày' để Manager thấy ngay.
2. Manager quyết định giao lại cho người khác hoặc gia hạn, và gia hạn bắt buộc ghi lý do.
3. Báo cáo tuân thủ thời hạn tính tỷ lệ đúng hạn cho từng người.

Hệ thống lưu hạn gốc và đếm số lần gia hạn, nên báo cáo phân biệt 'đúng hạn theo hạn gốc' với 'đúng hạn sau gia hạn'. Gia hạn không xóa mất lần trễ. Sau khi task Done thì hạn bị khóa, không sửa ngược được."

## 9. "Khi một dự án mà mình lưu trữ"

**Hiện trạng trong code**
- "Đã lưu trữ" là dự án `completed` hoặc `cancelled`, không thêm trạng thái mới.
- Danh sách dự án mặc định ẩn các dự án này (`FE/features/projects/components/ProjectList.tsx:28`). Chip "Đã lưu trữ" bật lên để xem lại (`ProjectList.tsx:194-208`).
- Backend lọc bằng tham số `archived` (`BE/application/project/service.go:33`, `ports.go:24`).
- Dự án đã đóng thì công việc bị khóa sửa. Một số thao tác khác vẫn mở và đang chờ anh quyết ở `H5`, `H6`.

**Đã làm:** commit `5611589`.

**Câu trả lời:** "Dự án hoàn thành hoặc đã hủy được coi là lưu trữ. Nó ẩn khỏi danh sách mặc định, không mất dữ liệu, xem lại bằng bộ lọc 'Đã lưu trữ', và vẫn có trong báo cáo."

## 10. "Nếu nhân sự 50 hay hơn thì làm sao cho AI biết tải công việc để phân bổ hợp lý"

**Hiện trạng trong code**
- Ứng viên là **mọi** thành viên dự án có vai trò Manager hoặc Member chưa bị khóa, xếp theo tên. Truy vấn **không có LIMIT** (`backend/db/queries/ai_usage_log.sql:11-25`).
- Mỗi ứng viên được gửi kèm tải công việc (`BE/application/ai/ports.go:65-66`):
  - `ActiveTasks`: số việc **cha** ở nhóm in_progress, ở mọi dự án.
  - `WeekMinutes`: số phút đã log tuần này.
- Prompt in mỗi ứng viên thành một dòng (`BE/infrastructure/gemini/prompt.go:58-69`) và yêu cầu chọn tối đa 3 người, "ưu tiên kỹ năng khớp, sau đó tải việc thấp" (`prompt.go:41,45`).
- Use case đưa **toàn bộ** danh sách vào prompt (`BE/application/ai/service.go:117-125,155-160`).
- Gửi mã ẩn danh (`U1`, `U2`…) thay vì tên.

**Đánh giá khi dự án có 50+ người**
- Mỗi dòng khoảng 100–200 ký tự, nên 50 người tạo ra khoảng 5–10 nghìn ký tự. Gemini vẫn nhận được, nhưng em chưa đo thời gian phản hồi so với timeout 5–29 giây.
- Danh sách càng dài thì mô hình càng dễ bỏ sót, và chi phí tăng tuyến tính.
- Không có giới hạn trên. Dự án 200 người sẽ gửi cả 200 dòng.
- Tải đang thiếu việc ở `todo` và tổng SP còn lại. Chỉ đếm số việc đang làm, nên một người giữ 1 việc 13 SP trông "rảnh" bằng người giữ 1 việc 1 SP.

**Đã làm:** chưa. Phương án ở `H-GV10`. Em đề xuất **lọc trước bằng code**:
1. Một hàm thuần trong `domain` chấm điểm, gồm điểm khớp kỹ năng với nhãn/tiêu đề trừ điểm tải.
2. Chỉ gửi **tối đa 15 người** điểm cao nhất cho Gemini.
3. Nếu Gemini lỗi thì vẫn trả danh sách đã xếp hạng làm gợi ý dự phòng.

**Cập nhật 16/12 (đợt 2): đã làm theo phương án anh chốt `H-GV10(b)`, N = 15.** Commit `502d830` (API), `e3f12eb` (giao diện).
- Hàm thuần `domain.RankCandidates` chấm điểm khớp kỹ năng trừ điểm tải, có unit test.
- Chỉ 15 người điểm cao nhất được đưa vào prompt.
- Nếu Gemini lỗi hoặc hết thời gian, API trả Top 3 theo xếp hạng, kèm lý do "Xếp hạng tự động do Trợ lý AI không phản hồi". Phần dự phòng mới kiểm bằng unit test (`AiAssistant.test.tsx`), chưa tái hiện trên app thật vì adapter giả luôn trả lời.

**Câu trả lời:** "AI không đoán tải công việc. Backend tính sẵn số việc đang làm và giờ đã log tuần này của từng người rồi đưa vào prompt. Với 50 người trở lên, em lọc trước bằng code: xếp hạng theo kỹ năng khớp và tải thấp, rồi chỉ gửi khoảng 15 người tốt nhất cho AI chọn Top 3. Như vậy prompt ngắn, nhanh và rẻ. Quyết định giao việc vẫn do Manager."

## 11. "Deploy chỉ trên nhánh main"

**Hiện trạng trước khi sửa**
- `deploy.yml` có 2 trigger:
  - `workflow_run` của CI, với `branches: [main]`.
  - `workflow_dispatch`.
- Điều kiện cũ cho chạy tay từ **bất kỳ nhánh nào**: `if: github.event_name == 'workflow_dispatch' || ...`.

**Đã sửa hôm nay** (`.github/workflows/deploy.yml:21-29`). Job Deploy chỉ chạy khi một trong hai điều kiện đúng:
- Chạy tay **và** `github.ref == 'refs/heads/main'`.
- `workflow_run` của CI **và** `head_branch == 'main'` **và** sự kiện gốc là `push` **và** `conclusion == 'success'`. Điều kiện `push` loại trường hợp PR mở từ nhánh tên `main` của fork.

**Các chỗ liên quan**
- Lệnh SSH trong workflow vẫn luôn `checkout origin/main` (`deploy.yml:44-45`).
- `ci.yml` chỉ build và kiểm tra (`push: false` ở bước Docker), không deploy. Nó chạy cho push lên main và mọi PR, nên không cần sửa.
- `docs/deploy.md` đã thêm dòng "Deploy chỉ chạy từ main".

**Câu trả lời:** "Pipeline chỉ deploy khi CI trên nhánh main chạy xanh. Chạy tay từ nhánh khác thì job bị bỏ qua, và trên server luôn checkout `origin/main`."

**Anh có thể làm thêm (không bắt buộc):** GitHub → Settings → Environments → `production` → Deployment branches → chỉ cho `main`. Đây là lớp chặn thứ hai ở phía GitHub, em không cấu hình được từ repo.

## 12. "Đẩy lên internet có domain và host"

**Đã có sẵn trong repo**
- `deploy/docker-compose.prod.yml`: Caddy → web (nginx) + api (Go) → postgres. Chỉ Caddy mở cổng 80/443.
- `deploy/Caddyfile`: **tự xin và gia hạn HTTPS** (Let's Encrypt) cho `{$DOMAIN}`, kèm HSTS, CSP, chống clickjacking.
- `deploy/setup-vps.sh`: cài Docker, bật tường lửa ufw (SSH/80/443), tạo user `deploy`, sinh deploy key và khóa cho GitHub Actions.
- `deploy/deploy.sh`: `up`, `backup`, `rollback`, `history`, `logs`, `psql`, `admin`.
- `.github/workflows/deploy.yml`: tự deploy qua SSH sau khi CI main xanh.
- `docs/deploy.md`: hướng dẫn từng bước.

**Anh phải tự chuẩn bị** (cần tài khoản hoặc tốn tiền, em không làm):
1. **VPS** Ubuntu 24.04, ≥ 2 GB RAM. Có thể dùng DigitalOcean qua GitHub Student Pack hoặc VPS trong nước.
2. **Tên miền**:
   - Có domain riêng: tạo bản ghi DNS `A` trỏ về IP VPS và chờ DNS cập nhật trước khi chạy `deploy.sh up` (Caddy cần DNS đúng mới xin được chứng chỉ).
   - Chưa có domain: dùng miễn phí `<IP-gạch>.sslip.io`, không cần DNS.
3. **HTTPS**: không cần mua chứng chỉ, Caddy tự lo. Chỉ cần cổng 80/443 mở và DNS đúng.
4. **GitHub**:
   - Deploy key (chỉ đọc).
   - 3 secret Actions: `VPS_HOST` (IP), `VPS_USER` (= `deploy`), `VPS_SSH_KEY` (khóa `actions` mà `setup-vps.sh` in ra).
5. **File `deploy/.env` trên VPS**, chép từ `deploy/env.production.example`, gồm:
   - `DOMAIN`
   - `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`
   - `JWT_SECRET` (`openssl rand -hex 32`)
   - `SMTP_*` (Gmail App Password)
   - `GEMINI_API_KEY`, `GEMINI_MODEL`, `AI_TIMEOUT`
6. **Tài khoản đầu tiên**: `./deploy/deploy.sh admin ...` cho Admin và CEO (`docs/deploy.md` Bước 3).

**Các bước còn thiếu hoặc chưa có minh chứng**
- Chưa có VPS, domain và secret, nên chưa từng deploy thật. Em không thấy minh chứng trong repo.
- `main` cần được gộp từ `release/v1` (`./scripts/fix.sh len-main`, anh tự chạy) thì Deploy tự động mới chạy đúng bản.
- Sau lần deploy thứ hai cần chạy thử rollback một lần và chụp màn hình (M37).
- Đăng ký UptimeRobot theo dõi `https://<DOMAIN>/healthz` (M38).
- (Tùy chọn) Giới hạn environment `production` chỉ cho `main` (xem mục 11).

**Câu trả lời:** "Hạ tầng triển khai đã sẵn: Docker Compose, Caddy tự cấp HTTPS, script cài VPS và pipeline tự deploy khi main xanh. Bước còn lại là thuê VPS, trỏ domain và điền secret. Em sẽ deploy và gửi link trước buổi bảo vệ."
