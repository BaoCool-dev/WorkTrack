---
title: Rà soát backend trước khi chốt: tìm lỗi, chứng minh bằng test đỏ, tổng hợp
date: 2026-12-19
tool: Claude Code
model: claude-opus-5-5
surface: terminal
type: review
scope: CF-01..CF-12
---

## Mục tiêu
Rà toàn bộ backend trước khi chốt (hạn 31/12): tìm lỗi theo 6 miền, chứng minh lỗi mức Cao bằng test đỏ trong worktree riêng, tổng hợp để người dùng chọn lỗi cần sửa. Không sửa code.

## Prompt đã dùng
> # Prompt rà backend trước khi chốt — dán vào Claude Code ở terminal (từ thư mục gốc repo)
> Chạy lần lượt Prompt 1 → 2 → 3. […] Rà backend WorkTrack trước khi CHỐT (hạn 31/12). Sau đợt này backend chỉ sửa khi có lỗi Nghiêm trọng/Cao đã chứng minh bằng test đỏ. [rút gọn]
> Không sửa: DUAN-2 chọn (a), giữ nguyên, ghi vào hạn chế trong docs/decisions.md. GIO-3: Dashboard VẪN tính quá hạn cho dự án đã hủy/hoàn thành, giữ nguyên, ghi quyết định vào docs/decisions.md.

## Nội dung AI tạo ra
- `docs/review/chot-be/20261219-2328/`: `may.md` (kết quả vet, test, race, tích hợp, govulncheck); 6 file phát hiện theo miền do 6 subagent chỉ đọc viết; 6 file `*-xac-minh.md`; `tong-hop.md`.
- Test đỏ trong worktree tạm `.ai-log/chot-be/20261219-2328/wt` (không commit): DUAN-1, DUAN-2, KANBAN-2, TBAI-1, VANHANH-1.
- `docs/decisions.md` mục A: ghi 2 quyết định DUAN-2 và GIO-3 của người dùng.

## Phần tôi đã sửa / hoàn thiện
Các quyết định tôi đã chốt với Claude (ghi theo yêu cầu của tôi):
- DUAN-2: chọn giữ nguyên (thành viên đã có việc Done thì không gỡ khỏi dự án được), ghi là hạn chế.
- GIO-3: chọn giữ nguyên, Dashboard vẫn tính quá hạn cho dự án đã hủy hoặc hoàn thành.
- Tôi không tự sửa tay dòng code nào. Khi có lỗi, tôi nêu ý tưởng để Claude sửa và chạy lại, đọc kết quả test thấy ổn mới chốt. Tôi đã đọc hết diff.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Test TBAI-1 lần đầu đỏ vì dựng kịch bản sai, không phải vì lỗi cần chứng minh | Tài khoản Manager mới còn `pending` nên không nhận bàn giao dự án được | Đọc thông báo lỗi của test thay vì chỉ nhìn ĐỎ/XANH | Kích hoạt tài khoản trong phần dựng dữ liệu rồi chạy lại |
| Subagent xếp TBAI-1 mức Cao | Chưa cân điều kiện xảy ra hẹp và quyết định có sẵn về thông báo cũ | Vòng xác minh độc lập | Hạ xuống Trung bình, ghi lý do |
| Hai subagent báo cùng một lỗi thành hai mã (KANBAN-1, DUAN-1) | Hai miền chồng nhau | Đối chiếu khi tổng hợp | Gộp, chỉ đếm một lần |

## Kiểm chứng
- 19/12: `go vet`, `go test ./...`, `go test -race ./...`, `go test -tags=integration ./...` đều đạt trên commit `09a2472`.
- `govulncheck`: 7 lỗ hổng có đường gọi tới (chi tiết trong `may.md`), chưa xử lý.
- 15 mục mức Trung bình mới qua đọc code, chưa xác minh bằng test.
