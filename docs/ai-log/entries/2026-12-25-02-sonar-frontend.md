---
title: sửa các issue SonarQube ở frontend
date: 2026-12-25
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-04, CF-06, CF-09
---

## Mục tiêu
Xử lý 6 issue frontend do SonarQube báo trên commit 8d80f0b mà không đổi hành vi, rồi quét lại để so trước và sau.

## Prompt đã dùng
> Tôi duyệt sửa đúng 6 issue ở frontend, trong MỘT PR. Không sửa gì khác, không tách hàm dài, không đụng backend. [...] Thêm test cho taskConflict: cùng bộ nhãn, khác thứ tự thì không coi là xung đột. [...] 5. shared/ui/charts/GroupedBarChart.tsx:117 (Bug Minor, có click nhưng thiếu bàn phím): đọc trước. Sửa nhỏ và không đổi giao diện thì sửa, kèm test bàn phím. Không thì để lại và nói lý do. [...] Đọc mã trước khi sửa; đoạn nào ở trên không khớp mã thật thì dừng và báo tôi. [...] KHÔNG merge. [rút gọn]

## Nội dung AI tạo ra
Các đoạn sửa ở mục 1 đến 4 do người dùng ghi sẵn trong prompt, AI đối chiếu với mã thật rồi áp dụng. Đường dẫn tính từ `frontend/src/`.
- `features/auth/model/session.ts` (S3516): `.catch` còn một `return null`.
- `features/projects/components/TransitionsPanel.tsx`, `features/tasks/model/taskConflict.ts` (S2871): `sort` có hàm so sánh.
- `features/tasks/model/review.ts` (S6959): `reduce` có giá trị đầu.
- `features/auth/model/loginMark.ts` (S2245): `crypto.getRandomValues` thay `Math.random`.
- `features/tasks/model/taskConflict.test.ts`: thêm ca cùng bộ nhãn, khác thứ tự.
- `shared/ui/charts/GroupedBarChart.tsx` không sửa: bàn phím đã có ở phần tử cha (Tab, mũi tên, Enter), test Enter ở `features/reports/components/CompanyDashboard.test.tsx`.

## Phần tôi đã sửa / hoàn thiện
- Tôi xem trang tổng quan SonarQube, thấy frontend còn Bug và Vulnerability nên yêu cầu kiểm tra từng mục, dù mọi issue Blocker/Critical đã được kết luận là không gây lỗi.
- Tôi lọc và gửi lại danh sách issue thật trên giao diện để xác định đúng vị trí Vulnerability.
- Tôi quyết định sửa các issue này trong một PR, không tách hàm dài, không đụng backend.
- Tôi đồng ý để lại GroupedBarChart vì biểu đồ đã dùng được bằng bàn phím.
- Tôi đã đọc diff. Tôi không tự sửa tay dòng code nào.

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Dữ liệu nhãn trong test mới có trường `color` không tồn tại trong kiểu nhãn; tsc không báo | Viết theo phỏng đoán, chưa xem `test-data.ts` | Đọc lại diff | Bỏ trường `color` |
| Thêm một ca test ngoài yêu cầu | Làm quá phạm vi | Đọc lại diff | Bỏ ca đó |
| Script quét lại hỏng lần đầu: hai scanner chạy song song cùng tải JRE vào một tệp | Không tính tới trường hợp bộ nhớ đệm trống | Log scanner báo sai checksum và thiếu tệp | Hai lượt đầu chạy lần lượt |
| Script quét lại hỏng lần hai: truyền `project.settings` mà `@sonar/scan` không nhận | Giả định scanner npm giống scanner CLI | Log báo thiếu `sonar.projectKey` | Chép cấu hình thành `sonar-project.properties` như lần quét trước |

## Kiểm chứng
- eslint, tsc, prettier xanh; test frontend 849/849 (70 tệp).
- Thử bỏ `sort` trong `taskConflict.ts`: ca test mới đỏ đúng như mong đợi, sau đó khôi phục mã.
- Quét lại SonarQube Community ở local bằng cùng bộ luật và cấu hình loại trừ, thành 4 project mới. Hết 5 issue đã sửa, không có issue mới. Số trước → sau:

| Phần, bộ luật | Tổng | Blocker | Critical | Bug | Vulnerability | Code Smell |
|---|---|---|---|---|---|---|
| Frontend, core | 8 → 3 | 1 → 0 | 2 → 0 | 3 → 0 | 1 → 0 | 4 → 3 |
| Frontend, comprehensive | 262 → 257 | 1 → 0 | 10 → 8 | 4 → 1 | 1 → 0 | 257 → 256 |
| Backend, core | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 |
| Backend, comprehensive | 101 → 101 | 0 → 0 | 64 → 64 | 0 → 0 | 0 → 0 | 101 → 101 |

- Bug còn lại là S1082 (Minor) ở `GroupedBarChart.tsx:117`, đã đồng ý để lại.
- 8 Critical còn lại của frontend là Code Smell về độ phức tạp và lồng hàm, ngoài phạm vi.
