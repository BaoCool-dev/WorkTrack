---
title: Validation thao tác cho Manager, Member, CEO
date: 2026-12-16
tool: Claude Code
model: claude-opus-5-5
surface: terminal (tự chạy role-run.sh)
type: code
scope: CF-03..CF-12
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
<!-- 1–2 câu: định làm gì, gắn mã yêu cầu nào -->
Vòng R0 (chỉ rà, chưa sửa code): rà validation và hộp xác nhận của Manager, Member, CEO theo các nguyên tắc V1–V5 chốt ngày 16/12. Kết quả là bảng việc cho các vòng r1–r4 (CF-03..CF-12).

## Prompt đã dùng
<!-- Dán NGUYÊN VĂN prompt chính (lấy từ: python3 scripts/ai-log/ai_log.py prompts --since-last-ai-commit).
     Mỗi prompt một dòng bắt đầu bằng ">". Dài quá thì rút gọn và ghi [rút gọn]. Không dán secret. -->
> Vòng R0, chế độ tự chạy: chỉ RÀ, không sửa code sản phẩm. Phần A: liệt kê mọi thao tác CRUD của Manager/Member/CEO. Phần B: rà các trường (chữ, số, ngày giờ, bấm hai lần, dữ liệu cũ, dự án đã đóng, việc đã Done, việc của người khác) và xếp AUTO/HOI. Phần C: kiểm lại 7 mục giảng viên yêu cầu. Ghi kết quả vào docs/review/kiem-tra/audit-validation-role-khac.md theo bảng 9 cột, chia vòng r1–r4, tối đa 20 AUTO mỗi vòng, kèm mục "Cần anh quyết" và "Kiểm tra tay tối nay". Mỗi dòng có file:dòng làm chứng cứ, không bịa. [rút gọn]
> Vòng R1 — Manager — BACKEND, chế độ tự chạy: làm tất cả mục AUTO vòng r1 còn trống trong audit (NFC tên dự án/cột/tiêu đề việc, API thành viên trả số việc, câu lỗi 12 mã nói "vì sao + làm gì tiếp"). Mỗi chặn mới có test service + API (+ tích hợp nếu là ràng buộc CSDL). Không commit/push/đổi nhánh, không sửa sqlcgen tay, không làm yếu test; ghi Trạng thái ✅/❌ vào audit, việc nghiệp vụ chưa chốt ghi "Cần anh quyết". [rút gọn]
> Vòng R2 — Manager — FRONTEND, chế độ tự chạy: làm tất cả mục AUTO vòng r2 còn trống trong audit (không làm HOI). Dùng lại cách của Admin; component ở features/admin chuyển lên src/shared/ui. Mỗi hành vi FE mới có test Vitest/RTL; chữ mới đặt trong messages.ts. Không commit/push/đổi nhánh, không làm yếu test; ghi Trạng thái ✅/❌ vào audit, việc nghiệp vụ chưa chốt ghi "Cần anh quyết". [rút gọn]
> Vòng R3 — Member — backend và frontend, chế độ tự chạy: làm tất cả mục AUTO vòng r3 còn trống trong audit (min ngày log giờ, báo trước khi log đã khóa sau 24 giờ, V5 cho hộp log giờ và hộp lý do mở lại, câu lỗi 5 mã). Chặn mới ở BE có test service + API; hành vi FE mới có test Vitest/RTL; chữ mới trong messages.ts. Không commit/push/đổi nhánh, không làm yếu test; ghi Trạng thái ✅/❌ vào audit, việc nghiệp vụ chưa chốt ghi "Cần anh quyết". [rút gọn]
> Vòng GV, chế độ tự chạy: 12 nhận xét của giảng viên. A. Viết docs/review/kiem-tra/tra-loi-nhan-xet-gv.md, mỗi mục gồm hiện trạng file:dòng, commit, câu trả lời ngắn. B. Mục 5, 7 (SP qua 2 sprint, đổi người và tính SP cho lương): không code, đưa 2–3 phương án, ghi H-GV5, H-GV7. C. Mục 8: đối chiếu gia hạn với báo cáo tuân thủ (HOI). D. Mục 10: giới hạn ứng viên AI khi 50+ người (HOI). E. Mục 11: deploy.yml chỉ chạy từ main (AUTO), thêm dòng vào docs/deploy.md. F. Mục 12: liệt kê việc anh phải tự chuẩn bị để deploy. [rút gọn]

