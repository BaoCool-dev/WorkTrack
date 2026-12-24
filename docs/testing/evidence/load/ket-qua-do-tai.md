# Kết quả đo tải: 200 người dùng đồng thời

Kế hoạch, kịch bản và tiêu chí: `docs/testing/test-plan.md`. Số liệu từng lần: các file JSON cùng thư mục.

## Kết luận

| Yêu cầu | Kết quả | Kết luận |
|---|---|---|
| NFR-01: ghi giờ, chuyển thẻ p95 ≤ 500 ms | Cao nhất trong 3 lần: 84 ms và 92 ms | **Đạt** |
| NFR-02: 200 người dùng, lỗi < 1% | 0 lỗi trên 95.321 request ở giai đoạn giữ của 3 lần | **Đạt** |
| NFR-05: đồng bộ Kanban ≤ 2 giây | p95 = 77,5 ms khi đang có 200 người dùng | **Đạt** |
| YCPCN-01, 02: thêm, sửa, xóa, chuyển trạng thái, báo cáo dự án < 500 ms | Cao nhất trong 3 lần: 126 ms | **Đạt** |
| YCPCN-01, 02: báo cáo công ty (Dashboard CEO) < 500 ms | p95 = 215 / 207 / **1.397 ms** | **Không đạt** ở lần 3 |

## Môi trường

| | |
|---|---|
| Ngày đo | 24/12/2026, 14:57–15:42 (giờ Việt Nam) |
| Commit | `fa92294` (đầu nhánh `main`) |
| VPS tạm | Azure Standard_B2als_v2, Malaysia West, 2 vCPU (AMD EPYC 7763), 3,8 GiB RAM, Ubuntu 24.04.5 |
| VPS thật | 2 vCPU, 4 GB RAM (theo thông tin được cung cấp, không truy cập khi đo) |
| Phiên bản | Go 1.27.5 (image build), PostgreSQL 16.16, Caddy 2.11.9, k6 2.4.0 |
| Máy phát tải | Máy Mac chip Apple M4, 10 nhân, 16 GB; CPU trung bình 20–21%, cao nhất 40% nên không phải điểm nghẽn |
| Mạng | Mở kết nối TCP từ Mac tới VPS: thấp nhất 50 ms, trung vị 57 ms (10 lần, lấy lúc bài 50 người dùng đang chạy). ICMP không có phản hồi nên không dùng `ping` |

Khác `docker-compose.prod.yml` duy nhất ở `ACCESS_TOKEN_TTL=60m`.

Số dòng dữ liệu. CSDL không được đặt lại giữa các lần, nên lần sau có nhiều dữ liệu hơn lần trước:

| Bảng | Trước lần 1 | Trước lần 2 | Trước lần 3 | Sau lần 3 |
|---|---|---|---|---|
| app_user | 354 | 354 | 354 | 354 |
| project | 37 | 37 | 37 | 37 |
| task | 1.233 | 1.507 | 1.793 | 2.044 |
| time_log | 1.852 | 5.187 | 8.457 | 11.746 |
| task_move_history | 1.859 | 7.486 | 13.250 | 18.926 |
| activity_log | 2.387 | 18.615 | 34.988 | 51.256 |

## Bảng 1. Từng thao tác ở mức 200 người dùng

Số liệu chi tiết lấy từ lần 2, lần có p95 tổng ở giữa (116 / 122 / 128 ms). Đơn vị ms. "p95 máy chủ" là `duration_ms` trong log API, không gồm mạng, HTTPS và Caddy. Kết luận xét theo cả 3 lần.

| Thao tác | Số request | p50 | p95 | Max | Lỗi | p95 máy chủ | p95 cả 3 lần | ≤ 500 ms |
|---|---|---|---|---|---|---|---|---|
| Ghi giờ | 2.970 | 63 | 79 | 317 | 0% | 18 | 77 / 79 / 84 | Đạt |
| Chuyển thẻ Kanban | 5.241 | 66 | 82 | 594 | 0% | 22 | 82 / 82 / 92 | Đạt |
| Tạo việc | 260 | 59 | 72 | 290 | 0% | 13 | 73 / 72 / 75 | Đạt |
| Sửa việc | 204 | 60 | 75 | 290 | 0% | 16 | 72 / 75 / 89 | Đạt |
| Tạo việc con | 3.007 | 62 | 76 | 302 | 0% | 16 | 75 / 76 / 82 | Đạt |
| Xóa việc con | 3.007 | 62 | 74 | 313 | 0% | 14 | 73 / 74 / 79 | Đạt |
| Báo cáo dự án | 342 | 63 | 121 | 310 | 0% | 21 | 123 / 121 / 126 | Đạt |
| Báo cáo công ty (Dashboard CEO) | 158 | 173 | 207 | 235 | 0% | 154 | 215 / 207 / 1.397 | **Không đạt** (lần 3) |
| Mở bảng: cấu hình | 7.278 | 57 | 68 | 308 | 0% | 5 | 67 / 68 / 71 | — |
| Mở bảng: danh sách thẻ | 7.278 | 75 | 134 | 382 | 0% | 21 | 130 / 134 / 146 | — |
| Số thông báo chưa đọc | 1.991 | 54 | 63 | 298 | 0% | 1 | 63 / 63 / 63 | — |
| **Tổng** | 31.736 | 62 | 122 | 594 | 0% | 18 | 116 / 122 / 128 | Đạt |

