# Bộ hướng dẫn tự kiểm tra code WorkTrack

Bộ tài liệu này giúp bạn đọc lại **từng phần code** của nhánh `release/v1` và đối chiếu với **thiết kế trong quyển TLCN tuần 10** (Chương 3: use case UC01–UC16, Chương 4: lớp, bảng, ràng buộc R01–R20, công thức 4.2.6).

Mục tiêu không phải chỉ để app chạy được. Mục tiêu là bạn **giải thích được bằng lời của mình**:

- dữ liệu đi qua những lớp nào;
- quy tắc nghiệp vụ nằm ở đâu, và vì sao đặt ở đó;
- chỗ nào code khác thiết kế, và vì sao chấp nhận được (hoặc phải sửa).

> **Khác gì `docs/testing/manual-test-guide.md`?**
> Hướng dẫn kiểm thử thủ công trả lời câu hỏi "bấm gì, gọi API gì, thấy kết quả gì".
> Bộ này trả lời câu hỏi "**code nào làm ra kết quả đó** và **nó có đúng với thiết kế không**".
> Hai bộ dùng song song: mỗi file ở đây đều trỏ tới mục tương ứng trong hướng dẫn kiểm thử thủ công.

## 1. Thứ tự đọc đề xuất

Thứ tự này đi từ nền móng lên, mỗi phần dùng lại kiến thức của phần trước.

| # | File | Chức năng cam kết | Use case (TLCN) | Thời gian gợi ý |
|---|---|---|---|---|
| 0 | [00-kien-truc-va-ha-tang.md](00-kien-truc-va-ha-tang.md) | Nền tảng chung | Hình 4.6, 4.7, 4.8 | 2–3 giờ |
| 1 | [01-xac-thuc-phan-quyen.md](01-xac-thuc-phan-quyen.md) | CF-01 | UC11, một phần UC01 | 2 giờ |
| 2 | [02-to-chuc-nhan-su.md](02-to-chuc-nhan-su.md) | CF-02 | UC01, UC02 | 1 giờ |
| 3 | [03-du-an-cot-luat-chuyen.md](03-du-an-cot-luat-chuyen.md) | CF-03, CF-04 (cấu hình) | UC04, UC12 | 1,5 giờ |
| 4 | [04-cong-viec-cha.md](04-cong-viec-cha.md) | CF-06 | UC05 nhánh A, C | 1,5 giờ |
| 5 | [05-kanban-realtime-wip.md](05-kanban-realtime-wip.md) | CF-04, CF-05 | UC05 nhánh B, YCCN-48 | 2 giờ |
| 6 | [06-viec-con-binh-luan-thong-bao.md](06-viec-con-binh-luan-thong-bao.md) | CF-07 | UC05 nhánh E, UC14 | 1 giờ |
| 7 | [07-log-time.md](07-log-time.md) | CF-08 | UC06 | 1,5 giờ |
| 8 | [08-nghiem-thu.md](08-nghiem-thu.md) | CF-09 | UC07 | 1 giờ |
| 9 | [09-bao-cao-dashboard.md](09-bao-cao-dashboard.md) | CF-10, CF-11 | UC08 | 2 giờ |
| 10 | [10-tro-ly-ai.md](10-tro-ly-ai.md) | CF-12 | UC09 | 1,5 giờ |
| 11 | [11-frontend.md](11-frontend.md) | Toàn bộ giao diện | Mục 4.3 | 2 giờ |
| 12 | [12-du-lieu-sua-khong-dap.md](12-du-lieu-sua-khong-dap.md) | Xử lý khi dữ liệu có vấn đề | Mục 4.2 | 1 giờ đọc, dùng khi cần |
| 13 | [13-bang-lech-thiet-ke.md](13-bang-lech-thiet-ke.md) | Tổng hợp mọi chỗ lệch thiết kế | Toàn bộ Ch.3–4 | Đọc cuối, dùng khi sửa quyển |
| 14 | [14-kiem-tra-bao-mat.md](14-kiem-tra-bao-mat.md) | SQLi, XSS, CSRF, DDoS, Phishing | YCPCN bảo mật | 1 giờ, có lệnh chạy trên bản deploy |

Đi kèm có file SQL chạy được: [`sql/kiem-tra-toan-ven.sql`](sql/kiem-tra-toan-ven.sql). File này dò mọi bất biến dữ liệu chỉ bằng câu lệnh `SELECT`, không sửa gì.

## 2. Cấu trúc chung của mỗi file chức năng

Mỗi file từ 01 đến 10 có cùng 8 mục, để bạn biết luôn phải tìm gì ở đâu:

1. **Truy vết.** Chức năng CF ↔ use case UC ↔ yêu cầu YCCN ↔ quy tắc R (Bảng 4.3) ↔ quyết định B/C trong `docs/decisions.md`.
2. **Bản đồ code.** File nào ở tầng nào: domain → application → infrastructure → transport → frontend.
3. **Đường đi của một request.** Từng bước từ lúc bấm nút đến lúc ghi CSDL và phát realtime.
4. **Quy tắc nghiệp vụ.** Quy tắc → hàm cài đặt → test chứng minh.
5. **Dữ liệu.** Bảng, cột, ràng buộc, cùng câu SQL để soi dữ liệu thật.
6. **Đối chiếu thiết kế.** ✅ khớp · ⚠️ khác nhưng có lý do · ❌ thiết kế có mà code chưa có.
7. **Tự kiểm tra.** Việc cần làm bằng tay: đọc hàm nào, chạy test nào, thử gì trên giao diện.
8. **Câu hỏi phản biện.** Câu hội đồng hay hỏi, kèm gợi ý ý để trả lời bằng lời của bạn.