## Nội dung AI tạo ra
<!-- Liệt kê theo file/phần: AI viết gì. Có thể kèm git diff --stat của commit AI. -->
Vòng R0 — `docs/review/kiem-tra/audit-validation-role-khac.md` (viết lại, giữ hai dòng Admin cũ trong "Cần anh quyết"):
- Manager:
  - r1, 15 mục AUTO:
    - thêm NFC cho tên dự án, cột, công việc;
    - API thành viên trả số việc;
    - bổ sung câu lỗi V3 cho 12 mã.
  - r2, 12 mục AUTO:
    - sửa câu `removeHint` đang nói ngược backend, và khóa nút gỡ thành viên;
    - khóa thao tác khi dự án đã đóng;
    - chuẩn hóa tên ở form;
    - thêm useDiscardGuard cho 6 hộp thoại, chuyển hook lên shared;
    - hiện "Quá hạn N ngày" ở TaskTable.
- Member, r3, 9 mục AUTO:
  - thêm `min` ngày ở LogTimeDialog;
  - báo trước khi log đã khóa sau 24 giờ;
  - V5 cho hai hộp thoại;
  - câu lỗi cho 5 mã.
- CEO, r4: chỉ có các dòng đạt.
- "Cần anh quyết" có thêm H1–H8:
  - tổng log/ngày;
  - hạn đã qua;
  - hạn con/cha/dự án;
  - luật trạng thái dự án;
  - sửa cấu hình khi dự án đã đóng;
  - log, nghiệm thu khi dự án đã đóng;
  - hỏi lại khi hoàn thành/hủy;
  - sửa bình luận/log.
- Phần C: kết luận 7 mục; mục 5 mới đạt một phần.
- Mục "Kiểm tra tay": sidebar của 3 vai trò, và Kanban/chi tiết dự án ở 1024px.

**Vòng R1 — Manager — backend (audit dòng 24–38, tất cả ✅):**
- NFC: `collapse()` trong `domain/project.go` đưa chuỗi về NFC trước khi gộp khoảng trắng, nên tên dự án, tên cột và tiêu đề việc gõ kiểu tổ hợp (macOS, một số bộ gõ) và kiểu dựng sẵn bị coi là trùng. Test domain + tích hợp `TestProjectRepo_NameNFCDuplicate_CF03`.
- API `GET /projects/{id}/members` trả thêm `assignedTaskCount` (mọi việc đang giao kể cả đã xong, đúng tập FK `fk_task_assignee_member` chặn gỡ) và `openTaskCount` (chưa xong). Sửa `db/queries/project.sql` rồi `make sqlc`; trường không xuất hiện ở `/member-candidates`. Test API + tích hợp (đếm đổi khi việc sang cột Hoàn thành).
- Câu lỗi 12 mã trong `transport/httpapi/errors.go` thêm phần làm gì tiếp (mã lỗi, HTTP status giữ nguyên). Test mới `errors_guidance_test.go` kiểm mỗi mã có cụm hướng dẫn.
- Đối chiếu trước khi viết câu: Manager đổi được trạng thái dự án về đang chạy (câu "mở lại dự án" đúng); COLUMN_HAS_REVIEWS do *lịch sử* nghiệm thu nên hướng dẫn là đổi tên cột, không phải "nghiệm thu trước" như audit đề xuất; xóa log giờ chỉ người đã log làm được nên câu TASK_HAS_TIME_LOGS nói đúng điều đó.
- Phần FE (kiểu TS cho số việc, khóa nút Gỡ, câu `messages.ts`) để vòng r2.

