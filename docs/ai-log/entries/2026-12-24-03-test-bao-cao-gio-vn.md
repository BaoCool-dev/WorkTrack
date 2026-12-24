---
title: test bao cao gio vn
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: test
scope: CF-10, CF-11
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Test tích hợp báo cáo phải lấy "hôm nay" theo giờ Việt Nam, để không đỏ khi máy chạy test dùng giờ UTC (từ 0h đến 7h sáng giờ Việt Nam) [CF-10][CF-11].

## Prompt đã dùng
> Trên nhánh fix/chot-ui. Chỉ sửa test, không sửa code backend chạy thật, không push.
> File backend/internal/infrastructure/postgres/report_integration_test.go, trong TestReport_RepoAndService_CF10_CF11: đổi `today := time.Now()` thành `today := time.Now().In(time.FixedZone("ICT", 7*3600))`.
> Chạy test này với -count=1 -tags=integration, một lần TZ=UTC và một lần TZ=Asia/Ho_Chi_Minh, cả hai phải xanh. Chạy make lint và make test.
> Ghi nhật ký AI, để trống "Phần tôi đã sửa", rồi commit: "test(report): lấy hôm nay theo giờ Việt Nam [CF-10][CF-11]". In git log --oneline -2.

## Nội dung AI tạo ra
- `backend/internal/infrastructure/postgres/report_integration_test.go`: đổi 1 dòng trong `TestReport_RepoAndService_CF10_CF11` theo đúng nội dung prompt đưa ra. Không sửa code chạy thật.

## Phần tôi đã sửa / hoàn thiện
Tôi thấy CI đỏ khi tạo PR, gửi log để tìm nguyên nhân và duyệt cách sửa test. Phần code do AI viết.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Test do AI viết (commit 502d830) đỏ khi chạy ở giờ UTC trong khung 0h đến 7h sáng giờ Việt Nam | Dùng `time.Now()` theo múi giờ của máy, trong khi báo cáo lọc ngày Done theo giờ Việt Nam | Chạy lại bản cũ với TZ=UTC lúc 00:51 giờ Việt Nam: đỏ ở dòng 122, "kỳ hôm nay" có 0 việc, cần 1 | Lấy `today` theo múi giờ cố định UTC+7 |

## Kiểm chứng
- Chạy lúc 00:50 ngày 24/12 giờ Việt Nam (17:50 ngày 23/12 UTC), đúng khung giờ gây lỗi.
- Test này với `-count=1 -tags=integration`: bản cũ đỏ với TZ=UTC; bản mới xanh với cả TZ=UTC và TZ=Asia/Ho_Chi_Minh.
- `make lint`: đạt, 0 lỗi. `make test`: backend đạt, frontend 55 file, 673/673 đạt.
- Chưa chạy toàn bộ `make test-integration`, chỉ chạy test được sửa.
- Skill `code-review` (mức low) trên diff: không có phát hiện.
