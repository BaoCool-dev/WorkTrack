#!/usr/bin/env bash
# Chạy TRÊN VPS, trong thư mục repo (vd. /opt/worktrack). GitHub Actions gọi lệnh "up" sau mỗi lần main đổi.
#
#   ./deploy/deploy.sh up                      build ảnh theo commit hiện tại → migrate → chạy → kiểm health
#   ./deploy/deploy.sh rollback <tag>          quay về ảnh của một lần deploy trước (xem: ./deploy/deploy.sh history)
#   ./deploy/deploy.sh history                 các lần deploy (tag = mã commit rút gọn)
#   ./deploy/deploy.sh admin <email> "<Họ tên>" [admin|ceo]
#                                              tạo tài khoản đầu tiên, in link kích hoạt (không cần email)
#   ./deploy/deploy.sh backup                  pg_dump vào deploy/backups/ (giữ 14 bản mới nhất)
#   ./deploy/deploy.sh logs [api|web|caddy]    xem log
#   ./deploy/deploy.sh psql                    mở psql vào CSDL
set -euo pipefail
cd "$(dirname "$0")"
[ -f .env ] || { echo "✗ Thiếu deploy/.env — sao chép từ env.production.example và điền giá trị"; exit 1; }
set -a; . ./.env; set +a
for v in DOMAIN POSTGRES_USER POSTGRES_PASSWORD POSTGRES_DB JWT_SECRET; do
  [ -n "${!v:-}" ] || { echo "✗ deploy/.env thiếu $v"; exit 1; }
done
C="docker compose -f docker-compose.prod.yml --env-file .env"
HIST=.deploy-history
# Phải khớp domain.AIModels ở backend (deploy_script_test.go giữ hai nơi khớp nhau).
GEMINI_MODELS="gemini-3.8-flash gemini-3.6-flash gemini-3.5-flash-lite"
# Backend ở production từ chối khởi động khi thiếu key hoặc sai tên mô hình, nên kiểm trước khi đụng tới bản đang chạy.
# Chỉ lệnh "up" gọi hàm này: rollback, backup, logs, psql, admin phải dùng được cả khi cấu hình AI đang hỏng.
check_gemini() {
  [ -n "${GEMINI_API_KEY:-}" ] || { echo "✗ deploy/.env thiếu GEMINI_API_KEY (bắt buộc) — chưa build, bản đang chạy giữ nguyên"; return 1; }
  [ -n "${GEMINI_MODEL:-}" ] || return 0
  local m
  for m in $GEMINI_MODELS; do [ "$GEMINI_MODEL" != "$m" ] || return 0; done
  echo "✗ GEMINI_MODEL='$GEMINI_MODEL' trong deploy/.env không hợp lệ — để trống hoặc chọn một trong: $GEMINI_MODELS"; return 1
}
health() {
  for i in $(seq 1 30); do
    if curl -fsS "https://$DOMAIN/healthz" >/dev/null 2>&1; then echo "✓ https://$DOMAIN/healthz phản hồi"; return 0; fi
    sleep 4
  done
  echo "✗ Không gọi được https://$DOMAIN/healthz sau 2 phút — xem: ./deploy/deploy.sh logs api"; return 1
}

cmd="${1:-up}"; shift || true
case "$cmd" in
  up)
    check_gemini
    export TAG="$(git rev-parse --short HEAD)"
    echo "▶ Deploy $TAG"
    $C build api web migrate
    $C up -d postgres
    $C run --rm migrate
    $C up -d api web caddy
    # Caddyfile gắn kiểu bind mount một file: git pull thay file mới (inode mới) nên container vẫn đọc
    # bản cũ. Khởi động lại caddy để nhận header/cấu hình mới (gián đoạn khoảng 1 giây).
    $C restart caddy >/dev/null
    health
    echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) $TAG $(git log -1 --format=%s | cut -c1-80)" >> "$HIST"
    docker image prune -f >/dev/null ;;
  rollback)
    tag="${1:?Thiếu tag. Xem: ./deploy/deploy.sh history}"
    docker image inspect "worktrack-api:$tag" >/dev/null 2>&1 || { echo "✗ Không còn ảnh worktrack-api:$tag"; exit 1; }
    echo "▶ Quay về $tag (CSDL giữ nguyên — migration chỉ đi tiến)"
    TAG="$tag" $C up -d --no-build api web
    health
    echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) $tag ROLLBACK" >> "$HIST" ;;
  history) tail -n 20 "$HIST" 2>/dev/null || echo "(chưa có)" ;;
  admin)
    email="$(printf %s "${1:?Thiếu email}" | tr "[:upper:]" "[:lower:]" | tr -d "[:space:]")"; name="${2:?Thiếu họ tên}"; role="${3:-admin}"
    case "$role" in admin|ceo) ;; *) echo "✗ Vai trò chỉ admin hoặc ceo (người khác do Admin tạo trên giao diện)"; exit 1;; esac
    token="$(openssl rand 32 | base64 | tr '+/' '-_' | tr -d '=\n')"
    $C exec -T postgres psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
      -v email="$email" -v name="$name" -v role="$role" -v token="$token" <<'SQL'
INSERT INTO app_user (email, full_name, role_id, activation_token_hash, activation_expires_at)
VALUES (:'email', :'name', (SELECT id FROM role WHERE code = :'role'),
        sha256(convert_to(:'token', 'UTF8')), now() + interval '72 hours')
ON CONFLICT (lower(email)) DO UPDATE
   SET activation_token_hash = EXCLUDED.activation_token_hash,
       activation_expires_at = EXCLUDED.activation_expires_at
 WHERE app_user.status = 'pending';
SQL
    echo "Mở link sau (hạn 72 giờ) để đặt mật khẩu cho $email:"
    echo "  https://$DOMAIN/activate?token=$token" ;;
  backup)
    mkdir -p backups
    f="backups/worktrack-$(date +%Y%m%d-%H%M).dump"
    # Ghi ra file tạm, xong mới đổi tên: file .dump nào có mặt cũng là bản đầy đủ.
    trap 'rm -f "$f.tmp"' EXIT
    $C exec -T postgres pg_dump -Fc -U "$POSTGRES_USER" "$POSTGRES_DB" > "$f.tmp" \
      || { echo "✗ Sao lưu thất bại — không tạo file mới, các bản cũ giữ nguyên"; exit 1; }
    mv "$f.tmp" "$f"
    ls -1t backups/*.dump | tail -n +15 | xargs -r rm --
    echo "✓ $f" ;;
  logs) $C logs --tail=200 -f "${1:-api}" ;;
  psql) $C exec postgres psql -U "$POSTGRES_USER" "$POSTGRES_DB" ;;
  *) sed -n '2,12p' "$0"; exit 1 ;;
esac