**Vòng R2 — Manager — frontend (audit dòng 40–51: 11 ✅, 1 ❌):**
- Dùng chung: `shared/lib/normalizeName.ts` (NFC + cắt + gộp khoảng trắng), `shared/ui/useDiscardGuard.ts`, `shared/ui/DiscardButtons.tsx`. Admin chuyển sang import từ `@/shared/ui`.
- Gỡ thành viên: `MembersPanel.tsx` khóa nút Bỏ khi người đó còn việc được giao và nêu số việc. Sửa `removeHint` cho đúng backend.
- Dự án đã đóng: `isProjectClosed` (`projects/model/status.ts`) và `ProjectClosedNote`. Kanban ẩn "+", không cho kéo. Danh sách việc ẩn Tạo việc và Phân rã AI. Chi tiết việc ẩn Sửa, Nhận việc, Nghiệm thu, gợi ý AI. Việc con ẩn thêm mới. Chỉ khóa những gì backend `EnsureOpen` chặn.
- Chuẩn hóa tên: schema dự án, cột, việc, nhãn và tiêu đề việc con dùng `normalizeName`. Câu trùng tên cột đổi cho khớp backend.
- Hỏi "Bỏ thay đổi chưa lưu?" ở form dự án, form cột, form việc, hộp tên nhãn và hộp từ chối nghiệm thu. AddMemberDialog không làm: mỗi lần chọn là lưu ngay.
- `TaskTable.tsx`: hiện "Quá hạn N ngày" (dùng cùng `overdueDays` với thẻ Kanban, bỏ qua việc đã xong).
- Test mới/sửa: `ProjectTasksPanel.test.tsx`, `KanbanBoard.test.tsx`, `ProjectList.test.tsx`, `ProjectDetail.test.tsx`, `Review.test.tsx`, `ProjectLabelsPanel.test.tsx`, `TaskCollab.test.tsx`.
- "Cần anh quyết" thêm 2 dòng: xóa hai file cũ trong `features/admin`; thêm trạng thái dự án vào DTO việc để màn "Công việc của tôi" cũng báo trước.

**Vòng R3 — Member — backend + frontend (audit dòng 64–72, tất cả ✅):**
- Backend: `GET /api/v1/tasks/{taskID}/time-log-window` trả `{closed}`. `timelog.Service.WindowClosed` dùng cùng `rootOf` + `checkWindows` với lúc ghi/xóa, nên FE và BE có cùng một câu trả lời. Người ngoài dự án nhận 404 như các route giờ khác. Test service (`TestWindowClosed_CF08`, `…OutsiderNotFound…`) và API (`TestTimeLogAPI_Window_CF08`, `…WindowErrors…` cho 401/400/404).
- Câu lỗi 5 mã (`TASK_ALREADY_ASSIGNED`, `TASK_NOT_CLAIMABLE`, `TASK_WIP_LIMIT`, `TIME_LOG_DATE_INVALID`, `TIME_LOG_CLOSED`) thêm phần làm gì tiếp. Test `TestMemberErrorMessages_IncludeNextStep_CF04_CF06_CF08`.
- Frontend `TimeLogSection.tsx`: khi cửa sổ đã đóng thì khóa nút Log giờ và nút Xóa, hiện lý do ngay dưới (`aria-describedby`). Chỉ hỏi server khi người xem được log giờ.
- `LogTimeDialog.tsx`: ô ngày có `min` theo ngày tạo của việc đang chọn (cha hoặc con), tính theo giờ Việt Nam (`createdDayValue`), kèm gợi ý khoảng ngày. Validate chặn ngày trước ngày tạo, câu lỗi nêu ngày. Hộp này và `ReopenReasonDialog.tsx` hỏi "Bỏ thay đổi chưa lưu?" khi đã nhập.
- Lựa chọn kỹ thuật: thêm endpoint riêng thay vì thêm trường vào DTO chi tiết việc, để không đụng truy vấn sqlc của task. Không có câu hỏi nghiệp vụ mới.
- Test mới: `timeLogForm.test.ts` (ngày tối thiểu, `createdDayValue`), `TimeLog.test.tsx` (khóa nút + lý do, ngày trước ngày tạo không gửi, hỏi bỏ thay đổi), `ReopenReasonDialog.test.tsx`.

