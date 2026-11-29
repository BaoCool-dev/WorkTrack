# 05 — Kanban kéo thả, luật chuyển, WIP, cập nhật tức thời (CF-04, CF-05)

## 1. Truy vết

| Cam kết | Use case | Yêu cầu / quy tắc | KPI | Quyết định |
|---|---|---|---|---|
| CF-04: luật chuyển theo vai trò, chỉ Manager chuyển sang nhóm hoàn thành | UC05 nhánh B, 6a, 6d | YCCN-35; R06, R15; D02, D13 | | Quyết định C ngày 21/11 nhánh `feature/kanban` |
| CF-05: Kanban kéo thả, đồng bộ tức thời bằng WebSocket | UC05 bước 2 và 8; UC14 | YCCN-48; YCPCN-05; D19; R09, R20 | **KPI 1**: p95 ≤ 2 giây (đo localhost được 10 ms, `docs/testing/evidence/kpi1-kanban-sync-latency.md`) | |

> Kanban là phần bạn cam kết **tự hiểu sâu nhất** (`CLAUDE.md` §7b). Theo quy trình, Agent viết bản đầu, sau đó bạn chỉnh và commit với `Human-Edit: yes`. Hãy đọc file này kỹ nhất.

## 2. Bản đồ code

| Tầng | File | Nội dung |
|---|---|---|
| Domain | `internal/domain/kanban.go` | `BoardRole` (ai kéo được thẻ nào), `Move` + `CheckMove` (luật chuyển), `EntersWIP`, `CheckWIP`, `ValidateWIPLimit` (1–20), `InsertAt` (vị trí mới), `BoardEvent` + hằng sự kiện, `LockedProject` |
| Application | `internal/application/kanban/service.go` | `Board`, `Move`, `view`, `moveLocked`, `lockTask`, `checkRules`, `checkWIP`, `reorder` |
| Application | `internal/application/project/service.go` `SetWIPLimit` | Manager đổi giới hạn WIP |
| Infrastructure | `infrastructure/postgres/kanban_repo.go`; `db/queries/task.sql` (`MoveColumn`, `CountProjectWIP`, `ListBoardTasks`, `SetPositions`…) | |
| Infrastructure | `infrastructure/realtime/hub.go` | Phòng theo dự án, `Publish`, `Join`, `broadcastPresence`, `SendBuffer = 32` |
| Transport | `transport/httpapi/kanban_handler.go` (`/board/tasks`, `/tasks/{id}/move`, `/wip-limit`), `ws_handler.go` (`/projects/{id}/ws`) | |
| CSDL | `…204233_add_kanban_wip_version_history.sql` | `project.wip_limit`, `task.version`, `task_move_history` |
| Frontend | `features/kanban/`: `KanbanBoard`, `KanbanColumn`, `TaskCard`, `hooks/useBoardDrag.ts`, `hooks/useProjectSocket.ts`, `model/dropRules.ts`, `model/boardState.ts`, `WipFullDialog`, `Banners` | |
| Đo KPI 1 | `scripts/kpi/kanban-sync-latency.mjs` | |

## 3. Đường đi của một lần kéo thẻ

```text
[Trình duyệt A] thả thẻ
  useBoardDrag: checkDrop() (dropRules.ts) — chặn sớm có lý do (sai luật, WIP đầy, không phải thẻ của mình)
  → cập nhật LẠC QUAN trên cache TanStack Query (boardState.moveTask) — thẻ nhảy ngay
  → POST /tasks/{id}/move {columnId, position, version}
[Server] kanban.Service.Move
  1. view(): task phải là việc CHA, actor xem được dự án (không → 404)
  2. BoardRole() kiểm sớm → 403 TASK_NOT_ASSIGNEE nếu Member kéo thẻ người khác
  3. InTx:
     a. lockTask: LockProject (FOR UPDATE, đọc lại manager_id + wip_limit) → Lock task → Get task
     b. task.Version != in.Version → 409 TASK_VERSION_CONFLICT
     c. checkRules: BoardRole lại trên dữ liệu đã khóa → ColumnGroup(cột đích thuộc đúng dự án)
        → TransitionAllowed(from, to, role) → CheckMove → checkWIP (chỉ khi vào in_progress từ nhóm khác)
     d. MoveColumn: UPDATE … SET column_id, version = version + 1 WHERE id AND version = @version
     e. reorder: đánh số lại 0..n-1 cả cột đích
     f. InsertMoveHistory (chỉ khi đổi cột)
  4. COMMIT → Publish(task.moved {from, to, position, version}) qua Hub
[Trình duyệt A] nhận 200 → giữ trạng thái lạc quan; lỗi → khôi phục + dải lỗi, có nút "Hoàn tác" khi hợp lệ
[Trình duyệt B] useProjectSocket nhận task.moved:
  version mới hơn bản trong cache → dời thẻ tại chỗ (không gọi API) — đây là đường nhanh của KPI 1
  thiếu dữ liệu / sự kiện khác → invalidate → tải lại bảng
```