Cuối mỗi file có **checklist** để đánh dấu `[x]` khi xong.

## 3. Công cụ cần có

| Việc | Cách làm |
|---|---|
| Nhảy tới định nghĩa hàm | VS Code + extension Go (gopls): `F12` (Go to Definition), `Shift+F12` (Find All References) |
| Xem ai gọi một hàm | Chuột phải → **Show Call Hierarchy** (gopls) |
| Chạy một test Go | `cd backend && go test ./internal/domain -run TestCheckMove -v` |
| Chạy test có CSDL thật | `cd backend && TEST_DATABASE_URL='postgres://…/worktrack_it?sslmode=disable' go test -tags=integration ./internal/infrastructure/postgres/... -run TestTimeLog -v` |
| Chạy một test frontend | `cd frontend && npx vitest run src/features/kanban -t "tên test"` |
| Soi CSDL | `psql "$DATABASE_URL"` (cách lấy URL xem `manual-test-guide.md` §5.1) |
| Xem request thật | DevTools trình duyệt → tab **Network** (lọc `api/v1`) và tab **WS** cho WebSocket |
| Tìm nhanh trong repo | `git grep -n "ErrWIPLimitReached"` |

> Mẹo đọc code Go của dự án: mỗi hàm quan trọng đều có chú thích **"Vì sao …"** ngay trên đầu. Đọc chú thích trước, code sau. Phần lớn câu trả lời phản biện nằm sẵn trong các chú thích đó.

## 4. Ký hiệu dùng trong bộ tài liệu

| Ký hiệu | Nghĩa |
|---|---|
| ✅ | Code khớp thiết kế TLCN |
| ⚠️ | Code khác thiết kế **có chủ ý**, đã ghi lý do (thường ở `docs/decisions.md` mục C). Bạn cần **hiểu lý do** và quyết định: sửa quyển theo code, hay sửa code theo quyển |
| ❌ | Thiết kế có nhưng code **chưa có**. Hoặc là phần Mở rộng, hoặc là lỗ hổng cần quyết |
| 🔎 | Việc bạn cần tự làm: đọc, chạy, thử |
| 💬 | Câu hỏi phản biện |

## 5. Bảy phát hiện quan trọng nhất (đọc trước)

Đây là những chỗ hội đồng **dễ bắt** nhất khi so quyển với demo. Chi tiết và cách xử lý nằm ở file 13.

1. **Công thức tỷ lệ tuân thủ thời hạn khác quyển.**
   - Quyển (mục 4.2.6) **loại** việc không có hạn khỏi mẫu số.
   - Code (`domain/report.go`, `finish()`) **giữ** việc không có hạn trong mẫu số.
   - Hai cách cho ra hai con số khác nhau. Bạn phải chọn một cách và sửa cho thống nhất (xem file 09).
2. **Tỷ lệ làm lại tính khác quyển.** Quyển đếm số **biên bản** bị từ chối trên tổng biên bản. Code đếm số **công việc** từng bị từ chối trên số công việc đã qua nghiệm thu (xem file 09).
3. **R02 chưa có.** Quyển bắt buộc công việc cha phải có Story Point trước khi vào nhóm "đang làm", nhưng code không chặn. Hệ quả: việc Done không có SP có dự kiến 0 giờ, nên báo cáo luôn hiện "vượt giờ" (xem file 05, 09).
4. **Xóa việc con xóa luôn giờ đã log.** `time_log` có khóa ngoại `ON DELETE CASCADE` theo `task`. Quyển ghi `RESTRICT` để "không bao giờ mất dữ liệu bảng công". Đây là rủi ro dữ liệu thật (xem file 06, 07, 12).
5. **Sửa công việc không kiểm `version`.** Kéo thả và nghiệm thu có chống ghi đè (R15). Riêng form Sửa (`PUT /tasks/{id}`) thì người lưu sau thắng (xem file 04).
6. **Quyền của CEO khác quyển.**
   - Quyển (D06, YCCN-39) cho CEO toàn quyền mọi vai trò.
   - Code cho CEO quyền Admin cộng xem mọi dự án và Dashboard, nhưng **không** tạo dự án hay giao việc (xem file 01).
7. **Nhiều bảng trong quyển chưa có trong CSDL.**
   - Quyển thiết kế 30 bảng, code có 21 bảng.
   - Các bảng chưa có: `sprint`, `project_template*`, `project_label`, `task_assignment`, `ai_configuration`, `ai_suggestion*`, `delay_risk_alert`, `risk_scan_job_run`, `activity_log`.
   - Phần lớn thuộc phạm vi **Mở rộng** của bản cam kết. Riêng `activity_log` gắn với YCPCN-15, nên cần nói rõ trong quyển (xem file 13).

## 6. Cách ghi lại kết quả kiểm tra

Khi đọc, bạn nên ghi vào cuối mỗi file theo mẫu dưới, để có bằng chứng "Phần tôi đã sửa" cho AI Usage Log:

```text
### Ghi chú của tôi (ngày …)
- Đã hiểu: …
- Chưa hiểu / cần hỏi: …
- Quyết định: sửa quyển | sửa code | giữ nguyên — lý do …
- Commit liên quan: …
```

Khi bạn tự sửa code sau khi đọc, commit với trailer `Human-Edit: yes` (CLAUDE.md §7b).

---

*Bộ tài liệu được Claude soạn ngày 29/11/2026 từ mã nguồn `release/v1` (commit `540ccc3`) và quyển `TLCN-WORKTRACK_TUAN_10.docx`. Đường dẫn và tên hàm đã đối chiếu với code. Phần nhận định "khớp / lệch" là đề xuất, bạn là người quyết định cuối.*
