---
title: nhan du an giao dien
date: 2026-12-12
tool: Claude Code
model: claude-opus-5-5
surface: terminal
type: code
scope: CF-06
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Làm giao diện cho nhãn riêng theo dự án (backend đã có ở commit deb9ee0) [CF-06]. Trang cấu hình dự án có thêm phần quản lý nhãn riêng (tạo, sửa, xóa), chỉ Manager phụ trách dự án thấy. Ô chọn nhãn của công việc chia 2 nhóm "Nhãn chung" và "Nhãn dự án".

## Prompt đã dùng
> Làm theo quyết định tôi chốt trong docs/decisions.md ngày 2026-12-12. [rút gọn] Backend nhãn theo dự án đã xong (commit deb9ee0). Giờ làm frontend:
> - Trong cấu hình dự án thêm phần quản lý nhãn riêng (tạo/sửa/xóa), chỉ Manager phụ trách dự án thấy.
> - Ô chọn nhãn của công việc hiện cả nhãn chung và nhãn riêng của dự án, chia thành 2 nhóm "Nhãn chung" và "Nhãn dự án".
> - Dùng component có sẵn. Thêm test Vitest + RTL + MSW.
> Chạy npm test và npm run lint trong frontend. Commit phần bạn làm kèm nhật ký AI theo skill ai-usage-log (trailer AI-Assisted và AI-Log). [rút gọn]

> Tiếp tục việc đang dở (git status --short). Không đọc file quá 120 dòng một lần. Viết test Vitest + RTL + MSW cho ProjectLabelsPanel và ô chọn nhãn 2 nhóm. Chạy "cd frontend && npx vitest run src/features/tasks 2>&1 | tail -30", sửa đến khi qua; cuối cùng "npm test -- --run 2>&1 | tail -15" và "npm run lint 2>&1 | tail -15". [rút gọn]

(Việc bị tràn ngữ cảnh nên phải chia qua nhiều phiên: 5e9495cd, 7ac71a71, 87703ff0, 3a0d107a. Các prompt "tiếp tục" có cùng nội dung, chỉ thêm ràng buộc đọc file ngắn.)

## Nội dung AI tạo ra
- `features/tasks/api/tasksApi.ts`, `api/queries.ts`: các hàm và hook cho nhãn của dự án: `useProjectLabels`, tạo, sửa và xóa nhãn riêng (`/projects/:id/labels`), query key `taskKeys.projectLabels`.
- `features/tasks/model/types.ts`: `Label` có thêm `scope` (`company` | `project`), `projectId` và `taskCount`.
- `components/ProjectLabelsPanel.tsx` (mới): bảng nhãn riêng của dự án, có dialog tạo/đổi tên, đủ trạng thái tải, rỗng và lỗi.
- `components/DeleteLabelDialog.tsx` (mới): xác nhận xóa; nhãn đang gắn vào công việc thì chặn xóa.
- `projects/components/ProjectDetail.tsx`, `pages/ProjectDetailPage.tsx`: tab "Nhãn" chỉ hiện khi người xem là Manager phụ trách dự án.
- `components/TaskFormDialog.tsx`, `LabelsPanel.tsx`: ô chọn nhãn lấy nhãn khả dụng của dự án và chia thành 2 nhóm (`role="group"`), là "Nhãn chung" và "Nhãn dự án".
- `components/ProjectTasksPanel.tsx`: bộ lọc nhãn chuyển sang `useProjectLabels`.
- `shared/lib/messages.ts`: câu chữ tiếng Việt cho phần nhãn dự án.
- Test: `ProjectLabelsPanel.test.tsx` (mới, 9 test), gồm hiện tab theo vai trò, rỗng, lỗi, POST có cắt khoảng trắng, tên trống, PATCH, chặn xóa và DELETE. `ProjectTasksPanel.test.tsx` thêm 3 test: ô chọn 2 nhóm, không có nhãn dự án thì không có nhóm, lọc theo nhãn riêng. `test-data.ts` thêm `OWN_LABELS`, `PROJECT_LABELS`.

## Phần tôi đã sửa / hoàn thiện
**Các lần tự sửa (tự ghi từ commit Human-Edit):**
<!-- human-edits:start -->
- 12/12/2026 `04483b9` — **docs(ai-log): duyệt giao diện nhãn theo dự án**
  File: (không đổi mã)
<!-- human-edits:end -->

(Câu chữ do Claude soạn theo quyết định tôi chốt ngày 2026-12-12 trong docs/decisions.md; tôi đã đọc và duyệt.) Tôi quyết định nhãn riêng chỉ do Manager phụ trách dự án quản lý, và khi chọn nhãn phải thấy rõ đâu là nhãn chung, đâu là nhãn của dự án.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Bộ lọc nhãn ở tab Công việc vẫn gọi `useLabels()`, tức chỉ có nhãn chung, nên không lọc được theo nhãn riêng của dự án | Khi làm ô chọn 2 nhóm, Claude chỉ đổi nguồn nhãn trong form và quên chỗ dùng thứ hai là bộ lọc | Test "lọc theo nhãn riêng" đỏ: endpoint nhãn chung chưa được mock và không có tùy chọn VNPay | Đổi sang `useProjectLabels(project.id)` |
| Phiên làm việc bị tràn ngữ cảnh nhiều lần (đọc nguyên file lớn), phải chia thành 4 phiên | Claude đọc cả file dài như design-system và messages.ts thay vì grep | Phiên bị cắt giữa chừng | Người dùng thêm ràng buộc: chỉ đọc ≤120 dòng một lần, messages.ts chỉ grep |

## Kiểm chứng
- `cd frontend && npx vitest run src/features/tasks`: 11 file, 169 test đều qua.
- `npm test -- --run`: 37 file, 401 test đều qua.
- `npm run lint` (eslint): không có lỗi.
