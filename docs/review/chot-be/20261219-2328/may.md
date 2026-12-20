# Bước 0 — kết quả máy chạy (lượt 20261219-2328)

Commit `09a2472` (`release/v1`), Go 1.27.4 darwin/arm64, PostgreSQL Homebrew, CSDL riêng `worktrack_it_testcases`.

| Lệnh | Kết quả | Ghi chú |
|---|---|---|
| `go vet ./...` | ĐẠT | |
| `go test -count=1 ./...` | ĐẠT | mọi gói có test đều ok |
| `go test -race -count=1 ./...` | ĐẠT | không phát hiện data race trong phạm vi test hiện có |
| `go test -tags=integration -count=1 ./...` | ĐẠT | gói `postgres` chạy trên PostgreSQL thật |
| `govulncheck ./...` | **HỎNG** (exit 3) | 7 lỗ hổng mà code có đường gọi tới |

## Chi tiết govulncheck

| Mã | Ở đâu | Bản vá | Đường gọi công cụ đưa ra |
|---|---|---|---|
| GO-2026-7052 | Go 1.27.4 (http2), golang.org/x/net v0.60.0 | Go 1.27.5, x/net v0.64.0 | gọi Gemini, gửi thư |
| GO-2026-7051 | Go 1.27.4 (net/http), golang.org/x/net v0.60.0 | Go 1.27.5, x/net v0.64.0 | gọi Gemini |
| GO-2026-7049 | Go 1.27.4 (net/http) | Go 1.27.5 | gọi Gemini |
| GO-2026-7039 | Go 1.27.4 (mime/multipart) | Go 1.27.5 | HTTP server |
| GO-2026-7038 | Go 1.27.4 (encoding/json) | Go 1.27.5 | `security/jwt.go:64`, `gemini/client.go:205` |
| GO-2026-7037 | Go 1.27.4 (net/http) | Go 1.27.5 | HTTP server |
| GO-2026-6974 | go.opentelemetry.io/otel/trace v1.44.0 (gián tiếp) | v1.47.0 | gọi Gemini, `rand.Read` |

`backend/Dockerfile:2` dùng `golang:1.27-alpine` (tag trôi theo bản vá) nên image build mới có thể đã là bản vá; em chưa kiểm được image đang chạy dùng Go bản nào. Máy dev đang là 1.27.4.

Công cụ chỉ chứng minh có đường gọi tới hàm bị ảnh hưởng, chưa chứng minh khai thác được trong WorkTrack.
