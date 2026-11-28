# Bộ dữ liệu mẫu KPI 3 — báo cáo CF-10, CF-11

> Bảng tính tay dùng làm kỳ vọng cho test `TestBuildProjectReport_KPI3` (`backend/internal/domain/report_test.go`).
> KPI 3: kết quả báo cáo khớp **100%** với bảng tính tay trên bộ dữ liệu ≥ 30 công việc. Bộ này có **32 công việc gốc**.

## Quy ước

- Thời điểm "bây giờ": **28/11/2026 10:00 giờ VN** (UTC+7).
- 1 Story Point = 240 phút dự kiến (việc không có SP → dự kiến 0).
- Giờ thực tế = giờ của việc cha + toàn bộ việc con (R7 — cộng lên cha).
- Thời hạn so theo **ngày lịch giờ VN**: xong trong ngày hạn (kể cả 23:30) là đúng hạn; xong 00:30 ngày hôm sau là trễ.
- Quá hạn = chưa Done và ngày hạn **trước** hôm nay (28/11). Hạn đúng 28/11 chưa quá hạn.
- Mức giờ: `ok` khi thực tế ≤ dự kiến; `warn` khi vượt **dưới 20%**; `bad` khi vượt **từ 20% trở lên** (tính bằng phút nguyên: `lệch × 5 < dự kiến` → warn). Dự kiến 0 mà có giờ → `bad`.
- Tỷ lệ tuân thủ = đúng hạn ÷ **tổng việc Done** (công thức skill `worktrack-domain`). Việc Done không đặt hạn vẫn vào mẫu số nhưng không vào tử số.
- Giờ (dự kiến, thực tế, lệch, mức) ở tổng và theo người chỉ cộng **việc Done**; việc đang mở chưa tính vì chưa xong.
- Tỷ lệ làm lại = số việc bị trả lại ≥ 1 lần ÷ số việc đã nghiệm thu.
- Phần trăm làm tròn 1 chữ số thập phân; mẫu số 0 → không có giá trị (UI hiện "—").
- Người: A = An Nguyễn, B = Bình Trần, C = Chi Lê, `-` = chưa giao. Tháng của mọi ngày là 11/2026.

## Từng công việc

| # | Người | Nhóm | SP | Dự kiến (phút) | Thực tế (phút) | Hạn (ngày) | Xong lúc (giờ VN) | Thời hạn | Quá hạn 28/11 | Lệch | Mức giờ | Nghiệm thu / bị trả |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | A | done | 3 | 720 | 600 | 10 | 09/11 15:00 | đúng hạn |  | -120 | ok | có / — |
| 2 | A | done | 2 | 480 | 480 | 12 | 12/11 23:30 | đúng hạn |  | +0 | ok | có / — |
| 3 | A | done | 5 | 1200 | 1400 | 15 | 16/11 00:30 | trễ |  | +200 | warn | có / có |
| 4 | A | done | 1 | 240 | 300 | 5 | 04/11 12:00 | đúng hạn |  | +60 | bad | có / — |
| 5 | A | done | 3 | 720 | 700 | — | 20/11 12:00 | không hạn |  | -20 | ok | có / — |
| 6 | A | done | 2 | 480 | 520 | 18 | 20/11 12:00 | trễ |  | +40 | warn | có / — |
| 7 | B | done | 8 | 1920 | 2100 | 25 | 24/11 12:00 | đúng hạn |  | +180 | warn | có / — |
| 8 | B | done | 5 | 1200 | 1500 | 20 | 22/11 12:00 | trễ |  | +300 | bad | có / có |
| 9 | B | done | 3 | 720 | 720 | 14 | 14/11 12:00 | đúng hạn |  | +0 | ok | có / — |
| 10 | B | done | 2 | 480 | 360 | 8 | 07/11 12:00 | đúng hạn |  | -120 | ok | có / — |
| 11 | B | done | 1 | 240 | 0 | 9 | 09/11 12:00 | đúng hạn |  | -240 | ok | có / — |
| 12 | B | done | 3 | 720 | 864 | 11 | 13/11 12:00 | trễ |  | +144 | bad | có / có |
| 13 | B | done | 3 | 720 | 863 | 21 | 21/11 12:00 | đúng hạn |  | +143 | warn | có / — |
| 14 | C | done | 5 | 1200 | 1000 | 26 | 26/11 12:00 | đúng hạn |  | -200 | ok | có / — |
| 15 | C | done | 2 | 480 | 600 | 19 | 23/11 12:00 | trễ |  | +120 | bad | có / có |
| 16 | C | done | — | 0 | 90 | 22 | 22/11 12:00 | đúng hạn |  | +90 | bad | có / — |
| 17 | C | done | 3 | 720 | 760 | — | 17/11 12:00 | không hạn |  | +40 | warn | có / — |
| 18 | C | done | 1 | 240 | 240 | 27 | 27/11 12:00 | đúng hạn |  | +0 | ok | có / — |
| 19 | - | done | 2 | 480 | 0 | 6 | 06/11 12:00 | đúng hạn |  | -480 | ok | — / — |
| 20 | C | done | 5 | 1200 | 1300 | 24 | 25/11 12:00 | trễ |  | +100 | warn | có / — |
| 21 | A | in_progress | 3 | 720 | 400 | 30 | — | chưa xong |  | -320 | ok | — / — |
| 22 | A | in_progress | 2 | 480 | 600 | 25 | — | chưa xong | có | +120 | bad | có / có |
| 23 | B | in_progress | 5 | 1200 | 300 | — | — | chưa xong |  | -900 | ok | — / — |
| 24 | B | in_progress | 3 | 720 | 100 | 27 | — | chưa xong | có | -620 | ok | — / — |
| 25 | C | in_progress | 2 | 480 | 0 | 28 | — | chưa xong |  | -480 | ok | — / — |
| 26 | C | in_progress | 1 | 240 | 50 | 29 | — | chưa xong |  | -190 | ok | — / — |
| 27 | C | in_progress | 3 | 720 | 200 | 20 | — | chưa xong | có | -520 | ok | — / — |
| 28 | - | todo | 2 | 480 | 0 | 30 | — | chưa xong |  | -480 | ok | — / — |
| 29 | A | todo | 1 | 240 | 0 | — | — | chưa xong |  | -240 | ok | — / — |
| 30 | B | todo | 3 | 720 | 0 | 15 | — | chưa xong | có | -720 | ok | — / — |
| 31 | - | todo | — | 0 | 0 | — | — | chưa xong |  | +0 | ok | — / — |
| 32 | C | todo | 5 | 1200 | 0 | 10 | — | chưa xong | có | -1200 | ok | — / — |