## 4. Quy tắc nghiệp vụ

| Quy tắc | Cài đặt | Test |
|---|---|---|
| Manager phụ trách kéo mọi thẻ theo luật `manager`; thành viên khác chỉ kéo **thẻ của mình** theo luật `member`; CEO/Admin không kéo | `domain.BoardRole` | `TestBoardRole_CF04`, `TestMove_WhoCanDrag_CF04` |
| **Chỉ Manager vào/ra nhóm done** (kể cả khi luật trong CSDL bị sửa tay) | `CheckMove`: kiểm nhóm done **trước** kiểm `Allowed` | `TestCheckMove_CF04`, `TestMove_MemberCannotTouchDoneGroup_CF04`, `TestMove_RuleMissingIsRejected_CF04` |
| Cột đích phải thuộc đúng dự án | `ColumnGroup(projectID, to)`; FK ghép ở CSDL | `TestMove_ColumnOfAnotherProject_CF04` |
| Đổi thứ tự trong cùng cột không qua luật | `SameColumn` | `TestMove_ReorderWithinColumn_CF04` |
| R09, R20: WIP theo **người nhận** trong dự án, chỉ đếm việc cha ở nhóm in_progress | `CountProjectWIP` | `TestMove_WIPCountsOnlyParentTasks_CF05`, `TestKanbanRepo_CountProjectWIP_ExcludesSubtasks_CF05` (CSDL thật) |
| In Progress → Chờ nghiệm thu không tính thêm WIP | `EntersWIP` (cùng nhóm in_progress) | `TestEntersWIP_CF05`, `TestMove_WIPNotCheckedInsideInProgressOrUnassigned_CF05` |
| WIP áp dụng cả khi **Manager kéo hộ** | `checkWIP` dùng `task.AssigneeID`, không dùng người kéo | `TestMove_WIPLimitBlocksEnteringInProgress_CF05`; hai người kéo cùng lúc: `TestKanbanRepo_ConcurrentMoves_WIPNotExceeded_CF05` |
| R15 chống ghi đè | `version` (2 lớp: so trong Go + `WHERE version = @version`) | `TestMove_StaleVersionConflicts_CF04`, `TestKanbanRepo_MoveTaskColumn_StaleVersionNoRows_CF04` |
| D19: WebSocket xác thực JWT và kiểm thành viên **trước khi** nâng cấp kết nối | `ws_handler.serve`: `Verify(access_token)` → `projects.Get` → mới `websocket.Accept` | `TestWS_RejectsBeforeUpgrade_CF04` |
| Chỉ phát sự kiện **sau commit** | `Publish` gọi sau `InTx` | đọc code `Move` |
| Luật kiểm trên dữ liệu **đọc sau khi khóa** (WIP, Manager phụ trách vừa đổi) | `lockTask` → `LockedProject` | `TestMove_UsesProjectStateReadUnderLock_CF04_CF05`, `TestKanbanRepo_LockProjectReturnsCurrentLimit_CF05` |
| Việc con không lên bảng | `view`: `ParentID != nil` → 404; `ListBoardTasks` lọc việc cha | `TestMove_SubtaskNotOnBoard_CF04` |

### Vì sao khóa dự án trước, khóa công việc sau?

Có hai lý do:
1. **WIP**: hai Member A, B trong cùng dự án mỗi người kéo một việc của **cùng một người nhận** vào "đang làm", khi WIP chỉ còn 1 chỗ. Nếu chỉ khóa từng công việc, cả hai đều đếm thấy "còn 1" và cùng lọt. Khóa dòng `project` buộc hai transaction **xếp hàng**.
2. **Deadlock**: mọi đường ghi (Move, Claim, Update, Review, Subtask, TimeLog) đều khóa theo **cùng thứ tự** project → task. Như vậy không có vòng chờ.

