Vòng C2 (frontend): Validation và hộp xác nhận cho các màn Admin [CF-01][CF-02][CF-06][CF-12]. Nhánh hiện tại: fix/validation-admin. Backend đã làm ở vòng C1 (API `GET /users/{id}/impact`, `runningProjectCount` trong GET /settings, mã lỗi `SETTING_PROJECTS_RUNNING`, câu lỗi mới). Phiên này chỉ làm frontend.

## Cách làm (bắt buộc)
- Sửa file bằng công cụ Edit (tạo file mới bằng Write). Không viết script sửa file, không dùng sed -i, không dùng subagent.
- Đọc file bằng công cụ Read có offset/limit (hoặc `sed -n 'a,bp'` khi chạy tay), mỗi lần tối đa 40 dòng. Tìm bằng grep -n trước rồi mới đọc đúng đoạn. `src/shared/lib/messages.ts` rất dài: chỉ grep rồi đọc đoạn cần.
- KHÔNG đọc nguyên docs/decisions.md. Không đọc `.env*`.
- Mọi lệnh chạy kèm `2>&1 | tail -30`. Chỉ chạy test của các file liên quan.
- Không dùng `window.confirm`/`alert`; dùng `Dialog` trong `@/shared/ui` như các hộp thoại hiện có.
- Không commit. Không push.

## Quyết định anh đã chốt (16/12/2026), dùng luôn, không hỏi lại
1. Giới hạn ở form phải bằng đúng giới hạn backend; giao diện báo **trước** khi biết chắc sẽ bị chặn (khóa nút + nói lý do), backend vẫn là nơi chặn thật.
2. Đổi vai trò người đang tham gia dự án còn hoạt động: **phải hỏi lại** trước khi lưu. Không tham gia dự án nào thì lưu thẳng, không hỏi.
3. Hạ vai trò hoặc khóa Manager đang phụ trách dự án: vẫn cho làm, nhưng hộp xác nhận cảnh báo rõ (tên các dự án đang phụ trách). Khóa người có việc chưa xong: hộp xác nhận nêu số việc.
4. Tắt Trợ lý AI: hỏi lại trước khi lưu (bật lại thì không hỏi).
5. Đổi giờ cho 1 Story Point: hỏi lại trước khi lưu; còn dự án chạy dở (`runningProjectCount > 0`) thì khóa ô/nút Lưu và nói lý do.
6. Thông báo = vì sao + làm gì tiếp. Tạo mới, đổi tên: không hỏi lại.

## Việc cần làm
Đọc trước: frontend/CLAUDE.md (nếu có), docs/review/kiem-tra/nguyen-tac-giao-dien.md (grep phần hộp thoại), src/features/admin/model/schemas.ts, components/NameDialog.tsx, ConfirmDeleteDialog.tsx, CatalogPanel.tsx (dòng 60–150), DepartmentsPanel.tsx (grep `deleting`, `memberCount`), UserFormDialog.tsx, LockUserDialog.tsx, api/adminApi.ts, api/queries.ts, src/features/tasks/components/DeleteLabelDialog.tsx (mẫu đã làm đúng), SettingsPanel.tsx, src/features/ai/components/AiSettingsPanel.tsx.

0. **Câu lỗi mới từ vòng C1**: frontend còn câu cũ "Email đã tồn tại" ở src/shared/lib/messages.ts (khoảng dòng 302) và AdminOrgView.test.tsx (khoảng dòng 305, 325). Đổi cho khớp câu mới của backend: "Email này đã có tài khoản. Hãy tìm người đó trong Danh sách nhân sự hoặc dùng email khác." Grep thêm các câu cũ khác đã đổi ở C1 (JOB_TITLE_IN_USE, SKILL_IN_USE, *_NAME_TAKEN) xem test nào còn so khớp câu cũ.
1. **V1 – giới hạn tên**: `nameSchema` đổi 200 → 100 ký tự (đếm bằng `Array.from`), sửa `messages.admin.org.nameTooLong` thành "Tên tối đa 100 ký tự.". Ô nhập tên trong NameDialog có `maxLength={100}` (hoặc cách giới hạn đã dùng ở form khác trong repo, ghi lý do nếu khác).
2. **V2 – xóa đang dùng**: làm Chức danh, Kỹ năng, Phòng ban giống `DeleteLabelDialog`: nếu biết trước đang dùng thì nút Xóa bị khóa và mô tả nói rõ:
   - Chức danh: "Chức danh đang gán cho {n} người. Đổi chức danh của họ trước rồi xóa."
   - Kỹ năng: "Kỹ năng đang có trong hồ sơ của {n} người. Gỡ kỹ năng khỏi hồ sơ của họ trước rồi xóa."
   - Phòng ban: còn phòng ban con → "Phòng ban còn {k} phòng ban con. Chuyển hoặc xóa các phòng ban con trước."; còn nhân sự trực tiếp → "Phòng ban còn {n} nhân sự. Chuyển họ sang phòng ban khác trước." (lấy số con từ cây trong departmentTree.ts).
   - Không đang dùng thì mô tả "Thao tác này không hoàn tác được." và nút Xóa bấm được. Lỗi server (vd. dữ liệu vừa đổi) vẫn hiện trong hộp như hiện nay.
   Có thể mở rộng `ConfirmDeleteDialog` nhận `blockedReason?: string` thay vì tạo dialog mới; chọn cách gọn hơn và ghi lý do.
