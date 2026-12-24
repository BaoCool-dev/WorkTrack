---
title: o chon chu ky du chu
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-11, CF-13
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Ô chọn chu kỳ ở Báo cáo hiệu suất hiện đủ trạng thái ở 1366×768 [CF-11][CF-13].

## Prompt đã dùng
> Đọc docs/review/ke-hoach-sua-giao-dien.md và làm đúng theo đó, đủ 13 phần, chế độ tự chạy. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt): Phần 11. Ô chọn chu kỳ ở Báo cáo hiệu suất.

## Nội dung AI tạo ra
- `ProjectReport.tsx`: nới ô từ 364px lên 420px khi đang chọn một chu kỳ.
- `Select.tsx`: thêm `valueDisplay`, lớp chữ vẽ đè lên ô khi đóng; bàn phím, trình đọc màn hình và danh sách mở ra vẫn là `<select>` thật.
- `SprintSelect.tsx`: tên chu kỳ dài thì chỉ phần tên bị cắt "…", ngày và trạng thái luôn hiện đủ.
- `ProjectReport.test.tsx`: 1 ca tên dài.

## Phần tôi đã sửa / hoàn thiện
Lỗi do AI tìm ra khi rà soát, theo yêu cầu rà soát của tôi. Tôi duyệt kế hoạch sửa. Phần code do AI viết.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Nới ô lên 420px ở mọi trường hợp làm nút "Xóa bộ lọc ngày" rớt xuống 2 dòng khi chọn "Toàn dự án" ở 1366×768 | Chỉ kiểm tràn ngang, không kiểm nút bị xuống dòng | Tự xem ảnh chụp | Chỉ nới khi đang chọn một chu kỳ; "Toàn dự án" giữ 364px như cũ |

## Kiểm chứng
- `vitest run` cho reports, projects, shared, home: 175/175. `tsc`, `eslint` đạt.
- Chrome thật, Manager, 1366×768 và 1920×1080: "Thử sau deploy · 20/12 – 31/12/2026 · Đang chạy" hiện đủ; tên 64 ký tự chỉ cắt phần tên. Chọn "Toàn dự án" thì ô chu kỳ và bộ lọc ngày vẫn nằm một hàng, nút "Xóa bộ lọc ngày" một dòng, không tràn ngang.
- Chưa kiểm: danh sách mở ra trên Windows và chế độ tương phản cao (máy này là macOS).