**Vòng R4 — CEO — backend + frontend (audit dòng 84–88):**
- Prompt: chế độ tự chạy, làm mọi mục AUTO của vòng r4 còn trống Trạng thái.
- Kết quả rà: cả 5 dòng r4 (khóa tài khoản, gán vai trò CEO, tự đổi vai trò, CEO ghi giờ, câu lỗi 403) đều là "Đạt", Loại "—". **Không có mục AUTO**, nên không sửa code.
- Đã kiểm lại từng tham chiếu file:dòng bằng Grep/Read (vẫn đúng sau r1–r3) và ghi vào cột Trạng thái. Không có câu hỏi nghiệp vụ mới.

**Vòng GV — 12 nhận xét giảng viên (16/12):**
- `docs/review/kiem-tra/tra-loi-nhan-xet-gv.md` (mới): bảng tóm tắt 12 mục. Mỗi mục có hiện trạng (file:dòng đã Grep/Read), commit 13/12 (1→`3c4104c`, 2→`f04cc4f`, 3→`d8bae64`, 4→`d7dfd60`, 6→`2f7fac9`, 8→`e8a6c67`, 9→`5611589`) và câu trả lời ngắn cho giảng viên.
- Mục 11 (AUTO): điều kiện `if:` của job Deploy trong `.github/workflows/deploy.yml` giờ chỉ chạy khi:
  - chạy tay với `github.ref == 'refs/heads/main'`;
  - hoặc `workflow_run` có `head_branch == 'main'`, `event == 'push'`, `conclusion == 'success'`.
  `ci.yml` không deploy (Docker `push: false`) nên giữ nguyên. `docs/deploy.md` Bước 4 thêm dòng "Deploy chỉ chạy từ main".
- Audit, mục "Cần anh quyết": thêm H-GV5, H-GV7, H-GV8 và H-GV10, mỗi dòng có phương án và thay đổi CSDL/API/giao diện tương ứng.
  - H-GV5: không có khái niệm sprint.
  - H-GV7: SP và giờ thực tế tính cho người nhận hiện tại. Việc đã Done vẫn đổi được người nhận.
  - H-GV8: báo cáo tuân thủ so với hạn sau gia hạn, nên mất dấu trễ. Việc đã Done vẫn gia hạn được.
  - H-GV10: ứng viên AI không có LIMIT, toàn bộ đưa vào prompt.
- Không sửa code sản phẩm. Mục 5, 7, 8, 10 chờ anh chốt. Mục 12 cần VPS, domain và secret, anh phải tự chuẩn bị.

**Vòng UI — test giao diện thật bằng Playwright MCP (16/12):**
- Prompt: chế độ tự chạy, thử Admin (C1/C2), các mục ✅ của Manager/Member/CEO, sidebar, màn 1024px và Phần B; chụp ảnh từng bước; ghi `ket-qua-test-giao-dien-2026-12-16.md`; không sửa code sản phẩm.
- Kết quả: **không chạy được**. Phiên không có công cụ `mcp__playwright__*`, và `curl` tới app bị chặn quyền. Đã ghi file kết quả với kết luận CHƯA CHẠY, bảng kịch bản soạn sẵn và việc anh cần làm (bật Playwright MCP cho script). Không tạo dữ liệu AUTO-, không có ảnh.