Trong thời gian đo được có khoảng 50 ms là đường mạng từ máy phát tải tới máy chủ. Cả 3 lần đều không có phản hồi 409, 422, 429 hay 5xx nào.

## Bảng 2. So sánh 50 và 200 người dùng

| | 50 người dùng | 200 người dùng (lần 2) |
|---|---|---|
| Request/giây | 13,2 | 52,9 |
| p95 tổng | 120 ms | 122 ms |
| p95 máy chủ | 12 ms | 18 ms |
| Tỷ lệ lỗi | 0% | 0% |
| CPU api, trung bình / cao nhất | 3,3% / 5,7% | 15,4% / 23,9% |
| CPU postgres, trung bình / cao nhất | 6,9% / 14,9% | 25,5% / 54,3% |
| CPU caddy, trung bình / cao nhất | 1,6% / 2,7% | 7,4% / 10,4% |
| RAM api / postgres / caddy, cao nhất | 17 / 270 / 90 MiB | 31 / 301 / 150 MiB |

CPU theo `docker stats`: 100% là một nhân, cả máy là 200%.

## Độ trễ đồng bộ WebSocket khi đang tải (NFR-05)

Đo trong giai đoạn giữ của lần 2, 40 lượt, từ lúc Manager gửi lệnh chuyển thẻ tới lúc Member nhận được sự kiện:

| min | p50 | p95 | max | trung bình |
|---|---|---|---|---|
| 61,3 ms | 64,3 ms | **77,5 ms** | 84,7 ms | 66,3 ms |

Cả 3 lần đều mở được 200/200 kết nối WebSocket và không kết nối nào bị ngắt trong lúc đo. Log API có vài cảnh báo ngắt kết nối chậm, tất cả nằm trong giây cuối, khi 200 máy khách cùng đóng kết nối.

## Điểm bất thường: báo cáo công ty chậm ở lần 3

- Thời gian xử lý trung vị ở máy chủ nhảy từ khoảng 120 ms lên khoảng 880 ms từ phút 15:34 và giữ nguyên tới hết lần đo. CPU postgres có lúc lên 164%.
- `EXPLAIN ANALYZE` trên dữ liệu sau khi đo: câu truy vấn mất **689 ms, trong đó 620 ms là biên dịch JIT** của PostgreSQL. Tắt JIT trong phiên thử thì cùng câu đó mất **49 ms**.
- Chi phí ước tính của câu truy vấn là 631.025, vượt mốc mặc định 500.000 mà từ đó PostgreSQL bật JIT mức tối ưu đầy đủ. Thời điểm chậm khớp với lúc PostgreSQL tự dọn bảng lịch sử chuyển thẻ (15:33). Từ đó suy ra dữ liệu tăng đã đẩy chi phí ước tính qua mốc này; chi phí ngay trước thời điểm đó không được ghi lại.
- Đây không chỉ do số người dùng: câu truy vấn vẫn chậm khi máy chủ đã hết tải. Máy thật dùng cùng `docker-compose.prod.yml` nên có thể gặp khi dữ liệu đủ lớn.
- Chưa sửa gì. Hướng xử lý đề xuất: tắt JIT cho PostgreSQL (`-c jit=off` trong compose), rồi đo lại.

## Đo lại sau khi tắt JIT

Đo ngày 24/12/2026, 16:11–16:49, trên cùng VPS tạm, cùng commit và cùng kịch bản. Thay đổi duy nhất là `jit=off` cho PostgreSQL trong file compose ghi đè của máy tạm. CSDL được giữ nguyên từ đợt đầu, không đặt lại.

