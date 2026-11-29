# 13 — Bảng tổng hợp lệch giữa thiết kế (TLCN tuần 10) và code (`release/v1`)

> Dùng file này khi **sửa quyển** hoặc **lên danh sách việc sửa code**. Mỗi dòng có khuyến nghị, nhưng **bạn là người quyết**. Ghi quyết định vào cột cuối.
>
> **Loại lệch:**
> 🔤 đổi tên · ✂️ rút gọn có chủ ý · 🔀 khác cách nhưng cùng mục tiêu · 🧩 Mở rộng (ngoài cam kết Lõi) · ❗ thiếu luật hoặc chức năng **trong Lõi** · ⚠️ rủi ro dữ liệu
>
> **Ưu tiên:** **P1** phải xử lý trước bảo vệ (hội đồng gần như chắc chắn bắt) · **P2** nên xử lý · **P3** chỉ cần sửa câu chữ trong quyển

## 1. Lệch về luật nghiệp vụ và công thức (quan trọng nhất)

| # | Thiết kế | Code thực tế | Loại | Khuyến nghị | Ưu tiên | File | Quyết định của tôi |
|---|---|---|---|---|---|---|---|
| L1 | 4.2.6: tuân thủ thời hạn **loại** việc không hạn khỏi mẫu số | **Giữ** trong mẫu số | ❗ | Sửa code theo quyển (1 dòng ở `finish()`, kèm test, fixture và skill) | **P1** | 09 §6.1 | |
| L2 | 4.2.6: tỷ lệ làm lại = biên bản rejected ÷ tổng biên bản | Việc từng bị từ chối ÷ việc đã nghiệm thu | 🔀 | Chọn một; sửa quyển là rẻ nhất | **P1** | 09 §6.2 | |
| L3 | R02, D18: việc cha phải có SP trước khi vào nhóm đang làm | Không chặn | ❗ | Sửa code (domain + application + FE, không đổi CSDL) | **P1** | 04 §8.1 | |
| L4 | D06, YCCN-39: CEO toàn quyền mọi vai trò | CEO = quyền Admin + xem mọi dự án + Dashboard; không tạo dự án, giao việc, nghiệm thu | 🔀 | Chọn một. Code đang theo "CEO chỉ xem" của `CLAUDE.md`. Sửa D06, YCCN-39, Hình 3.1 **hoặc** mở quyền trong `authz` | **P1** | 01 §7 | |
| L5 | R05, Bảng 4.2, 4.22: cột `actual_hours` cộng dồn trong giao dịch | Không có cột; tính khi đọc trong `task_view` | 🔀 | Sửa quyển, giải thích ưu điểm | **P1** (câu hỏi rất hay gặp) | 07 §7 | |
| L6 | Bảng 4.27: `time_log.task_id` ON DELETE **RESTRICT** | **CASCADE**: xóa việc con là mất giờ | ⚠️ | Sửa code + migration (công thức 5), hoặc ghi hạn chế | **P1** | 06 §7, 12 §4 | |
| L7 | R15: chống ghi đè khi sửa | Kéo thả và nghiệm thu có; **form Sửa công việc không** | ❗ | Sửa code (không đổi CSDL) | P2 | 04 §8.2 | |
| L8 | R03: không vượt 24 giờ **một ngày** | Chỉ chặn ≤ 24 giờ **mỗi lần ghi** | ❗ | Sửa code (công thức 9) hoặc sửa câu R03 | P2 | 07 §7 | |
| L9 | R10: nhận việc bằng `UPDATE … WHERE assignee_id IS NULL` | `SELECT … FOR UPDATE` rồi kiểm | 🔀 | Sửa đoạn mã minh họa trong 4.1.5 | P3 | 00 §5, 04 §9 | |
| L10 | R12: cột `completed_at`, ghi khi vào done, xóa khi kéo ngược | Suy ra từ `task_move_history` (lần vào done gần nhất) | 🔀 | Sửa quyển | P2 | 08 §6 | |
| L11 | D05, 4.2.6: mọi chỉ số theo **chu kỳ (sprint)** | Không có sprint; tính trên toàn dự án | 🧩 | Sửa 4.2.6 (bỏ `completed_sprint_id`), ghi chu kỳ là hướng phát triển | **P1** (SQL trong quyển không chạy được với schema thật) | 09 §6.3 | |
| L12 | D11: WIP đặt theo từng **thành viên** | WIP đặt theo **dự án**, đếm từng người trong dự án | 🔀 | Sửa D11, Bảng 4.6 | P2 | 05 §6 | |
| L13 | D07, UC02: Quản lý dự án gán kỹ năng | Chỉ Admin/CEO | 🔀 | Sửa UC02 (tác nhân) hoặc mở quyền | P2 | 02 §6 | |
| L14 | UC07 4a: từ chối → về "cột liền trước" | Về cột in_progress **đầu tiên** | 🔀 | Sửa câu chữ UC07 | P3 | 08 §6 | |
| L15 | Cột chờ nghiệm thu (UC07) | Suy theo vị trí, không có cờ | 🔀 | Giữ và ghi rõ, hoặc công thức 2 | P2 | 08 §6, 12 §4 | |
| L16 | UC05 6c: cảnh báo **trước**, chuyển nếu xác nhận | Chuyển ngay, toast cảnh báo sau (có Hoàn tác) | 🔀 | Sửa UC05 6c hoặc thêm hộp xác nhận ở FE | P3 | 08 §6 | |
| L17 | UC09 2a: timeout 10 giây | Mặc định 15 giây (`AI_TIMEOUT`) | 🔀 | Đặt `AI_TIMEOUT=10s` khi triển khai, hoặc sửa UC09 | P3 | 10 §6 | |
| L18 | YCPCN-08: loại nội dung chèn câu lệnh ở đầu vào | Bọc vùng + schema JSON + kiểm đầu ra; không lọc đầu vào | 🔀 | Giải thích phòng thủ nhiều lớp; vá `>>>` | P2 | 10 §6 | |
| L19 | Manager kéo thẳng vào Done không qua Duyệt | Được phép, không có biên bản | 🔀 | Chấp nhận và giải thích, hoặc bỏ luật Manager `* → done` | P3 | 08 §6 | |
| L20 | SP theo Fibonacci chặn ở CSDL (Bảng 4.22) | CSDL CHECK 1–100; Fibonacci ở domain | 🔀 | Công thức 4 hoặc sửa Bảng 4.22 | P3 | 04 §6 | |

