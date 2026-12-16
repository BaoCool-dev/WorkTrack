---
title: Validation thao tác cho Manager, Member, CEO
date: 2026-12-16
tool: Claude Code
model: 
surface: terminal (tự chạy role-run.sh)
type: code
scope: CF-03..CF-12
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
<!-- 1–2 câu: định làm gì, gắn mã yêu cầu nào -->
Vòng R0 (chỉ rà, chưa sửa code): rà validation và hộp xác nhận của Manager, Member, CEO theo các nguyên tắc V1–V5 chốt ngày 16/12. Kết quả là bảng việc cho các vòng r1–r4 (CF-03..CF-12).

## Prompt đã dùng
<!-- Dán NGUYÊN VĂN prompt chính (lấy từ: python3 scripts/ai-log/ai_log.py prompts --since-last-ai-commit).
     Mỗi prompt một dòng bắt đầu bằng ">". Dài quá thì rút gọn và ghi [rút gọn]. Không dán secret. -->
> Vòng R0, chế độ tự chạy: chỉ RÀ, không sửa code sản phẩm. Phần A: liệt kê mọi thao tác CRUD của Manager/Member/CEO. Phần B: rà các trường (chữ, số, ngày giờ, bấm hai lần, dữ liệu cũ, dự án đã đóng, việc đã Done, việc của người khác) và xếp AUTO/HOI. Phần C: kiểm lại 7 mục giảng viên yêu cầu. Ghi kết quả vào docs/review/kiem-tra/audit-validation-role-khac.md theo bảng 9 cột, chia vòng r1–r4, tối đa 20 AUTO mỗi vòng, kèm mục "Cần anh quyết" và "Kiểm tra tay tối nay". Mỗi dòng có file:dòng làm chứng cứ, không bịa. [rút gọn]

## Nội dung AI tạo ra
<!-- Liệt kê theo file/phần: AI viết gì. Có thể kèm git diff --stat của commit AI. -->
Vòng R0 — `docs/review/kiem-tra/audit-validation-role-khac.md` (viết lại, giữ hai dòng Admin cũ trong "Cần anh quyết"):
- Manager:
  - r1, 15 mục AUTO:
    - thêm NFC cho tên dự án, cột, công việc;
    - API thành viên trả số việc;
    - bổ sung câu lỗi V3 cho 12 mã.
  - r2, 12 mục AUTO:
    - sửa câu `removeHint` đang nói ngược backend, và khóa nút gỡ thành viên;
    - khóa thao tác khi dự án đã đóng;
    - chuẩn hóa tên ở form;
    - thêm useDiscardGuard cho 6 hộp thoại, chuyển hook lên shared;
    - hiện "Quá hạn N ngày" ở TaskTable.
- Member, r3, 9 mục AUTO:
  - thêm `min` ngày ở LogTimeDialog;
  - báo trước khi log đã khóa sau 24 giờ;
  - V5 cho hai hộp thoại;
  - câu lỗi cho 5 mã.
- CEO, r4: chỉ có các dòng đạt.
- "Cần anh quyết" có thêm H1–H8:
  - tổng log/ngày;
  - hạn đã qua;
  - hạn con/cha/dự án;
  - luật trạng thái dự án;
  - sửa cấu hình khi dự án đã đóng;
  - log, nghiệm thu khi dự án đã đóng;
  - hỏi lại khi hoàn thành/hủy;
  - sửa bình luận/log.
- Phần C: kết luận 7 mục; mục 5 mới đạt một phần.
- Mục "Kiểm tra tay": sidebar của 3 vai trò, và Kanban/chi tiết dự án ở 1024px.

## Phần tôi đã sửa / hoàn thiện
[NGƯỜI DÙNG ĐIỀN]
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| R0: grep đường dẫn `application/user` và `shared/ui/AppShell`, hai đường dẫn này không tồn tại | Đoán cấu trúc thư mục thay vì tra trước | Grep không trả kết quả | Tra lại bằng Glob. Đường dẫn đúng là `application/account` và `app/layout/menu.ts` |
| R0: lệnh Bash ghép `cd … && ls` bị chặn quyền | Phiên tự chạy chỉ cho lệnh đơn | Hệ thống từ chối | Chuyển sang Glob/Grep/Read |

## Kiểm chứng
<!-- Lệnh đã chạy và kết quả thật: make lint, make test, test nào, kiểm thử tay luồng nào. -->
- R0 chỉ rà, không sửa code sản phẩm, nên chưa chạy test; script sẽ chạy toàn bộ sau phiên.
- Mỗi dòng trong file audit đều dựa trên Grep/Read thật ở file:dòng đã ghi.
- Mục `removeHint` nói ngược backend đã được đối chiếu ở cả hai phía: `messages.ts:490` và `project_repo.go:220-230`.
