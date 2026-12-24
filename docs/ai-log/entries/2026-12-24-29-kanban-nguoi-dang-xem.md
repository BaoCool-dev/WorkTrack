---
title: bảng Kanban: tên người đang xem, ảnh đại diện, bề ngang cột
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-04, UC05
---

## Mục tiêu
Sửa ba điểm mức Thấp ở bảng Kanban: CEO hiện thành Người ngoài dự án (L1), ảnh đại diện chồng nhau (L5), 5 cột không trải hết màn 1920 (L11) [CF-04].

## Prompt đã dùng
> Đọc ~/Downloads/prompt-sua-dot-cuoi.md và làm đúng theo đó, đủ 8 phần. Đây là plan tôi đã duyệt.

Phần của plan (kế hoạch đã duyệt) [rút gọn]:
> PHẦN 6. 11 điểm mức Thấp trong báo cáo HTML, sửa hết, gồm cả chỗ dễ lúng túng ở bảng SUS. Gộp các điểm cùng một màn vào một commit. [rút gọn] Người ngoài danh sách thành viên trên bảng hiện đúng tên nếu có dữ liệu.

## Nội dung AI tạo ra
- Backend: `realtime/hub.go` gửi kèm họ tên trong sự kiện `presence`; `ws_handler.go` đọc họ tên lúc mở kênh, lỗi đọc tên không chặn kênh.
- Frontend: `useProjectSocket.ts` giữ tên máy chủ gửi, `KanbanBoard.tsx` dùng khi không có trong danh sách thành viên.
- `BoardToolbar.tsx`: ảnh đại diện đặt cạnh nhau, cách 4px, không chồng.
- `KanbanColumn.tsx`: bỏ bề ngang tối đa của cột.
- Test: `TestHub_PresenceCarriesNames`, `TestWS_PassesViewerNameToHub_CF04`, 2 ca giao diện; sửa lời gọi `Join` trong test cũ theo chữ ký mới.

## Phần tôi đã sửa / hoàn thiện
Lỗi do AI tìm ra khi rà soát, theo yêu cầu rà soát của tôi. Tôi duyệt kế hoạch sửa. Phần code do AI viết.

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Bản sửa 24/12 trước đó (AI viết) chỉ đổi chữ CG thành hình người, chưa hiện được tên CEO với Manager và Member | Sự kiện chỉ có id, giao diện không có nơi tra tên | Thử trên Chrome 24/12 | Gửi tên từ máy chủ |

## Kiểm chứng
- 2 ca giao diện đỏ trước, xanh sau. `go vet`, golangci-lint 0 lỗi, test httpapi, realtime, cmd đạt.