3. **V4 – form sửa dở**: NameDialog và UserFormDialog: nếu form `isDirty` mà người dùng bấm Hủy/Esc/nút đóng thì hiện hỏi "Bỏ thay đổi chưa lưu?" với hai nút "Tiếp tục sửa" và "Bỏ thay đổi" (hiện ngay trong hộp thoại, không mở hộp thứ hai chồng lên nếu Dialog không hỗ trợ). Form chưa sửa thì đóng ngay.
4. **Q1/Q2 – đổi vai trò**: thêm `getUserImpact(id)` vào adminApi.ts và hook trong queries.ts. Trong UserFormDialog khi sửa người khác và vai trò thay đổi: lúc bấm Lưu, gọi impact; nếu `memberProjectCount > 0` thì hiện bước xác nhận "Đổi vai trò {tên} từ {cũ} sang {mới}?" kèm: "Người này đang ở {m} dự án còn hoạt động." và nếu hạ từ Manager và `managedProjects` không rỗng: "Đang phụ trách: {tên dự án, cách nhau dấu phẩy}. Sau khi đổi, hãy giao dự án cho Manager khác." Nút "Đổi vai trò" (danger khi hạ quyền) và "Quay lại". Nếu không tham gia dự án nào thì lưu thẳng. Đổi họ tên/phòng ban/chức danh mà không đổi vai trò: không hỏi.
5. **Q2/Q3 – khóa tài khoản**: LockUserDialog khi khóa (không áp cho mở khóa) gọi impact và thêm vào phần mô tả: đang phụ trách dự án nào (nếu có) và "đang có {n} việc chưa xong" (nếu n > 0). Lúc đang tải impact thì nút Khóa vẫn chờ (loading), lỗi tải impact thì vẫn cho khóa với câu hỏi mặc định cũ.
6. **Q4 – tắt AI**: AiSettingsPanel: khi đang bật mà lưu với `enabled=false` thì hỏi "Tắt Trợ lý AI?" mô tả "Mọi người sẽ không dùng được nút AI (chia việc, gợi ý người nhận) cho tới khi bật lại." Các thay đổi khác (model, timeout, bật lại) lưu thẳng.
7. **Q5 – Story Point**: SettingsPanel: đọc `runningProjectCount` từ GET /settings (cập nhật type). Nếu > 0: ô nhập và nút Lưu bị khóa, hiện ghi chú "Đang có {n} dự án chạy dở. Chỉ đổi được khi các dự án đã hoàn thành hoặc hủy.". Nếu = 0 và giá trị khác giá trị cũ: hỏi lại "Đổi 1 Story Point từ {cũ} giờ thành {mới} giờ?" mô tả "Giờ ước tính của mọi công việc và báo cáo sẽ tính lại theo số mới." Lỗi `SETTING_PROJECTS_RUNNING` từ server hiện bằng FormAlert.
8. **Test (Vitest + Testing Library, theo kiểu AdminOrgView.test.tsx, LockUserDialog.test.tsx)**: tên 101 ký tự bị chặn ở form; Xóa chức danh có memberCount>0 thì nút khóa và hiện câu lý do; phòng ban có con thì nút khóa; form sửa dở bấm Hủy thì hỏi, chưa sửa thì đóng ngay; đổi vai trò người có dự án thì hỏi, không có thì lưu thẳng; hạ Manager đang phụ trách dự án thì hộp hiện tên dự án; khóa người có việc thì hiện số việc; tắt AI thì hỏi, đổi model thì không; Story Point khóa khi runningProjectCount>0 và hỏi lại khi = 0.
9. **Tài liệu**:
   - Thêm các nguyên tắc vào cuối docs/review/kiem-tra/nguyen-tac-giao-dien.md (grep tiêu đề cuối rồi Edit), mục mới "Validation và hộp xác nhận (chốt 16/12/2026)": 5 nguyên tắc: backend chặn thật, giao diện báo trước; giới hạn form = backend; lỗi = vì sao + làm gì; hỏi lại cho xóa/khóa/đổi quyền/đổi cấu hình dùng chung, không hỏi cho tạo mới/đổi tên; form sửa dở thì hỏi trước khi đóng. Ghi chú: áp cho các vai trò khác sau, hỏi anh trước.
   - docs/review/kiem-tra/ban-giao-tien-do.md: dòng "Admin C" ghi thêm "gộp với rà validation CRUD (nhánh fix/validation-admin)" — không tick, anh tự tick sau khi test tay.
   - Nhật ký AI: append vào entry validation-admin đã tạo ở vòng C1 (không tạo entry mới): Prompt vòng C2, Nội dung AI tạo ra, Kiểm chứng. Không đụng mục "Phần tôi đã sửa / hoàn thiện".

## Kiểm chứng (chỉ chạy những lệnh này, mỗi lệnh kèm `2>&1 | tail -30`)
- `cd frontend && npx prettier --check src/features/admin src/features/tasks src/features/ai src/shared/lib/messages.ts`
- `cd frontend && npx eslint src/features/admin src/features/tasks src/features/ai`
- `cd frontend && npm run typecheck` (không dùng `npx tsc --noEmit`, lệnh đó không kiểm gì)
- `cd frontend && npx vitest run src/features/admin src/features/tasks/components src/features/ai`
Ghi kết quả vào mục Kiểm chứng của entry nhật ký. Không commit.

Cuối phiên báo lại ngắn: file đã sửa/tạo, kết quả từng lệnh kiểm chứng, và chỗ nào em phải tự chọn.
