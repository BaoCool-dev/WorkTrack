# WorkTrack

Nền tảng web quản trị công việc và cộng tác nội bộ cho doanh nghiệp CNTT vừa và nhỏ: Kanban, ghi giờ thực tế trên từng đầu việc (Task-based Timesheet), báo cáo hiệu suất minh bạch và Trợ lý AI (Gemini) chỉ gợi ý.

Đồ án tốt nghiệp — Khoa Công nghệ Thông tin, Trường Đại học Công nghệ Kỹ thuật TP.HCM.

**Web đang chạy:** <https://worktrackvn.com> (tài khoản do quản trị viên cấp, không có trang tự đăng ký)

## Trạng thái
- Các chức năng CF-01 đến CF-13 đã có trên nhánh `main` và được triển khai tự động lên web ở trên.
- Độ phủ kiểm thử gói cốt lõi (`internal/domain`, `internal/application`): **91,3%** (2.471/2.705 câu lệnh, commit `e42e37e`, 25/12/2026). Đo lại bằng `make cover`.
- Chưa có kiểm thử E2E tự động; luồng giao diện được đi tay, xem [docs/testing](docs/testing/README.md).

## Tính năng chính
| Nhóm | Nội dung | Mã |
|---|---|---|
| Tài khoản, phân quyền | Đăng nhập, kích hoạt qua email, khóa/mở tài khoản; 4 vai trò Admin, Manager, Member, CEO | CF-01 |
| Tổ chức | Nhân sự, phòng ban, chức danh, kỹ năng | CF-02 |
| Dự án | Thành viên, cột Kanban, luật chuyển cột | CF-03 |
| Kanban | Kéo thả, cập nhật tức thời qua WebSocket, giới hạn WIP theo dự án | CF-04, CF-05 |
| Công việc | Công việc cha có Story Point và nhãn; việc con, bình luận, thông báo | CF-06, CF-07 |
| Log time | Ghi giờ thực tế trên việc cha và việc con | CF-08 |
| Nghiệm thu | Manager phụ trách duyệt hoặc trả lại công việc | CF-09 |
| Báo cáo | Dashboard dự án; Dashboard toàn công ty chỉ xem cho CEO | CF-10, CF-11 |
| Trợ lý AI | Phân rã yêu cầu thành công việc nháp, gợi ý tối đa 3 người nhận việc; kết quả là bản xem trước, người dùng quyết định | CF-12 |
| Chu kỳ làm việc | Tạo, kích hoạt, kết thúc chu kỳ; lọc báo cáo theo chu kỳ | CF-13 |

## Công nghệ
Go (chi, pgx, sqlc, goose) · PostgreSQL 16 · WebSocket · React 19 + TypeScript + Vite + TailwindCSS v4 · Docker · GitHub Actions · Google Gemini API

## Kiến trúc
```text
Trình duyệt ──HTTPS──▶ Caddy ──/api/*, /healthz──▶ api (Go) ──▶ PostgreSQL
                         │                           └────────▶ Gemini API, SMTP
                         └────── còn lại ─────────▶ web (React build, nginx)
```

Backend theo Clean Architecture, phụ thuộc chỉ hướng vào trong; `golangci-lint` (depguard) chặn import sai lớp:

| Thư mục | Vai trò |
|---|---|
| `backend/internal/domain/` | Thực thể, quy tắc nghiệp vụ thuần |
| `backend/internal/application/` | Use case, port (interface), phân quyền (`authz/`) |
| `backend/internal/infrastructure/` | PostgreSQL (sqlc), Gemini, email, realtime, bảo mật |
| `backend/internal/transport/httpapi/` | Router chi, middleware, handler, ánh xạ lỗi |
| `backend/db/` | Migration goose và truy vấn SQL cho sqlc |
| `frontend/src/` | `app/`, `pages/`, `features/` (theo tính năng), `shared/` |

