---
title: Nhận diện thương hiệu (logo), phân trang thẻ Kanban, rà N+1 và bảo mật
date: 2026-12-07
tool: Claude (claude.ai, kết nối máy)
model: claude-opus-5-5
surface: claude.ai
type: code
scope: S01 (màn đăng nhập 4.3.11.1), S05 Kanban, YCPCN bảo mật
---

## Mục tiêu
Người dùng tự thiết kế bộ logo (thư mục WorkTrack_Logo: logo đầy đủ, biểu tượng nền sáng/tối, một màu, favicon, app icon) và yêu cầu:
1. Màn đăng nhập chia đôi: một bên biểu tượng, một bên biểu mẫu; đặt biểu tượng ở các chỗ đặc trưng của app.
2. Giải thích tác dụng của "Trang của tôi" (có ở mọi vai trò).
3. Kiểm tra lỗi N+1 query.
4. Phân trang khi có nhiều công việc trên giao diện.
5. Kiểm tra SQLi, XSS, CSRF, DDoS, Phishing.

## Prompt đã dùng
> Tôi vừa thêm một sơ sơ thiết kế về logo, biểu tượng của web tôi. Tôi muốn một bên là biểu tượng trưng của web tôi, rồi một bên là form đăng nhập cho chuyên nghiệp và một số nơi biểu tượng để đặc thù app của tôi. Thứ 2 là có một trang là đang hoạt động ở tất cả vai trò rốt cuộc tác dụng của trang đó để làm gì. Tôi cần biết hệ thống đang có lỗi N+1 query không. Thứ 3 là phần thêm công việc lúc nhiều việc trên giao diện chưa có paging. Thứ 5 kiểm tra thử có bị tấn công bảo mật bằng SQLi, XSS, CSRF, DDoS và Phishing không.

## Nội dung AI tạo ra
- `public/brand/` (biểu tượng nền sáng/tối, app icon — chép nguyên từ thiết kế của người dùng), `public/favicon.svg` thay bằng favicon mới; `index.html` thêm apple-touch-icon, theme-color, description.
- `shared/ui/BrandMark.tsx`: hiện biểu tượng bằng `<img>` (tránh trùng id `<mask>` khi nhúng SVG nhiều lần).
- `AuthCard.tsx`: bố cục chia đôi theo mục 4.3.11.1 của báo cáo — nửa trái nền navy của logo, biểu tượng lớn, chữ WORKTRACK, dòng định vị, 3 điểm nổi bật; nửa phải biểu mẫu. Dưới 1024px ẩn nửa trái. Áp dụng chung cho Đăng nhập và Kích hoạt.
- `Sidebar.tsx`: thay icon đồng hồ bằng biểu tượng WorkTrack.
- `theme.css`: thêm 4 token `brand-*` lấy từ màu logo, chỉ dùng cho khối nhận diện.
- Kanban: mỗi cột hiện 20 thẻ đầu, nút "Xem thêm 20 thẻ (còn N)" và "Thu gọn" (`KanbanBoard.tsx`, `boardState.ts` thêm `CARDS_PER_PAGE`, `BOARD_MAX_TASKS`). Dữ liệu vẫn tải một lần; chỉ giới hạn số thẻ vẽ ra. Khi bảng chạm giới hạn an toàn 500 việc của backend, hiện dải thông báo thay vì im lặng thiếu thẻ. Test mới trong `KanbanBoard.test.tsx` (25 thẻ → 20, xem thêm, thu gọn).
- Bảo mật: `deploy/Caddyfile` thêm Content-Security-Policy, X-Frame-Options, Permissions-Policy, Cross-Origin-Opener-Policy. `docs/review/14-kiem-tra-bao-mat.md`: kết quả rà 5 loại tấn công kèm căn cứ trong code và lệnh tự kiểm chứng trên bản deploy.
- `scripts/audit-night.sh`: kiểm tra qua đêm theo yêu cầu "viết script để agent tự chạy các phần kiểm tra, viết doc mai tôi đọc". Phần 1 không AI (test thật, quét N+1, phân trang, bảo mật tĩnh, npm audit/govulncheck), phần 2 gọi vào web đã deploy (header, SQLi, body 2 MB, API không token, giới hạn tần suất), phần 3 `claude -p` chỉ được đọc code và ghi `docs/audit/` + bảng kết quả ở `docs/review/14`. Tự chờ khi hết giới hạn sử dụng.
- Màn đăng nhập chỉnh 3 lần theo góp ý trực tiếp của người dùng sau khi xem ảnh: chia đôi từ 640px → mềm hơn (vầng sáng, thẻ điểm nổi bật có icon) → gộp hai nửa thành một thẻ giữa trang ("hai layout rời rạc").
- "Trang của tôi" (S03) làm lại theo vai trò, theo góp ý "nên hiện thời gian hoặc số lượng công việc hiện tại": lời chào theo buổi, ngày giờ cập nhật mỗi 30 giây; Member/Manager có 4 ô số (Chưa làm/Đang làm/Đã xong/Giờ tuần này) và 5 việc đang làm kèm hạn, đánh dấu quá hạn; CEO có tổng quan công ty (dự án đang chạy, việc đang làm, quá hạn, tỷ lệ đúng hạn); Admin/CEO có số nhân sự và tài khoản chờ kích hoạt; Manager/CEO có 5 dự án gần nhất kèm lối vào bảng Kanban. Bỏ ô "Trạng thái hệ thống". Chỉ dùng API sẵn có (`features/home/`, test `HomeView.test.tsx`). Sidebar đổi "Dashboard toàn công ty" thành "Dashboard" (người dùng: "không cần chữ phía sau").
- Trang của tôi bản 2 theo góp ý "đơn điệu, muốn người dùng có tâm trạng sử dụng hơn": dải chào nền navy cùng ngôn ngữ với màn đăng nhập (lời chào theo buổi, ngày giờ, "Mẹo hôm nay" theo vai trò đổi mỗi ngày), khối "Bắt đầu nhanh" với lối tắt theo vai trò, Admin/CEO thêm ô Đang hoạt động và Phòng ban.
- Quản trị tách từng danh mục thành mục sidebar riêng (Nhân sự, Phòng ban, Chức danh, Kỹ năng, Nhãn, Cấu hình) theo quyết định của người dùng: "tách riêng ra để dễ kiểm soát công việc của người dùng, thiết kế thì chỉnh lại được theo tính thực tế". AI đã nêu xung đột với mục 4.3.1 (tối đa 7 mục, CEO thành 9) và Bảng 4.40 (S16/S17); người dùng chọn tách và sẽ sửa báo cáo. Đường dẫn cũ `/admin/users?tab=…` tự chuyển sang `/admin/<mục>`.
- `scripts/seed-demo.sql` + `make seed-demo` theo yêu cầu "làm giàu data mock để test local": 26 nhân sự (4 Manager, 18 Member, 3 chờ kích hoạt, 1 đã khóa, 1 tên rất dài), 13 dự án đủ 5 trạng thái (danh sách dự án 2 trang), dự án lớn 120 việc (~59 ở Done để thử "Xem thêm"), việc con, log giờ có việc vượt định mức, nghiệm thu có bị trả lại, bình luận, 35 thông báo cho member@. Chạy lại được (xóa demo cũ trước). AI đã chạy thử trên PostgreSQL 16 với đủ 11 migration, chạy 2 lần liên tiếp, và qua 26 phép kiểm toàn vẹn của `docs/review/sql/kiem-tra-toan-ven.sql`.
- Kanban bỏ cuộn riêng trong cột, cột cao bằng nhau, tên thẻ 2 dòng (góp ý "nhìn gò bó").
- Rà N+1: không có truy vấn đọc trong vòng lặp; nhãn của danh sách công việc và kỹ năng của danh sách nhân sự đều nạp gom bằng `= ANY($ids)`. Các vòng lặp ghi (tạo 5 cột mặc định, ghi lại luật chuyển, đổi thứ tự cột) có số phần tử bị chặn trên (≤ 8 cột) nên không phải vấn đề.

