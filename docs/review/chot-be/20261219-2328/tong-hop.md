# Tổng hợp rà backend trước khi chốt — lượt 20261219-2328

Commit được rà: `09a2472` (`release/v1`). Em chưa sửa code và chưa commit gì. Test chứng minh nằm trong worktree `.ai-log/chot-be/20261219-2328/wt/backend/`.

## 1. Kết luận

Backend **chưa nên chốt ngay**: còn 5 lỗi mức Cao, không có lỗi Nghiêm trọng. Em không tìm thấy IDOR, đường mất dữ liệu do thao tác song song hay sai múi giờ; unit test, `-race` và test tích hợp đều đạt. Hai lỗi sửa được ngay là việc con giữ người nhận cũ (DUAN-1) và người bị hạ vai trò vẫn kéo việc sang Done (KANBAN-2). Hai lỗi phải chờ anh chọn nghiệp vụ là rời dự án khi đã có việc Done (DUAN-2) và quên mật khẩu (QUYEN-1). Lỗi còn lại (VANHANH-1) có thể làm hệ thống ngừng ngay lần deploy tới nếu cấu hình trên VPS còn thiếu, nên cần xử lý trước khi chạy `fix.sh len-main`.

## 2. Phải sửa trước khi chốt

Ước lượng giờ là thời gian anh tự sửa và tự kiểm, chỉ là phỏng đoán theo độ lớn thay đổi.

| Mã | Tóm tắt dễ hiểu | Hậu quả với người dùng | File:dòng | Test chứng minh | Cách sửa | Ước lượng giờ | Rủi ro khi sửa |
|---|---|---|---|---|---|---|---|
| DUAN-1 (= KANBAN-1) | Giao lại việc cha cho người khác nhưng việc con vẫn đứng tên người cũ | Manager không gỡ được người cũ khỏi dự án. Nếu việc con đã có giờ log thì chỉ còn cách người cũ tự xóa giờ của mình | `backend/db/queries/task.sql:80-91`; `backend/internal/application/task/service.go:370` | `TestChot_DUAN1_GiaoLaiViecCha_RoiGoNguoiCu` ĐỎ | Khi người nhận việc cha đổi, cập nhật người nhận của mọi việc con trong cùng transaction. Thêm một migration sửa các việc con đang lệch | 2–3 | Thấp. Giờ đã log vẫn thuộc người đã log. Việc con chuyển sang tên người mới, kể cả con đã xong |
| VANHANH-1 | Bản mới bắt buộc có key Gemini và đúng tên mô hình, nhưng script deploy không kiểm trước | Nếu `deploy/.env` trên VPS thiếu, cả hệ thống ngừng sau khi deploy cho tới khi có người sửa tay | `deploy/deploy.sh:16-18`; `backend/cmd/api/config.go:72-74, 103-105`; `deploy/env.production.example:23-25` | `TestChot_VANHANH1_DeployKiemCauHinhGemini` ĐỎ | Cho `deploy.sh` kiểm hai biến này và dừng trước khi build; sửa chú thích trong file mẫu và `docs/deploy.md` | 1 | Thấp. Danh sách mô hình nằm ở hai nơi, phải giữ khớp |
| KANBAN-2 | Manager bị hạ xuống Member mà còn đứng tên phụ trách vẫn kéo được việc sang Done | Việc được tính hoàn thành bởi người không còn quyền; chỉ làm được khi gọi API trực tiếp, giao diện đã chặn | `backend/internal/domain/kanban.go:41-43` | `TestChot_KANBAN2_PhuTrachBiHaVaiTro` ĐỎ | Chỉ trả luật manager khi vai trò là Manager và là người phụ trách | 0,5 | Thấp. Chạy lại `TestBoardRole_CF04` và `TestTC_KANBAN_BoardRoleDecision_CF04` |
| DUAN-2 | Người từng hoàn thành ít nhất 1 việc thì không gỡ khỏi dự án được | Không rút được quyền xem dự án, trừ khi mở lại việc đã xong, và làm vậy thì ngày hoàn thành đổi | FK ở `backend/db/migrations/20261211201219_task_assignee_must_be_member.sql:52-56`; `backend/internal/domain/task.go:120-128` | `TestChot_DUAN2_GoThanhVienChiConViecDone` ĐỎ | Chờ anh quyết ở mục 4 | 0–6 tùy phương án | Trung bình nếu phải đổi bảng thành viên |
| QUYEN-1 | Quên mật khẩu thì không có cách đặt lại | Người dùng mất tài khoản, phải sửa bằng SQL trên máy chủ | `backend/internal/transport/httpapi/router.go:122-128`; `backend/internal/application/account/service.go:342-343` | Không có test vì chức năng chưa tồn tại; kết luận từ code | Chờ anh quyết ở mục 4 | 0,5–5 tùy phương án | Trung bình, vì đụng xác thực |