## Chạy trên máy
Cần Go (phiên bản trong `backend/go.mod`) và Node.js ≥ 22.22. `make tools` cài các công cụ còn lại trên macOS bằng Homebrew; chi tiết ở [docs/setup.md](docs/setup.md).

Chuẩn bị một lần: `cp .env.example .env`, rồi đặt `JWT_SECRET` tối thiểu 32 byte. `GEMINI_API_KEY` để trống thì Trợ lý AI dùng dữ liệu giả lập.

**Có Docker:**
```bash
make dev            # postgres, mailpit, api, web (giữ cửa sổ này)
make migrate-up     # ở cửa sổ khác: tạo bảng
make seed           # dữ liệu mẫu, mật khẩu in ra màn hình
```

**Không Docker** (PostgreSQL 16 và Mailpit chạy sẵn trên máy; các bước chi tiết ở [hướng dẫn kiểm thử thủ công](docs/testing/manual-test-guide.md)):
```bash
(cd frontend && npm ci)
make migrate-up
make seed
make dev-local      # api + web, đọc .env
```

Web: <http://localhost:5173> · API: <http://localhost:8080> · Mailpit (xem thư kích hoạt): <http://localhost:8025>

## Kiểm thử
| Lệnh | Việc |
|---|---|
| `make test` | Unit và API test Go, Vitest cho frontend |
| `make test-integration` | Test tích hợp với PostgreSQL thật (cần Docker, hoặc đặt `TEST_DATABASE_URL`) |
| `make lint` | golangci-lint, ESLint, kiểm tra kiểu TypeScript, Prettier |
| `make cover` | Độ phủ gói cốt lõi |

Kiểm thử tải dùng k6, xem [docs/testing/test-plan.md](docs/testing/test-plan.md).

## CI/CD
- **CI** (`.github/workflows/ci.yml`), chạy trên mọi Pull Request và mỗi lần `main` đổi: build, lint, unit test, test tích hợp cho backend; build, lint, test cho frontend; quét secret bằng gitleaks; build ảnh Docker.
- **Deploy** (`.github/workflows/deploy.yml`): CI trên `main` xanh thì tự SSH vào máy chủ, sao lưu CSDL, build, chạy migration, khởi động lại và kiểm `/healthz`. **Gộp PR vào `main` là triển khai lên web thật.**
- Vận hành, sao lưu, rollback: [docs/deploy.md](docs/deploy.md).

## Tài liệu
| Đường dẫn | Nội dung |
|---|---|
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | Quy ước code, đặt tên, git, kiểm thử, bảo mật, Definition of Done |
| [`docs/setup.md`](docs/setup.md) | Cài môi trường phát triển (terminal, VS Code, Claude Code) |
| [`docs/deploy.md`](docs/deploy.md) | Triển khai lên VPS, tự deploy, vận hành, xử lý sự cố |
| [`docs/testing/`](docs/testing/README.md) | Kế hoạch, test case, ma trận truy vết, báo cáo và minh chứng kiểm thử |
| [`docs/design/`](docs/design/design-system.md) | Hệ thống thiết kế giao diện |
| [`docs/decisions.md`](docs/decisions.md) | Quyết định kỹ thuật và nghiệp vụ đã chốt |
| [`docs/ai-log/`](docs/ai-log/README.md) | Nhật ký sử dụng AI — mỗi commit có AI hỗ trợ trỏ tới một entry qua trailer `AI-Log` |
| [`docs/gates/`](docs/gates/README.md) | Báo cáo kiểm tra (bảo mật, validate, UX) từng tính năng trước khi merge |
| [`CLAUDE.md`](CLAUDE.md), [`.claude/`](.claude) | Quy tắc và quy trình dùng AI (Claude Code) trong dự án |

## Đóng góp
Mỗi việc một nhánh (`feature/`, `fix/`, `docs/`…), gộp vào `main` qua Pull Request bằng merge commit khi CI xanh. Quy ước đầy đủ ở [CONTRIBUTING.md](CONTRIBUTING.md), đặt tên ở §10.