**Vòng UI lần 2 — chạy thật bằng MCP `pwui` (16/12, ảnh ở `.ai-log/role-run/20261216-2320/ui`):**
- Prompt: như vòng UI trên, lần này có công cụ trình duyệt. Thử Admin, các mục ✅ của Manager/Member/CEO, sidebar từng vai trò, Kanban và chi tiết dự án ở 1024px, Phần B (bấm đúp, toàn khoảng trắng, số âm, ngày ngược). Không sửa code sản phẩm. Dữ liệu thử đặt tên AUTO-. Không đụng 4 tài khoản mẫu.
- Việc đã làm:
  - Admin tạo AUTO-Manager Một và AUTO-Member Một, kích hoạt qua Mailpit. AUTO-Manager tạo dự án AUTO-DA1 để thử toàn bộ luồng Manager → Member → nghiệm thu → đóng dự án. CEO thử quyền kế thừa Admin. manager@ mẫu chỉ dùng để xem sidebar và màn 1024px.
  - Viết lại `ket-qua-test-giao-dien-2026-12-16.md`: 75 dòng, 70 ĐẠT, 3 LỖI, 2 dòng chưa có nguyên tắc.
    - LỖI 1: tab Thành viên không cập nhật sau khi giao việc (`tasks/api/queries.ts` `afterTaskWrite`).
    - LỖI 2: xóa cột Hoàn thành duy nhất không khóa trước (`ColumnsPanel.tsx` `removeHint`).
    - LỖI 3: thanh công cụ Kanban ở 1024px cắt chồng avatar, chip nhãn xuống dòng.
  - Audit "Cần anh quyết": thêm bằng chứng UI vào H2, H7; thêm H9 (WIP dùng bong bóng trình duyệt, ô WIP vẫn hiện khi dự án đóng).
  - Dọn dữ liệu: xóa kỹ năng, phòng ban, nhãn AUTO; chuyển AUTO-DA1 sang "Đã hủy" (app không có xóa dự án); CEO khóa hai người AUTO.

**Vòng R5 — tổng kết (16/12), không sửa code sản phẩm:**
- Prompt: thêm dòng "đã áp cho Manager, Member, CEO" vào `nguyen-tac-giao-dien.md`; thêm dòng chưa tick vào `ban-giao-tien-do.md`; viết `bao-cao-tu-chay-2026-12-16.md` (hai nhánh và thứ tự chốt, git log, kết quả từng vòng, test giao diện, 7 mục và 12 nhận xét giảng viên, "Cần anh quyết", bước kiểm tay cho từng vai trò kể cả Admin C1/C2).
- Việc đã làm: đủ ba việc trên. Số liệu báo cáo đếm từ bảng audit: 35 ✅, 1 ❌, 4 HOI. Test giao diện: 70 ĐẠT, 3 LỖI, 2 dòng chưa có nguyên tắc. 3 LỖI chưa sửa. Báo cáo không chép mật khẩu, chỉ trỏ tới `seed.txt`.