Nên làm cùng đợt: **nâng Go lên 1.27.5 và `golang.org/x/net` lên v0.64.0** (mục 6). Em không tính vào số lỗi vì chưa chứng minh được là khai thác được.

## 3. Để sau 31/12

Chỉ **TBAI-1** đã được xác nhận bằng test đỏ. Các dòng còn lại mới qua vòng 1 (đọc code), em chưa xác minh.

| Mã | Tóm tắt | Trạng thái | Lý do để sau được |
|---|---|---|---|
| TBAI-1 | Người tạo việc đã bị gỡ khỏi dự án vẫn nhận thông báo mới, kèm tối đa 200 ký tự nội dung | XÁC NHẬN, hạ từ Cao | Chỉ xảy ra với Manager cũ đã bàn giao rồi bị gỡ; người xem là nhân viên nội bộ |
| KANBAN-3 | Không sửa được mô tả việc Done khi người nhận đã bị khóa | Chưa xác minh | Hiếm; mở lại việc thì sửa được |
| KANBAN-4 | Sửa Story Point xin thêm kết nối CSDL trong lúc giữ transaction | Chưa xác minh | Cần nhiều thao tác trùng trong vài mili giây, tự hồi phục |
| GIO-1 | Xóa cột Done trống làm đổi ngày hoàn thành của việc cũ | Chưa xác minh | Chỉ khi dự án có từ 2 cột Done. Tạm thời đừng xóa cột Done cũ |
| GIO-2 | Chip WIP và gợi ý AI đếm cả việc của dự án đã đóng | Chưa xác minh | Không chặn nhận việc, AI chỉ gợi ý |
| DUAN-3 | Form mở từ trước có thể mở lại dự án vừa đóng | Chưa xác minh | Chỉ Manager phụ trách gặp; đóng lại được |
| DUAN-4 | Manager cũ có thể lọt một thao tác đúng lúc chuyển giao | Chưa xác minh | Cửa sổ vài mili giây, Manager mới sửa lại được |
| QUYEN-2 | Cả văn phòng chung một IP thì chung hạn mức đăng nhập | Chưa xác minh | Chờ là hết. Nên chia đợt khi cho nhiều người kích hoạt |
| QUYEN-3 | Không hủy được lời mời gửi nhầm email | Chưa xác minh | Hiếm; hạ vai trò trong lúc chờ rồi khóa sau khi họ kích hoạt |
| QUYEN-4 | Ký tự NUL trong ô nhập gây lỗi 500 | Chưa xác minh | Không mất hay lộ dữ liệu |
| VANHANH-3 | Sao lưu hỏng vẫn chạy migration | Chưa xác minh | 3 migration đang chờ chỉ thêm bảng, cột, view. Nên sửa kèm VANHANH-1 vì rất nhỏ |
| VANHANH-4 | Rollback không đổi CSDL, chưa có hướng dẫn khôi phục | Chưa xác minh | Quay về main hiện tại thì agent không thấy xung đột |
| VANHANH-5 | Giám sát không phát hiện CSDL ngừng | Chưa xác minh | Không gây lỗi, chỉ báo muộn |
| VANHANH-6 | Deploy lấy main mới nhất thay vì commit vừa qua CI | Chưa xác minh | Một người làm nên hiếm khi có hai lần merge sát nhau |
| VANHANH-7 | Ảnh migrate không ghim phiên bản goose | Chưa xác minh | Nếu lỗi thì build dừng trước khi thay bản đang chạy |
| VANHANH-8 | Ảnh và log trên VPS tăng mãi | Chưa xác minh | Tăng chậm; kiểm `docker system df` định kỳ |

