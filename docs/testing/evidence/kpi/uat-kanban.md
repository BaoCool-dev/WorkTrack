# Phiếu UAT Kanban

> Phiếu trống, soạn ngày 24/12/2026 từ các chức năng đang có trong code (commit `886cf54`). Chưa ai thực hiện.
> Người thử tự điền các ô còn trống. Chỉ ghi Đạt khi kết quả thực tế khớp toàn bộ kết quả mong đợi.

Tên cột trong phiếu là cột mặc định: Tồn đọng, Cần làm, Đang làm, Chờ nghiệm thu, Hoàn thành. Nên thử trên một dự án tạo riêng, không dùng dữ liệu thật.

| Thông tin chung | |
|---|---|
| Địa chỉ web hoặc môi trường | |
| Phiên bản (commit) | |
| Trình duyệt | |

## UAT-KB-01. Đồng bộ tức thời giữa hai trình duyệt

- **Vai trò:** Quản lý phụ trách (trình duyệt A), Thành viên của dự án (trình duyệt B)
- **Dữ liệu chuẩn bị:** Hai người mở cùng bảng Kanban, bảng ghi "Đang cập nhật tức thời". Có một thẻ ở cột Tồn đọng.
- **Các bước:**
  1. A kéo thẻ từ Tồn đọng sang Cần làm.
  2. B quan sát, không tải lại trang.
- **Kết quả mong đợi:** Ở B, thẻ tự sang Cần làm trong vòng 2 giây. A thấy "Đã chuyển thẻ sang “Cần làm”".

| Kết quả thực tế | Đạt / Không đạt | Người thực hiện | Ngày giờ |
|---|---|---|---|
| | | | |

## UAT-KB-02. Thành viên kéo thẻ của mình

- **Vai trò:** Thành viên
- **Dữ liệu chuẩn bị:** Một việc gốc giao cho thành viên này, đã có Story Point, đang ở Cần làm. Người này chưa đủ giới hạn WIP.
- **Các bước:**
  1. Kéo thẻ sang Đang làm.
  2. Tải lại trang.
- **Kết quả mong đợi:** Thẻ sang Đang làm và vẫn ở đó sau khi tải lại. Chip WIP của thành viên tăng 1.

| Kết quả thực tế | Đạt / Không đạt | Người thực hiện | Ngày giờ |
|---|---|---|---|
| | | | |

## UAT-KB-03. Thành viên không kéo được thẻ của người khác

- **Vai trò:** Thành viên
- **Dữ liệu chuẩn bị:** Một thẻ giao cho người khác và một thẻ chưa giao ai.
- **Các bước:**
  1. Thử kéo thẻ của người khác.
  2. Thử kéo thẻ chưa giao.
- **Kết quả mong đợi:** Cả hai thẻ không nhấc lên được. Bấm vào thẻ vẫn mở được chi tiết.

| Kết quả thực tế | Đạt / Không đạt | Người thực hiện | Ngày giờ |
|---|---|---|---|
| | | | |

## UAT-KB-04. Thành viên không tự đưa việc sang Hoàn thành

- **Vai trò:** Thành viên
- **Dữ liệu chuẩn bị:** Một việc giao cho thành viên này, đang ở Đang làm.
- **Các bước:**
  1. Kéo thẻ về phía cột Hoàn thành rồi thả.
- **Kết quả mong đợi:** Cột Hoàn thành mờ đi và ghi "Chỉ Quản lý dự án chuyển việc sang nhóm hoàn thành". Thẻ ở nguyên cột cũ.

| Kết quả thực tế | Đạt / Không đạt | Người thực hiện | Ngày giờ |
|---|---|---|---|
| | | | |

## UAT-KB-05. Việc chưa ghi giờ bị chặn hoàn thành khi kéo thả

- **Vai trò:** Quản lý phụ trách
- **Dữ liệu chuẩn bị:** Một việc gốc đã có Story Point, đang ở Đang làm. Việc này và mọi việc con chưa có giờ nào.
- **Các bước:**
  1. Kéo thẻ sang Hoàn thành.
  2. Tải lại trang.
- **Kết quả mong đợi:** Hiện "Công việc chưa có giờ nào. Hãy ghi giờ trước khi hoàn thành. Thẻ đã trở về cột cũ." Sau khi tải lại, thẻ vẫn ở Đang làm.

| Kết quả thực tế | Đạt / Không đạt | Người thực hiện | Ngày giờ |
|---|---|---|---|
| | | | |

## UAT-KB-06. Việc chưa ghi giờ bị chặn khi nghiệm thu, ghi giờ xong thì duyệt được

- **Vai trò:** Quản lý phụ trách, Thành viên nhận việc
- **Dữ liệu chuẩn bị:** Một việc gốc giao cho thành viên, đang ở Chờ nghiệm thu, có một việc con. Chưa có giờ nào.
- **Các bước:**
  1. Quản lý mở thẻ, bấm Nghiệm thu.
  2. Thành viên ghi 1 giờ vào việc con.
  3. Quản lý mở lại thẻ, bấm Nghiệm thu.
- **Kết quả mong đợi:** Lần đầu bị chặn, báo việc chưa có giờ, thẻ ở nguyên Chờ nghiệm thu. Lần sau được duyệt, thẻ sang Hoàn thành, vì giờ của việc con được tính cho việc gốc.

