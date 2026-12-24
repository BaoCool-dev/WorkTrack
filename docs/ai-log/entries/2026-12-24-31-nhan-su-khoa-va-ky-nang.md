---
title: màn Nhân sự: giải thích mục Khóa, gắn kỹ năng ngay khi tạo
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-02, UC02
---

## Mục tiêu
Sửa L3 và một chỗ lúng túng ở bảng SUS: tài khoản Chờ kích hoạt không có mục Khóa và không nói vì sao; gắn kỹ năng phải tìm trong menu ba chấm [CF-02].

## Prompt đã dùng
> Đọc ~/Downloads/prompt-sua-dot-cuoi.md và làm đúng theo đó, đủ 8 phần. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt) [rút gọn]:
> PHẦN 6. 11 điểm mức Thấp trong báo cáo HTML, sửa hết, gồm cả chỗ dễ lúng túng ở bảng SUS. Gộp các điểm cùng một màn vào một commit. [rút gọn] Tài khoản Chờ kích hoạt không khóa được thì giải thích vì sao.

## Nội dung AI tạo ra
- `ActionMenu.tsx`: mục có `disabledReason` hiện mờ, không bấm được, lý do ghi ngay dưới.
- `UsersPanel.tsx`: tài khoản Chờ kích hoạt có mục Khóa kèm lý do. Quy tắc khóa giữ nguyên.
- `UserFormDialog.tsx`: thêm nút "Tạo và gắn kỹ năng", tạo xong mở thẳng hồ sơ kỹ năng.
- 2 ca test mới; ca `menu của tài khoản pending` đổi danh sách mong đợi vì mục Khóa giờ có hiện.

## Phần tôi đã sửa / hoàn thiện
Lỗi do AI tìm ra khi rà soát, theo yêu cầu rà soát của tôi. Tôi duyệt kế hoạch sửa. Phần code do AI viết.

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Sửa test pending nhưng quên import `messages`, lần chạy đầu cả file không được tính mà tổng vẫn báo đạt | Chỉ đọc dòng tổng số test | `tsc` báo lỗi | Thêm import, chạy lại cả thư mục |

## Kiểm chứng
- 2 ca mới đỏ trước, xanh sau. Test `features/admin` đạt hết, `tsc`, `eslint` sạch.
