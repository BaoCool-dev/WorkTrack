---
title: chu the kanban tra lai
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-04, CF-10, CF-11, UC05
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
<!-- 1–2 câu: định làm gì, gắn mã yêu cầu nào -->
Sửa hai lỗi nhẹ (số 3 và 4) trong báo cáo rà soát trước deploy: chữ "Quá hạn N ngày" bị cắt trên thẻ Kanban ở 1366×768 [CF-04][UC05], và thẻ "Tỷ lệ bị trả lại" ghi sai đơn vị [CF-10][CF-11].

## Prompt đã dùng
<!-- Dán NGUYÊN VĂN prompt chính (lấy từ: python3 scripts/ai-log/ai_log.py prompts --since-last-ai-commit).
     Mỗi prompt một dòng bắt đầu bằng ">". Dài quá thì rút gọn và ghi [rút gọn]. Không dán secret. -->
> Trên nhánh fix/chot-ui, đọc docs/review/ra-soat-truoc-deploy.md. Không sửa backend, không push, không merge, không deploy, không in key.
> 1. Sửa lỗi 3: chữ "Quá hạn N ngày" trên thẻ Kanban không bị cắt ở 1366×768. Sửa nhỏ nhất, giữ bố cục.
> 2. Sửa lỗi 4: thẻ "Tỷ lệ bị trả lại" ghi đúng đơn vị mà con số đang đếm (công việc). Rà cả nội dung hướng dẫn "?" xem có câu nào ghi sai tương tự.
> 3. Chạy lint, typecheck, format:check, build, npm test. Mở trình duyệt chụp lại hai chỗ vừa sửa và tự xem ảnh. Ghi nhật ký AI, để trống phần của tôi, rồi commit.
> 4. Chỉ đọc báo cáo và log đã có: 3 lần Gemini từ chối là mã lỗi gì (429, 503 hay do key giả cố ý), model nào, cách nhau bao lâu? Không gọi thêm Gemini.

## Nội dung AI tạo ra
<!-- Liệt kê theo file/phần: AI viết gì. Có thể kèm git diff --stat của commit AI. -->
- `frontend/src/features/kanban/components/TaskCard.tsx`: giờ · việc con · quá hạn gom vào một nhóm được xuống dòng; người nhận giữ nguyên bên phải. Bỏ dấu "·" trước "Quá hạn".
- `frontend/src/shared/lib/messages.ts`: "56/199 lần nghiệm thu" → "56/199 công việc đã qua nghiệm thu". Đã rà nội dung hướng dẫn "?" và "Chỉ trên màn hình" của Kanban, Báo cáo, Dashboard: không có câu nào ghi sai đơn vị tương tự.
- Test: `TaskCard.test.tsx` thêm kiểm tra chữ quá hạn không bị cắt; `SummaryCards.test.tsx` thêm 1 test đơn vị của tỷ lệ bị trả lại.

## Phần tôi đã sửa / hoàn thiện
Sau khi đọc báo cáo rà soát, tôi duyệt sửa lỗi 3 và lỗi 4, để lỗi 2 lại vì phải sửa backend. Phần code do AI viết.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Bản sửa đầu cho cả hàng xuống dòng: chữ hiện đủ nhưng ảnh đại diện bị đẩy xuống một dòng riêng, dấu "·" đứng một mình ở đầu dòng | Đặt `flex-wrap` ở hàng ngoài, gồm cả người nhận | Tự xem ảnh chụp 1366×768 | Chỉ nhóm chữ bên trái được xuống dòng, bỏ dấu "·" |

## Kiểm chứng
<!-- Lệnh đã chạy và kết quả thật: make lint, make test, test nào, kiểm thử tay luồng nào. -->
- `npm run lint`, `typecheck`, `format:check`, `build`: đạt. `npm test`: 55 file, 672/672 đạt. Không chạy test backend vì không sửa backend.
- Chrome thật, vai trò CEO, dữ liệu mẫu, dự án có 22 thẻ quá hạn. Ở 1366×768: trước khi sửa 21/22 thẻ bị cắt, sau khi sửa 0/22. Ở 1920×1080: trước 2/22, sau 0/22. Không cuộn ngang.
- Dashboard công ty hiện "57/200 công việc đã qua nghiệm thu"; đã tự xem ảnh ở 1366×768.