| Kết quả thực tế | Đạt / Không đạt | Người thực hiện | Ngày giờ |
|---|---|---|---|
| | | | |

## UAT-KB-07. Thiếu Story Point thì chưa bắt đầu được

- **Vai trò:** Quản lý phụ trách
- **Dữ liệu chuẩn bị:** Một việc gốc chưa có Story Point, đang ở Cần làm.
- **Các bước:**
  1. Kéo thẻ sang Đang làm.
  2. Mở thẻ, nhập Story Point, lưu.
  3. Kéo lại sang Đang làm.
- **Kết quả mong đợi:** Lần đầu bị chặn, báo "Cần nhập Story Point trước khi bắt đầu hoặc hoàn thành". Sau khi nhập thì kéo được.

| Kết quả thực tế | Đạt / Không đạt | Người thực hiện | Ngày giờ |
|---|---|---|---|
| | | | |

## UAT-KB-08. Giới hạn WIP

- **Vai trò:** Quản lý phụ trách, Thành viên
- **Dữ liệu chuẩn bị:** Thành viên có đúng 1 việc gốc đang làm và 1 việc gốc ở Cần làm, đều có Story Point. Ghi lại giới hạn WIP cũ để trả về sau khi thử.
- **Các bước:**
  1. Quản lý đặt Giới hạn WIP là 1, bấm Lưu.
  2. Thành viên kéo việc ở Cần làm sang Đang làm.
  3. Quản lý đặt lại giới hạn cũ.
- **Kết quả mong đợi:** Hiện hộp thoại "Không thể nhận thêm việc" và dòng "Việc con không tính vào WIP". Thẻ ở nguyên Cần làm.

| Kết quả thực tế | Đạt / Không đạt | Người thực hiện | Ngày giờ |
|---|---|---|---|
| | | | |

## UAT-KB-09. Từ chối nghiệm thu

- **Vai trò:** Quản lý phụ trách, Thành viên nhận việc
- **Dữ liệu chuẩn bị:** Một việc giao cho thành viên, đang ở Chờ nghiệm thu.
- **Các bước:**
  1. Quản lý mở thẻ, bấm Từ chối (kèm lý do), để trống lý do rồi gửi.
  2. Nhập lý do rồi gửi.
  3. Thành viên xem bảng và thông báo.
- **Kết quả mong đợi:** Để trống thì báo "Nhập lý do từ chối." Có lý do thì thẻ về Đang làm, thành viên nhận được thông báo bị từ chối nghiệm thu.

| Kết quả thực tế | Đạt / Không đạt | Người thực hiện | Ngày giờ |
|---|---|---|---|
| | | | |

## UAT-KB-10. Mở lại việc đã hoàn thành

- **Vai trò:** Quản lý phụ trách
- **Dữ liệu chuẩn bị:** Một việc đang ở Hoàn thành.
- **Các bước:**
  1. Kéo thẻ về Đang làm.
  2. Trong hộp thoại, bấm Mở lại khi chưa nhập lý do.
  3. Nhập lý do, bấm Mở lại.
- **Kết quả mong đợi:** Hộp thoại "Mở lại công việc đã hoàn thành" hiện ra. Chưa có lý do thì báo "Nhập lý do mở lại." Có lý do thì thẻ về Đang làm.

| Kết quả thực tế | Đạt / Không đạt | Người thực hiện | Ngày giờ |
|---|---|---|---|
| | | | |

## UAT-KB-11. Hoàn tác và đổi thứ tự

- **Vai trò:** Quản lý phụ trách
- **Dữ liệu chuẩn bị:** Cột Tồn đọng có ít nhất 3 thẻ.
- **Các bước:**
  1. Kéo một thẻ sang Cần làm, bấm Hoàn tác trong thông báo.
  2. Kéo thẻ đầu cột Tồn đọng xuống dưới một thẻ khác.
  3. Tải lại trang.
- **Kết quả mong đợi:** Bấm Hoàn tác thì thẻ về Tồn đọng. Thứ tự mới trong cột vẫn giữ sau khi tải lại.

| Kết quả thực tế | Đạt / Không đạt | Người thực hiện | Ngày giờ |
|---|---|---|---|
| | | | |

## UAT-KB-12. CEO chỉ xem

- **Vai trò:** CEO, Quản lý phụ trách
- **Dữ liệu chuẩn bị:** Dự án có thẻ ở nhiều cột. CEO và Quản lý mở cùng bảng.
- **Các bước:**
  1. CEO thử kéo một thẻ.
  2. CEO bấm vào thẻ.
  3. Quản lý kéo một thẻ sang cột khác, CEO quan sát.
- **Kết quả mong đợi:** CEO không kéo được thẻ, mở được chi tiết, và thấy thẻ Quản lý vừa kéo đổi cột mà không cần tải lại trang.

| Kết quả thực tế | Đạt / Không đạt | Người thực hiện | Ngày giờ |
|---|---|---|---|
| | | | |

## Tổng kết

| Số kịch bản đạt | Số kịch bản không đạt | Người xác nhận | Ngày |
|---|---|---|---|
| | | | |