**Kết luận: mọi thao tác đều đạt p95 ≤ 500 ms ở cả 3 lần.** Báo cáo công ty có p95 là 218 / 215 / 221 ms. **Máy chủ thật chưa áp dụng thay đổi này.**

### Kiểm chứng nguyên nhân trước khi đo

Chạy `EXPLAIN (ANALYZE, BUFFERS)` câu truy vấn báo cáo công ty 3 lần ở mỗi trạng thái, trên cùng dữ liệu, khi không có tải:

| | JIT bật | JIT tắt |
|---|---|---|
| Thời gian chạy | 683 / 680 / 680 ms | 56 / 54 / 53 ms |
| Trong đó biên dịch JIT | 614 / 611 / 612 ms | không có |
| Chi phí ước tính | 631.376 | 631.376 |

### Trước và sau, 200 người dùng, giữ 10 phút

Mỗi ô ghi 3 lần đo theo thứ tự, đơn vị ms. "Trước" là đợt đầu (JIT bật), "sau" là đợt này (JIT tắt). Số request và max là của đợt sau; tỷ lệ lỗi là giá trị cao nhất trong 3 lần, trước → sau.

| Thao tác | Số request (3 lần) | p95 trước | p95 sau | p95 máy chủ trước | p95 máy chủ sau | Max sau | Lỗi | ≤ 500 ms (sau) |
|---|---|---|---|---|---|---|---|---|
| Ghi giờ | 9.053 | 77 / 79 / 84 | 114 / 90 / 89 | 16 / 18 / 24 | 22 / 21 / 23 | 616 / 480 / 417 | 0% → 0% | Đạt |
| Chuyển thẻ Kanban | 15.210 | 82 / 82 / 92 | 127 / 100 / 103 | 21 / 22 / 32 | 30 / 30 / 34 | 450 / 392 / 392 | 0% → 0% | Đạt |
| Tạo việc | 799 | 73 / 72 / 75 | 120 / 88 / 79 | 12 / 13 / 16 | 17 / 14 / 17 | 290 / 626 / 160 | 0% → 0% | Đạt |
| Sửa việc | 618 | 72 / 75 / 89 | 118 / 87 / 76 | 16 / 16 / 26 | 16 / 18 / 19 | 331 / 303 / 139 | 0% → 0% | Đạt |
| Tạo việc con | 8.841 | 75 / 76 / 82 | 120 / 89 / 87 | 15 / 16 / 23 | 22 / 19 / 21 | 482 / 320 / 624 | 0% → 0% | Đạt |
| Xóa việc con | 8.841 | 73 / 74 / 79 | 94 / 85 / 85 | 15 / 14 / 20 | 19 / 20 / 20 | 355 / 404 / 331 | 0% → 0% | Đạt |
| Báo cáo dự án | 1.035 | 123 / 121 / 126 | 146 / 151 / 140 | 16 / 21 / 31 | 28 / 31 / 37 | 384 / 288 / 291 | 0% → 0% | Đạt |
| Báo cáo công ty (Dashboard CEO) | 483 | 215 / 207 / 1.397 | 218 / 215 / 221 | 149 / 154 / 1.340 | 136 / 142 / 173 | 330 / 445 / 384 | 0% → 0% | Đạt |
| Mở bảng: cấu hình | 22.288 | 67 / 68 / 71 | 107 / 81 / 74 | 5 / 5 / 9 | 8 / 7 / 8 | 486 / 413 / 691 | 0% → 0% | — |
| Mở bảng: danh sách thẻ | 22.288 | 130 / 134 / 146 | 191 / 166 / 163 | 19 / 21 / 35 | 31 / 32 / 36 | 593 / 528 / 746 | 0% → 0% | — |
| Số thông báo chưa đọc | 5.853 | 63 / 63 / 63 | 96 / 68 / 66 | 1 / 1 / 2 | 2 / 2 / 2 | 338 / 325 / 294 | 0% → 0% | — |
| **Tổng** | 95.309 | 116 / 122 / 128 | 148 / 138 / 139 | 17 / 18 / 27 | 26 / 26 / 28 | 616 / 626 / 746 | 0% → 0% | Đạt |

| | Trước (3 lần) | Sau (3 lần) |
|---|---|---|
| Request/giây | 53,1 / 52,9 / 52,9 | 53,0 / 52,9 / 53,0 |
| Lỗi ở giai đoạn giữ | 0 / 95.321 | 0 / 95.309 |
| CPU postgres trung bình | 24% / 26% / 42% | 27% / 28% / 29% |
| CPU postgres cao nhất | 56% / 54% / 164% | 50% / 47% / 50% |
| Đồng bộ Kanban p95 (đo ở lần 2) | 77,5 ms | 95,3 ms |