## Kỳ vọng tổng dự án

| Chỉ số | Giá trị |
|---|---|
| Số việc theo nhóm | Cần làm 5 · Đang làm 7 · Hoàn thành 20 · Tổng 32 |
| Story Point | Hoàn thành 59 / Tổng 89 |
| Tuân thủ thời hạn | Đúng hạn 12 · Trễ 6 · Không hạn 2 → 12 ÷ 20 = **60,0%** |
| Giờ | Dự kiến 14.160 phút · Thực tế 14.397 phút · Lệch +237 → `warn` |
| Quá hạn | 5 (việc 22, 24, 27, 30, 32) |
| Tỷ lệ làm lại | 5 / 20 = **25,0%** (việc 3, 8, 12, 15, 22) |

## Kỳ vọng theo người

| Người | Done | Đúng hạn | Trễ | Không hạn | Tuân thủ | Dự kiến | Thực tế | Lệch | Mức | Việc đang mở |
|---|---|---|---|---|---|---|---|---|---|---|
| An Nguyễn | 6 | 3 | 2 | 1 | 50,0% | 3.840 | 4.000 | +160 | warn | 3 |
| Bình Trần | 7 | 5 | 2 | 0 | 71,4% | 6.000 | 6.407 | +407 | warn | 3 |
| Chi Lê | 6 | 3 | 2 | 1 | 50,0% | 3.840 | 3.990 | +150 | warn | 4 |
| Chưa giao | 1 | 1 | 0 | 0 | 100,0% | 480 | 0 | −480 | ok | 2 |

## Ca biên cố ý đưa vào

- Việc 2: hạn 12/11, xong 12/11 23:30 → đúng hạn. Việc 3: hạn 15/11, xong 16/11 00:30 → trễ (so theo ngày VN, không theo UTC).
- Việc 13: vượt 143 phút trên ngưỡng 144 (20% của 720) → `warn`. Việc 12: vượt đúng 144 → `bad` (biên 20%).
- Việc 16: không SP (dự kiến 0), có 90 phút → `bad`. Việc 11: Done mà 0 phút → `ok`.
- Việc 19: chưa giao, chưa qua nghiệm thu → không vào mẫu số tỷ lệ làm lại.
- Việc 22: đang làm, bị trả lại 1 lần → có trong tỷ lệ làm lại; vượt 25% → `bad`.
