# Vòng 0 — kết quả máy chạy (lượt 20261220-0017)

Commit `d2fa508` (`release/v1`), Go 1.27.4 darwin/arm64, PostgreSQL trên máy, CSDL `worktrack_it_testcases`. Log đầy đủ: `.ai-log/chot-be/20261220-0017/*.log`.

| Lệnh | Kết quả |
|---|---|
| `go vet ./...` | ĐẠT |
| `go test -count=1 ./...` | ĐẠT |
| `go test -race -count=1 ./...` | ĐẠT |
| `go test -tags=integration -count=1 ./...` | ĐẠT |
| `govulncheck ./...` | **HỎNG**: 7 lỗ hổng có đường gọi tới, cùng 7 mã với lượt 20261219-2328 |

Bản vá: Go 1.27.5 (GO-2026-7052, 7051, 7049, 7039, 7038, 7037; hai mã đầu cần thêm `golang.org/x/net` v0.64.0) và `go.opentelemetry.io/otel/trace` v1.47.0 (GO-2026-6974). Chưa chứng minh khai thác được trong WorkTrack.