## 5. Dữ liệu

```sql
-- WIP hiện tại từng người trong từng dự án, so với giới hạn
SELECT p.name AS du_an, u.full_name, count(*) AS dang_lam, p.wip_limit,
       CASE WHEN count(*) > p.wip_limit THEN 'VƯỢT (giới hạn vừa bị giảm?)' END AS ghi_chu
FROM task t
JOIN board_column c ON c.id = t.column_id AND c.status_group = 'in_progress'
JOIN project p ON p.id = t.project_id
JOIN app_user u ON u.id = t.assignee_id
WHERE t.parent_task_id IS NULL
GROUP BY p.name, u.full_name, p.wip_limit ORDER BY p.name, dang_lam DESC;

-- Lịch sử chuyển cột của một công việc
SELECT h.moved_at, f.name AS tu, t.name AS den, u.full_name AS nguoi_keo
FROM task_move_history h
LEFT JOIN board_column f ON f.id = h.from_column_id
LEFT JOIN board_column t ON t.id = h.to_column_id
JOIN app_user u ON u.id = h.moved_by
WHERE h.task_id = '<task-id>' ORDER BY h.moved_at;
```

> `task_move_history.from_column_id/to_column_id` **không có FK** tới `board_column` (quyết định C 21/11), để xóa cột không làm mất lịch sử. Vì vậy câu trên dùng `LEFT JOIN`: cột đã xóa sẽ hiện tên rỗng.

## 6. Đối chiếu thiết kế

| Thiết kế | Code | Đánh giá |
|---|---|---|
| R06 luật chuyển + vai trò | Đúng | ✅ |
| D13 đọc nhóm trạng thái | Đúng | ✅ |
| D19, YCPCN-05 xác thực WebSocket | Đúng; token qua `?access_token=` vì trình duyệt không đặt được header khi mở WebSocket. Logger chỉ ghi `URL.Path` nên token không lọt vào log | ✅ |
| Hình 3.14 (4 bước WebSocket) | Bước "đăng ký kênh" gộp vào URL `/projects/{id}/ws`, không gửi lệnh subscribe riêng | ⚠️ Sửa mô tả Hình 3.14 |
| **D11: WIP đặt theo từng thành viên** (`app_user.wip_limit`) | WIP đặt theo **dự án** (`project.wip_limit`), áp lên **từng người nhận** trong dự án đó | ⚠️ Khác ý nghĩa. Một người tham gia 3 dự án có thể đang làm 3 × giới hạn việc. Sửa D11 hoặc ghi nhận đây là hạn chế |
| Bảng 4.19 WIP theo cột (tùy chọn) | Không có | ❌ "Tùy chọn" theo D11; ghi là chưa làm |
| **R02: chặn vào nhóm đang làm khi việc cha chưa có SP** | Không có | ❌ Xem file 04 mục 8.1 |
| UC05 6a: sai luật → thẻ về chỗ cũ, báo lý do | Đúng (khôi phục lạc quan + dải lỗi) | ✅ |
| UC05 6c: cảnh báo khi đưa vào chờ nghiệm thu mà còn con chưa xong | Toast sau khi chuyển, **không** hỏi xác nhận trước | ⚠️ Quyển ghi "vẫn cho chuyển **nếu Nhân viên xác nhận**". Xem file 08 |
| Issue #9: WebSocket không tự đóng khi token hết hạn hoặc bị gỡ khỏi dự án | Chưa sửa | ⚠️ Kênh chỉ đọc nên mức rủi ro thấp: mọi thao tác ghi vẫn qua REST có kiểm quyền. Nhưng người bị gỡ vẫn thấy sự kiện của dự án cho đến khi đóng tab. Nên sửa nếu còn thời gian |
| Nhiều bản sao máy chủ | Hub trong bộ nhớ, chỉ đúng với 1 tiến trình | ⚠️ Nêu là giới hạn triển khai |

## 7. Tự kiểm tra

