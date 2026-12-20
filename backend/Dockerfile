# syntax=docker/dockerfile:1
FROM golang:1.27.5-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/api ./cmd/api

# Ảnh chạy migration cho môi trường triển khai (deploy/docker-compose.prod.yml, dịch vụ "migrate").
# Build riêng bằng --target migrate; build mặc định (CI, ảnh api) không đi qua hai stage này.
FROM golang:1.27.5-alpine AS goose
RUN go install github.com/pressly/goose/v3/cmd/goose@latest

FROM alpine:3.22 AS migrate
COPY --from=goose /go/bin/goose /usr/local/bin/goose
COPY db/migrations /migrations
ENTRYPOINT ["goose", "-dir", "/migrations", "postgres"]

# Ảnh api (stage cuối = mặc định)
FROM alpine:3.22
RUN apk add --no-cache ca-certificates wget && adduser -D -u 10001 app
USER app
COPY --from=build /out/api /usr/local/bin/api
EXPOSE 8080
ENTRYPOINT ["/usr/local/bin/api"]