## Phần tôi đã sửa / hoàn thiện
**Các lần tự sửa (tự ghi từ commit Human-Edit):**
<!-- human-edits:start -->
- 07/12/2026 `63ac5cf` — **chore(deps): nâng grpc v1.82.1 → v1.83.1 (GO-2026-6348)**
  Người dùng tự chạy go get google.golang.org/grpc@v1.83.1 && go mod tidy
  theo việc P1 trong docs/audit/2026-12-07-bao-cao-kiem-tra.md. Kéo theo
  các gói phụ thuộc gián tiếp của SDK Google (auth, s2a, gax, genproto).
  File: backend/go.mod, backend/go.sum · 2 files changed, 18 insertions(+), 106 deletions(-)
<!-- human-edits:end -->

<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI

| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Bản đầu màn đăng nhập chỉ chia đôi từ 1024px, cửa sổ trình duyệt của người dùng hẹp hơn nên chỉ thấy biểu mẫu | AI chọn mốc theo màn hình 1440px trong thiết kế, không tính cửa sổ thu nhỏ | Người dùng gửi ảnh chụp | Hạ mốc xuống 640px, sau đó đổi sang một thẻ giữa trang |
| Script kiểm tra: chuỗi `\u0027` trong lệnh curl bị chuyển thành dấu nháy đơn thật, làm lệch dấu nháy của bash | Viết chuỗi thoát qua lớp công cụ trung gian | `bash -n` báo lỗi cú pháp | Đổi sang chuỗi trong nháy kép |
| AI tự dùng gradient, kính mờ, bo 16–24px, đổ bóng và cỡ chữ 28–34px ở màn đăng nhập và dải chào trang chủ, trái `docs/design/design-system.md` §3 (CẤM gradient, glassmorphism; bo tối đa 6px; bóng chỉ cho modal; "thấy cần đổi → hỏi người dùng") | AI chạy theo góp ý "hơi cứng", "đơn điệu" mà không đối chiếu design system | Người dùng hỏi "sao nó đụng quy tắc màu gradient" | Người dùng chọn sửa cho đúng quy tắc: màu phẳng theo token, bo 6, không bóng, chữ theo thang 3 cỡ; cập nhật design-system.md cho logo mới và 4 token thương hiệu |
| Ở lượt trước AI đề xuất "thêm cơ chế thử lại khi Gemini trả 503" như thể chưa có | AI đề xuất trước khi đọc `application/ai/service.go` | Khi rà N+1 đọc thấy `maxAttempts = 2` | Ghi rõ: đã có thử lại nhưng chỉ cho lỗi đầu ra sai định dạng, chưa áp dụng cho 503/429 |

## Kiểm chứng
- `tsc --noEmit`, `eslint`, `prettier --check` sạch cho các file đã sửa.
- **Chưa** chạy được lệnh kiểm chứng bảo mật trên bản deploy (máy ảo của AI không truy cập được tên miền sslip.io) — người dùng chạy theo `docs/review/14-kiem-tra-bao-mat.md` và điền bảng kết quả. CSP mới cần kiểm trên trình duyệt: Console không được có lỗi "Refused to …".
- **Chưa** chạy `vitest` và chưa xem giao diện thật (máy ảo không chạy được Vite) — người dùng chạy `npm run dev`, xem /login ở màn rộng và hẹp.