## 2. Chức năng trong thiết kế nhưng chưa có trong code

| # | Chức năng (YCCN / UC) | Thuộc Lõi (CF) hay Mở rộng? | Khuyến nghị | Ưu tiên |
|---|---|---|---|---|
| C1 | YCCN-09 vô hiệu hóa tài khoản (nghỉ việc) | Nên coi là **Lõi** (UC01 ↔ CF-01/CF-02: cấp và quản lý tài khoản nhân sự) | Bổ sung (file 02 §8, không đổi CSDL) | **P1** |
| C2 | YCCN-04 đổi mật khẩu; YCCN-05 sửa thông tin cá nhân | Không có trong CF-01 | Ghi "chưa cài đặt" hoặc bổ sung nhỏ | P2 |
| C3 | YCCN-37 sửa bản ghi giờ (UC06 3a) | Không có trong CF-08 | Ghi "chưa cài đặt"; hiện xóa rồi ghi lại | P2 |
| C4 | YCCN-47 nhắc tên (@mention) | CF-07 chỉ ghi "bình luận" | Ghi "chưa cài đặt" hoặc bổ sung (công thức 3) | P3 |
| C5 | YCCN-34 Member chấp nhận/từ chối phân công (`task_assignment`) | Không có trong CF-06 | Ghi "chưa cài đặt" | P3 |
| C6 | YCCN-41 lọc báo cáo theo khoảng thời gian, phòng ban | CF-10 không ghi bộ lọc | Ghi hạn chế hoặc thêm lọc khoảng ngày | P2 |
| C7 | UC14: gửi email sự kiện quan trọng | CF-07 chỉ ghi "trong hệ thống" | Sửa UC14 | P3 |
| C8 | YCPCN-15, Bảng 4.35 `activity_log` (nhật ký mọi thay đổi) | Phi chức năng | Ghi rõ phạm vi đã có: lịch sử chuyển cột, biên bản nghiệm thu, log giờ, log AI. Phần còn lại là hạn chế | P2 |
| C9 | Bảng 4.5 xóa mềm `is_deleted`, `created_by`/`updated_by` ở mọi bảng | Phi chức năng | Sửa Bảng 4.5 cho đúng thực tế: không có endpoint xóa người dùng, dự án, việc cha; danh mục (phòng ban, chức danh, kỹ năng, nhãn, cột) chỉ xóa được khi không còn tham chiếu (FK RESTRICT); việc con và log giờ thì xóa vật lý (xem L6) | P2 |
| C10 | UC03, YCCN-12 mẫu dự án; R13, `project_label` | **Mở rộng** ("dự án từ mẫu và nhãn dùng chung") | Đánh dấu Mở rộng | P3 |
| C11 | UC13, YCCN-21 chu kỳ (sprint), R07, R08 | **Mở rộng** ("Scrumban") | Đánh dấu Mở rộng; sửa L11 | P3 |
| C12 | UC10 cảnh báo trễ hạn bằng AI hằng đêm | **Mở rộng** | Đánh dấu Mở rộng | P3 |
| C13 | UC15 nhập/xuất Excel | **Mở rộng** | Đánh dấu Mở rộng | P3 |
| C14 | UC16, `ai_configuration` | Mở rộng; hiện dùng biến môi trường | Đánh dấu Mở rộng, nêu ưu điểm bảo mật của biến môi trường | P3 |
| C15 | UC09 lưu vết đề xuất AI (`ai_suggestion*`) | Hậu điều kiện UC09 | Ghi "chưa cài đặt" hoặc bổ sung bảng | P2 |
| C16 | Bàn giao dự án sang Manager khác | Không có trong thiết kế lẫn code | Nêu là hạn chế | P3 |
| C17 | WebSocket đóng khi token hết hạn hoặc bị gỡ khỏi dự án (issue #9) | YCPCN-05 | Sửa nếu còn thời gian | P2 |

## 3. Đối chiếu danh sách bảng: 30 bảng thiết kế ↔ 21 bảng thật

| Bảng thiết kế (Mục 4.2.4) | Bảng thật | Ghi chú |
|---|---|---|
| `app_user` | `app_user` (+ bảng `role`) | ✂️ Hồ sơ rút gọn; vai trò tách bảng `role` |
| `department` | `department` | 🔤 `parent_department_id` → `parent_id`; ✂️ bỏ `code`, `head_user_id` |
| `position` | **`job_title`** | 🔤 tránh trùng với cột `position` |
| `skill`, `user_skill` | `skill`, `user_skill` | ✂️ bỏ `category`, `is_active`, `assigned_by_id` |
| `refresh_token` | `refresh_token` | 🔀 `family_id` thay `replaced_by_token_id`; ✂️ bỏ `ip_address`, `user_agent` |
| `project` | `project` (+ `wip_limit`) | 🔤 `planned_end_date` → `end_date`, `owner_manager_id` → `manager_id`; ✂️ bỏ `template_id`, `story_point_to_hour_rate`, `allow_unassigned_task` |
| `project_member` | `project_member` | ✂️ bỏ `role_in_project` |
| `board_column` | `board_column` | 🔤 `display_order` → `position`, `category` → `status_group`; ✂️ bỏ `wip_limit` |
| `workflow_transition` | `workflow_transition` | 🔤 `allowed_role` → `role`; ✂️ bỏ `requires_comment` |
| `label` | `label` | ✂️ bỏ `color_hex`, `is_active` |
| `task` | `task` | 🔤 `board_column_id` → `column_id`, `deadline` → `due_date`, `estimated_hours` → `estimated_minutes`, `reporter_id` → `created_by`; ✂️ bỏ `actual_hours`, `assignment_status`, `completed_at`, `completed_sprint_id`, `sprint_id`, `is_at_risk` |
| `task_label` | `task_label` | ✅ |
| `task_review` | `task_review` | 🔤 `comment` → `reason`, `reviewed_at` → `created_at`; thêm `from_column_id`, `to_column_id`, `project_id` |
| `task_comment` | `task_comment` | 🔤 `content` → `body`, `posted_at` → `created_at`; ✂️ bỏ `edited_at` |
| `time_log` | `time_log` | 🔤 `hours` → `minutes`, `description` → `note`, `logged_at` → `created_at`; ✂️ bỏ `version`; ⚠️ FK CASCADE |
| `notification` | `notification` | 🔤 `recipient_id` → `user_id`, `is_read` → `read_at` |
| `ai_usage_log` | `ai_usage_log` | 🔤 `latency_ms` → `duration_ms`, `is_success` → `success` |
| — | **`system_setting`** | Mới: hệ số SP → giờ (B1) |
| — | **`task_move_history`** | Mới: lịch sử chuyển cột (nguồn của mốc Done) |
| — | **`role`** | Mới |
| — | View **`task_view`** | Mới: giờ thực tế, số việc con |
| `project_template`, `project_template_column`, `project_template_label` | — | 🧩 Mở rộng |
| `project_label` | — | 🧩 |
| `sprint` | — | 🧩 |
| `task_assignment` | — | ❗ / 🧩 (C5) |
| `ai_configuration` | — | 🧩 (C14) |
| `ai_suggestion`, `ai_suggestion_item` | — | C15 |
| `delay_risk_alert`, `risk_scan_job_run` | — | 🧩 (UC10) |
| `activity_log` | — | C8 |

👉 Gợi ý cho quyển: giữ nguyên **thiết kế đầy đủ** ở Chương 4 (thể hiện tầm nhìn, đúng như bản cam kết mục 3.2 cho phép). Thêm một mục mới, ví dụ **"4.4 Khác biệt giữa thiết kế và bản cài đặt"**, chép bảng mục 1–3 ở trên (rút gọn). Hội đồng đánh giá cao việc **tự chỉ ra** khác biệt hơn là để họ tự phát hiện.

### Mẫu đoạn văn cho mục "Khác biệt giữa thiết kế và bản cài đặt"

> *Bản cài đặt tại thời điểm bảo vệ hiện thực đầy đủ mười hai chức năng Lõi (CF-01 đến CF-12) trên 21 bảng dữ liệu, so với 30 bảng của thiết kế đầy đủ. Các bảng chưa cài đặt phục vụ chức năng Mở rộng (mẫu dự án, chu kỳ làm việc, cảnh báo trễ hạn, cấu hình AI) theo mục 3.2 của bản cam kết. Một số khác biệt có chủ ý, gồm: (1) giờ thực tế được tính khi đọc qua view thay vì lưu cột cộng dồn, nhằm loại bỏ khả năng tổng và chi tiết lệch nhau; (2) thời gian lưu bằng phút nguyên thay vì giờ thập phân để tránh sai số cộng dồn; (3) mốc hoàn thành được suy ra từ lịch sử chuyển cột thay vì cột riêng. Bảng 4.xx liệt kê đầy đủ các khác biệt và lý do.*

(Đây là gợi ý cấu trúc. Bạn viết lại bằng giọng văn của mình, và chỉ giữ những ý đúng với quyết định cuối cùng.)

## 4. Gợi ý ghi vào AI Usage Log (metric M16: lỗi/ảo giác của AI đã phát hiện và sửa)

Các lệch dưới đây **do AI gây ra** và được phát hiện qua bước đối chiếu này. Chúng là ứng viên tốt cho M16, mỗi mục cần nêu nguyên nhân:

| Lỗi | Nguyên nhân gốc | Cách phát hiện |
|---|---|---|
| Công thức tuân thủ trái quyển (L1) | File skill `worktrack-domain` (AI soạn lúc dựng bộ cấu hình) viết công thức không đối chiếu với mục 4.2.6; Agent sau đó còn "sửa lại cho đúng skill" | Đối chiếu quyển ↔ code (file 09) |
| Thiếu R02 (L3) | `CLAUDE.md` §5 (quy tắc cứng mà Agent đọc) không liệt kê R02, chỉ có trong quyển | Đối chiếu Bảng 4.3 ↔ code |
| `time_log` CASCADE trái Bảng 4.27 (L6) | Agent chọn CASCADE theo mẫu các bảng con khác, không đọc ghi chú "không bao giờ mất dữ liệu bảng công" | Đối chiếu Bảng 4.27 ↔ migration |
| Form sửa không kiểm version (L7) | Agent thêm `version` ở nhánh Kanban, không quay lại áp cho `Update` của nhánh tasks trước đó | Thí nghiệm hai tab (file 04 §7) |
| Không có endpoint vô hiệu hóa tài khoản (C1) | Cột `status` có giá trị `disabled` nên dễ tưởng là đã có chức năng | Đọc router + service (file 02) |

> Nhận xét chung cho phần "Phần tôi đã sửa" của AI Usage Log: Agent làm theo **`CLAUDE.md` + skill**, không đọc quyển TLCN. Luật nào có trong quyển mà không có trong `CLAUDE.md` thì dễ bị bỏ sót. Bài học quy trình: đưa Bảng 4.3 (R01–R20) và mục 4.2.6 vào `docs/requirements/` và vào skill `worktrack-domain`.

## 5. Theo dõi tiến độ xử lý

| Ưu tiên | Tổng | Đã quyết | Đã làm |
|---|---|---|---|
| P1 | L1, L2, L3, L4, L5, L6, L11, C1 = 8 | | |
| P2 | L7, L8, L10, L12, L13, L15, L18, C2, C3, C6, C8, C9, C15, C17 = 14 | | |
| P3 | Còn lại | | |