Số dòng dữ liệu trước lần 1 → sau lần 3 của đợt này: `task` 2.044 → 2.923, `time_log` 11.746 → 21.656, `task_move_history` 18.926 → 35.579, `activity_log` 51.256 → 99.692.

### Nhận xét

- Báo cáo công ty không còn bước nhảy thời gian, dù dữ liệu cuối đợt này gần gấp đôi cuối đợt đầu. Thời gian xử lý vẫn tăng dần theo dữ liệu: trung vị ở máy chủ là 81 / 92 / 109 ms qua 3 lần.
- Tắt JIT chỉ cải thiện báo cáo công ty. Các thao tác khác có p95 bằng hoặc cao hơn đợt đầu vài chục ms, trong khi p95 ở máy chủ thay đổi ít hơn nhiều. Phần chênh chủ yếu nằm ngoài API (mạng, HTTPS, Caddy).
- Ở lần 1, lúc đang tăng tải (trước giai đoạn giữ), có 3 request của hai người dùng ảo hết thời gian chờ 60 giây và 2 kết nối WebSocket bị ngắt rồi nối lại được. Log API không ghi lỗi hay request nào quá 2 giây, và các người dùng khác vẫn được phục vụ bình thường. Nhiều khả năng do đường mạng, nhưng chưa chứng minh được. Các lỗi này không nằm trong tỷ lệ lỗi ở bảng trên vì chỉ tính giai đoạn giữ.

## Hạn chế

- Đo trên máy chủ tạm cùng số vCPU và RAM, không phải máy đang phục vụ người dùng. Hai máy cùng loại Standard_B2als_v2, cùng vùng Malaysia West.
- Máy tạm thuộc dòng Azure B, CPU chạy theo tín dụng. Tải kéo dài nhiều giờ có thể cho kết quả khác.
- Dữ liệu là dữ liệu mẫu.
- Tải phát từ một máy, qua một đường mạng.
- Chỉ đo phản hồi API, không gồm thời gian vẽ giao diện, bắt tay TCP/TLS và đăng nhập (200 token được lấy trước khi đo).
- Phép đo NFR-05 dùng một dự án mẫu riêng với 2 kết nối, không phải bảng 60 người.
- Đợt đo lại dùng CSDL đã lớn lên sau đợt đầu, nên hai đợt không cùng lượng dữ liệu. Phép so sánh cùng dữ liệu là phần `EXPLAIN ANALYZE`.
- Kết quả sau khi tắt JIT chỉ có trên máy chủ tạm. Máy chủ thật chưa áp dụng.
- Ở một lần của đợt đo lại, có 3 request hết thời gian chờ khi đang tăng tải, ngoài giai đoạn tính kết quả; chưa xác định chắc chắn nguyên nhân.

## Đoạn cho mục 3.4.2

> Kiểm thử tải được thực hiện bằng k6 trên một máy chủ tạm có cùng cấu hình 2 vCPU, 4 GB RAM với máy chủ triển khai, gồm hai đợt, mỗi đợt 3 lần với 200 người dùng ảo đồng thời trong 10 phút. Ở cả hai đợt, hệ thống xử lý khoảng 53 yêu cầu mỗi giây và không phát sinh lỗi nào trong giai đoạn giữ tải, trên tổng số 190.630 yêu cầu. Thời gian phản hồi p95 cao nhất là 114 ms với thao tác ghi giờ, 127 ms với chuyển trạng thái thẻ Kanban, và không quá 151 ms với các thao tác thêm, sửa, xóa và báo cáo dự án, đều thấp hơn ngưỡng 500 ms. Thay đổi trên bảng Kanban đến người xem khác với p95 là 77,5 ms ở đợt đầu và 95,3 ms ở đợt sau, thấp hơn yêu cầu 2 giây. Riêng báo cáo toàn công ty không đạt ở đợt đầu, với p95 của ba lần là 215 ms, 207 ms và 1.397 ms, do cơ chế biên dịch JIT của PostgreSQL chiếm phần lớn thời gian xử lý khi dữ liệu tăng. Sau khi tắt JIT trên máy chủ tạm và đo lại, p95 của báo cáo này là 218 ms, 215 ms và 221 ms, đạt yêu cầu ở cả ba lần. Thay đổi này mới được kiểm chứng trên máy chủ tạm, chưa được áp dụng cho hệ thống web đang vận hành.
