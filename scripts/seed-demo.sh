#!/usr/bin/env bash
# Dữ liệu demo "dày" để thử giao diện (chạy SAU make seed). Nạp .env giống seed.sh, không in giá trị cấu hình.
# Chạy lại được: mỗi lần xóa dữ liệu demo cũ rồi tạo lại. Từ chối chạy khi APP_ENV=production.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi
if [[ "${APP_ENV:-}" == "production" ]]; then
  echo "✗ Không chạy dữ liệu demo khi APP_ENV=production." >&2; exit 1
fi
: "${DATABASE_URL:?Thiếu DATABASE_URL (xem .env.example)}"
command -v psql >/dev/null || { echo "✗ Chưa có psql — brew install postgresql@16" >&2; exit 1; }
psql "$DATABASE_URL" -X -q -v ON_ERROR_STOP=1 -f scripts/seed-demo.sql 2>&1 | grep -v '^DELETE'
echo "Mật khẩu mọi tài khoản demo (nv01…nv150@demo.worktrack.local) = mật khẩu của member@worktrack.local ở lần make seed gần nhất."