- 🔎 Đọc `CheckMove`. Trả lời: vì sao kiểm "Member vào/ra done" **trước** `!m.Allowed`?
  Gợi ý: để thông báo lỗi nói đúng lý do nghiệp vụ, kể cả khi ai đó lỡ chèn tay luật `member → done` vào CSDL.
- 🔎 Chạy test:
  ```bash
  cd backend && go test ./internal/domain -run 'BoardRole|CheckMove|WIP|InsertAt' -v
  cd backend && go test ./internal/application/kanban -v
  cd frontend && npx vitest run src/features/kanban
  ```
- 🔎 Hai trình duyệt (Manager + Member) cùng mở một bảng, mở DevTools → Network → **WS** → chọn kết nối `ws` → tab **Messages**. Kéo thẻ ở trình duyệt này, xem khung `task.moved` hiện ở trình duyệt kia, có `sentAt` và `version`.
- 🔎 Thử WIP:
  - Manager đặt WIP = 1 (tab Kanban).
  - Giao 2 việc cho Member, kéo việc thứ nhất vào In Progress.
  - Kéo việc thứ hai: hộp thoại "WIP đầy" (`WipFullDialog`) hiện ra, server trả 409 `TASK_WIP_LIMIT` nếu cố gửi.
- 🔎 Thử version:
  - Mở cùng bảng ở hai tab Manager, tắt mạng tab 1 (DevTools → Offline), kéo thẻ X ở tab 2.
  - Bật lại mạng ở tab 1, nhưng **trước khi** tab 1 kịp tải lại thì kéo thẻ X.
  - Phải nhận 409 và bảng tự tải lại.
- 🔎 Đo KPI 1 trên môi trường triển khai: `node scripts/kpi/kanban-sync-latency.mjs` (xem đầu file để biết biến môi trường cần đặt).

## 8. Câu hỏi phản biện

💬 **Đã có `SELECT … FOR UPDATE` thì cần `version` làm gì nữa?**
Hai thứ chống hai việc khác nhau:
- `FOR UPDATE` chống hai transaction **chạy cùng lúc** ghi lẫn nhau.
- `version` chống người dùng **ra quyết định trên dữ liệu cũ**. Ví dụ: tab mở từ 10 phút trước, trong khi người khác đã kéo thẻ đi. Khóa không giúp được ở đây vì hai thao tác cách nhau nhiều phút.

💬 **Vì sao phát sự kiện sau commit mà không phát trong transaction?**
Nếu phát trước, transaction rollback thì các client khác đã thấy một thay đổi không tồn tại.

Đánh đổi: máy chủ chết đúng giữa commit và phát thì client khác lỡ sự kiện. Frontend bù lại bằng tải lại bảng mỗi lần kết nối lại (`useProjectSocket`).

💬 **Đo KPI 1 thế nào, có tin được không?**
- Script mở 2 client: A gửi `POST /move`, B nghe WebSocket. Đo từ **trước khi A gửi** đến lúc **B nhận** `task.moved` đúng version.
- Lặp ≥ 30 lần, lấy p95.
- Hạn chế cần nói thật: số 10 ms đo trên localhost. Phải đo lại trên môi trường triển khai.

💬 **Sao không dùng `@dnd-kit/sortable`?**
Vị trí thả tự tính trong `boardState.dropPosition`, khớp đúng với `InsertAt` ở server (cùng quy ước "bỏ thẻ ra trước rồi chèn"). Như vậy giảm một thư viện (quyết định C 21/11).

💬 **Đánh số lại cả cột mỗi lần kéo có chậm không?**
Mỗi cột chỉ vài chục thẻ, bảng tối đa 500 việc. Cách này đơn giản, dễ kiểm chứng.

Cách tối ưu khi lớn hơn: vị trí số thực hoặc chuỗi phân số (fractional indexing), chỉ ghi 1 dòng mỗi lần kéo.

## Checklist

- [ ] Kể lại 4 bước trên server (mục 3) không cần nhìn
- [ ] Giải thích thứ tự khóa và vì sao không deadlock
- [ ] Giải thích khác nhau giữa `FOR UPDATE` và `version`
- [ ] Xem được khung `task.moved` trong DevTools
- [ ] Làm thí nghiệm WIP và version
- [ ] Quyết định D11 (WIP theo người hay theo dự án) và issue #9
- [ ] Tự chỉnh ít nhất một chỗ trong Kanban, commit `Human-Edit: yes`