## 4. Cần anh quyết

**4.1. Thành viên đã có việc Done rời dự án bằng cách nào? (DUAN-2)**
- (a) Giữ nguyên, ghi vào hạn chế: người nghỉ việc thì khóa tài khoản, người chuyển dự án vẫn còn xem được dự án cũ.
- (b) Thêm trạng thái "đã rời" cho thành viên: mất quyền xem, vẫn giữ tên trong lịch sử và báo cáo. Cần migration và sửa mọi chỗ kiểm quyền thành viên.
- (c) Cho đổi người nhận việc Done khi gỡ người. Trái GV7-d, làm SP chuyển sang người khác.
- **Em đề xuất (a)** nếu ưu tiên kịp hạn, vì (b) đụng phân quyền ở nhiều nơi sát ngày chốt. Nếu việc rút quyền xem là bắt buộc thì chọn (b). Không nên chọn (c).

**4.2. Quên mật khẩu xử lý thế nào? (QUYEN-1)**
- (a) Admin bấm "Gửi link đặt lại mật khẩu", dùng lại cơ chế link kích hoạt 72 giờ và hủy mọi phiên cũ.
- (b) Người dùng tự bấm "Quên mật khẩu" ở màn đăng nhập.
- (c) Chỉ thêm lệnh đặt lại vào `deploy.sh` cho người quản trị máy chủ.
- **Em đề xuất (a)**: không mở thêm đường công khai nào, và một Admin xử lý được bằng giao diện. Nếu không kịp thì làm (c) trước.

**4.3. Dashboard công ty có tính việc quá hạn của dự án đã hủy hoặc hoàn thành không? (GIO-3)**
- (a) Không tính "Quá hạn" cho dự án đã đóng, các số khác giữ nguyên.
- (b) Giữ như hiện tại và ghi rõ vào decisions.md.
- **Em đề xuất (a)**: số quá hạn nên chỉ gồm việc còn xử lý được. Nếu chọn (a), GIO-3 thành lỗi phải sửa (số liệu sai) và em sẽ viết test đỏ trước khi sửa.

## 5. Chưa kết luận

- **VANHANH-2, sao lưu định kỳ.** Trên VPS, chạy `crontab -l` và `sudo ls /etc/cron.d`, xem ngày của file mới nhất trong `/opt/worktrack/deploy/backups/`, rồi xem trang quản lý VPS có bật snapshot không. Nếu không có gì, cần thêm lịch `deploy.sh backup` hằng ngày và chép file ra ngoài VPS trước khi chốt.
- **GIO-3, quá hạn của dự án đã đóng.** Xem trên giao diện:
  1. Manager tạo dự án thử, thêm một việc có hạn là hôm nay, để ở "Cần làm".
  2. Manager chuyển dự án sang "Đã hủy".
  3. Hôm sau CEO mở Dashboard công ty và xem số "Quá hạn" có tăng 1 không.

  Theo code thì số này sẽ tăng. Điều cần chốt là anh có muốn vậy không (mục 4.3).
- **Điều kiện của VANHANH-1.** Mở `/opt/worktrack/deploy/.env` trên VPS: `GEMINI_API_KEY` phải có giá trị; `GEMINI_MODEL` để trống hoặc là `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`. Đủ cả hai thì lần deploy tới không gặp lỗi này.

## 6. Tóm tắt may.md

| Kiểm tra | Kết quả |
|---|---|
| `go vet` | ĐẠT |
| `go test` | ĐẠT |
| `go test -race` | ĐẠT |
| `go test -tags=integration` (PostgreSQL thật) | ĐẠT |
| `govulncheck` | HỎNG: 7 lỗ hổng có đường gọi tới. 6 lỗ hổng vá ở Go 1.27.5 (trong đó 2 cần thêm `golang.org/x/net` v0.64.0), 1 lỗ hổng vá ở `otel/trace` v1.47.0 |

SO_LOI_MOI_NGHIEM_TRONG_CAO=5