## Phần tôi đã sửa / hoàn thiện
(Claude soạn theo trao đổi trong luồng ngày 17/12/2026; anh đọc lại và sửa nếu cần trước khi chốt.)
- Vì đi vắng, yêu cầu chạy tự động (scripts/role-run.sh) để áp nguyên tắc Admin cho Manager, Member, CEO; đặt ràng buộc lỗi rõ ràng thì tự sửa, quyết định nghiệp vụ mới thì ghi vào "Cần anh quyết".
- Bổ sung yêu cầu rà validation từng trường trong thao tác hằng ngày, và chép nguyên văn 12 nhận xét của giảng viên để đối chiếu.
- Tự khởi động script, theo dõi log, sửa lệnh khi lần đầu bị hook từ chối commit.
- Đọc kết quả test giao diện (70 ĐẠT, 3 LỖI) và danh sách H1–H8, các mục GV.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| R0: grep đường dẫn `application/user` và `shared/ui/AppShell`, hai đường dẫn này không tồn tại | Đoán cấu trúc thư mục thay vì tra trước | Grep không trả kết quả | Tra lại bằng Glob. Đường dẫn đúng là `application/account` và `app/layout/menu.ts` |
| R0: lệnh Bash ghép `cd … && ls` bị chặn quyền | Phiên tự chạy chỉ cho lệnh đơn | Hệ thống từ chối | Chuyển sang Glob/Grep/Read |
| R1: chèn test NFC vào `TestProjectRepo_ServiceFlow_CF03` làm hỏng assertion danh sách dự án của CEO (thêm một dự án) | Không đọc hết phần sau của test trước khi chèn | Test tích hợp đỏ | Tách thành hàm riêng `TestProjectRepo_NameNFCDuplicate_CF03` với người dùng riêng |
| R1: audit đề xuất câu COLUMN_HAS_REVIEWS "nghiệm thu hoặc chuyển việc trước" — sai với hành vi thật | Đề xuất R0 dựa trên tên mã lỗi, chưa đọc FK `fk_task_review_*` | Đọc `project_repo.go:320` và `review_integration_test.go:74` | Câu mới: giữ cột và đổi tên thay vì xóa; ghi rõ trong Trạng thái audit |
| R1: `cd … && git status` bị chặn | Lệnh ghép đổi thư mục | Hệ thống từ chối | Dùng `make -C <repo> sqlc` |
| R2: test "hỏi bỏ thay đổi" ở danh sách việc tìm thấy hai nút "Tạo công việc" | Danh sách rỗng có thêm nút ở trạng thái rỗng | Test đỏ | Cho danh sách sẵn một việc |
| R2: ESLint báo `no-unnecessary-condition` ở `TaskDetailDialog.tsx` (`closed && projectStatus`) | TS đã thu hẹp kiểu qua biến `closed` | `eslint` đỏ | Bỏ vế thừa |
| R2: lệnh `rm` hai file cũ trong `features/admin` bị chặn | Phiên tự chạy không cho xóa | Hệ thống từ chối | Để lại, ghi "Cần anh quyết" |
| R3: đặt tên biến cục bộ `window` cho kết quả `useTimeLogWindow`, che biến toàn cục `window` của trình duyệt | Đặt tên theo tên endpoint, không để ý trùng | Tự rà lại khi viết | Đổi thành `logWindow` |
| R3: lệnh Bash ghép bằng `;` bị chặn quyền | Phiên tự chạy chỉ cho lệnh đơn | Hệ thống từ chối | Tách từng lệnh, dùng Grep/Read |
| GV: lần đầu ghi số dòng `deploy.yml:43-44` cho lệnh `checkout origin/main`, nhưng sau khi thêm điều kiện `if:` nhiều dòng thì số dòng đã dịch | Lấy số dòng từ bản trước khi sửa | Grep lại `origin/main` | Đổi thành `deploy.yml:44-45` |
| GV: chạy python/ruby để parse YAML bị chặn quyền | Phiên tự chạy không cho chạy trình thông dịch | Hệ thống từ chối | Đọc lại đoạn YAML bằng Read để kiểm thụt lề. Chưa kiểm bằng actionlint |
| UI: thử tên nhãn dài bằng chuỗi 51 ký tự vì đoán giới hạn là 50, nên vô tình tạo thật một nhãn dự án | Đoán giới hạn thay vì grep hằng số trước | App lưu thành công, không báo lỗi | Grep ra `LABEL_NAME_MAX = 100` (`features/tasks/model/types.ts:10`), thử lại với 101 ký tự, xóa nhãn tạo nhầm |
| UI: click thẻ Kanban của dự án đã đóng bị Playwright từ chối vì `aria-disabled="true"`, suýt ghi thành lỗi "không mở được chi tiết" | Tin vào trạng thái a11y mà không thử chuột thật | Dùng `force: true` thì mở được | Ghi thành ghi chú a11y, không phải LỖI |
| R5: bản nháp báo cáo ghi audit R0 có "48 dòng" và trích nguyên văn câu lỗi theo cột Đề xuất của audit (WIP, cột Done) thay vì câu thật trong code | Ước lượng số dòng; lấy câu đề xuất làm câu thật | Tự đếm lại dòng bảng audit; nhận ra chưa grep `errors.go` | Sửa thành 55 dòng; bước kiểm tay chỉ mô tả ý của câu lỗi, không trích nguyên văn |
| UI: ở 1024px không thấy nút "Tạo việc", suýt ghi thành lỗi bố cục | Chưa xét trạng thái dự án ("Mới tạo") | So với 1366px, nút cũng không có | Ghi là hành vi theo trạng thái, không phải do màn hẹp |

## Kiểm chứng
<!-- Lệnh đã chạy và kết quả thật: make lint, make test, test nào, kiểm thử tay luồng nào. -->
- R0 chỉ rà, không sửa code sản phẩm, nên chưa chạy test; script sẽ chạy toàn bộ sau phiên.
- Mỗi dòng trong file audit đều dựa trên Grep/Read thật ở file:dòng đã ghi.
- Mục `removeHint` nói ngược backend đã được đối chiếu ở cả hai phía: `messages.ts:490` và `project_repo.go:220-230`.
- Vòng UI lần 2: mỗi dòng trong bảng kết quả có ảnh chụp thật. Những bước bấm đúp được kiểm bằng cách đếm yêu cầu POST trong mạng. Màn 1024px được kiểm bằng cách đo `scrollWidth`/`clientWidth` của trang và khung hộp thoại. Vòng này không sửa code nên không chạy test.
- R1 (16/12): `gofmt -l ./internal/` rỗng; `go vet` các gói domain, transport/httpapi, application/project, infrastructure/postgres (cả `-tags=integration`) sạch; `go test ./internal/domain/ ./internal/transport/httpapi/ ./internal/application/...` ok; `go test -tags=integration ./internal/infrastructure/postgres/` ok (toàn gói). Không sửa frontend ở vòng này.
- R2 (16/12): `npx vitest run src/features/tasks src/features/projects src/features/kanban src/features/admin src/shared` → 28 file, 405 test đạt. `npm run typecheck` đạt. `npx eslint` và `npx prettier --check` trên các thư mục đó sạch. Không sửa backend ở vòng này.
- R3 (16/12): backend `go test ./internal/application/timelog/... ./internal/transport/httpapi/...` ok; `gofmt -l ./internal` rỗng; `go vet` hai gói sạch. Frontend `npx vitest run src/features/tasks src/features/kanban` → 18 file, 271 test đạt; `npm run typecheck` đạt; `npx eslint` và `npx prettier --check` trên `src/features/tasks`, `ReopenReasonDialog*`, `messages.ts` sạch.
- R4 (16/12): không sửa code backend hay frontend, nên không chạy gofmt/vet/test/eslint/vitest. Chỉ đối chiếu tham chiếu: `account/service.go:77,200,215,238,393,443`, `authz.go:36,52`, `domain/timelog.go:88-91`, `errors.go:47,55,135,140,150` đều khớp với audit.
- GV (16/12): không sửa Go hay TypeScript, nên không chạy test. Các thay đổi chỉ nằm ở tài liệu và `deploy.yml`.
  - Đọc lại khối `if:` của `deploy.yml` (dòng 21–29): folded scalar `>-`, thụt lề đúng. Chưa chạy actionlint hay parser YAML (bị chặn).
  - Mọi tham chiếu file:dòng trong file trả lời và 4 dòng H-GV đều lấy từ Grep/Read trong phiên, gồm `report.go`, `report.sql`, `task/service.go`, `activity.go`, `ai_usage_log.sql`, `prompt.go`, `ai/service.go`, `kanban.go`, `errors.go`, `TaskFormDialog.tsx`, `TaskCard.tsx`, `SubtasksSection.tsx` và `ProjectList.tsx`.
  - Workflow chỉ kiểm được khi lên GitHub: chạy tay Deploy từ một nhánh khác main thì job phải ở trạng thái "skipped".
- R5 (16/12): chỉ sửa tài liệu, không chạy test. Số liệu lấy bằng Read từ `audit-validation-role-khac.md`, `ket-qua-test-giao-dien-2026-12-16.md`, `tra-loi-nhan-xet-gv.md`; danh sách commit từ `git log --oneline release/v1..fix/validation-role-khac`.
- UI (16/12): không kiểm chứng được gì trên giao diện. Thiếu công cụ Playwright MCP, `curl` localhost bị từ chối quyền. Không sửa code.
