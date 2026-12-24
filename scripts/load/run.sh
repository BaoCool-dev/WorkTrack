#!/usr/bin/env bash
# Chạy MỘT lần đo trọn vẹn: khởi động lại api → lấy token mới → k6 → thu log API, docker stats, CPU máy phát tải.
#   LOAD_PASSWORD=… WORK=<thư mục ngoài repo> scripts/load/run.sh <tên lần đo> <số VU> <giây tăng tải> <giây giữ> [kpi]
# "kpi": giữa giai đoạn giữ chạy thêm kanban-sync-latency.mjs (cần KPI_MANAGER_PASSWORD, KPI_MEMBER_PASSWORD, KPI_OUT).
set -euo pipefail
TEMP_IP=172.197.220.54            # máy chủ TẠM. Không đổi thành máy chủ thật.
REAL_HOST=worktrackvn.com REAL_IP=172.197.178.142
HOST=172-197-220-54.sslip.io
KEY="${LOAD_SSH_KEY:-$HOME/.ssh/worktrack_load}"
NAME="${1:?tên}" VUS="${2:?VU}" RAMP="${3:?ramp}" HOLD="${4:?hold}" KPI="${5:-}"
: "${LOAD_PASSWORD:?}" "${WORK:?}"
HERE="$(cd "$(dirname "$0")" && pwd)"; D="$WORK/$NAME"; mkdir -p "$D"; umask 077

check_target() { # chỉ hỏi DNS, không gửi gì tới máy chủ thật
  local ip; ip="$(dig +short "$HOST" | tail -1)"
  echo "Đích: $HOST → $ip (máy tạm $TEMP_IP)"
  [ "$ip" = "$TEMP_IP" ] && [ "$ip" != "$REAL_IP" ] || { echo "✗ Sai IP đích, dừng"; exit 1; }
  ! dig +short "$REAL_HOST" | grep -qx "$TEMP_IP" || { echo "✗ $REAL_HOST trỏ tới máy tạm, dừng"; exit 1; }
}
remote() { ssh -i "$KEY" -o ServerAliveInterval=15 "azureuser@$TEMP_IP" "$@"; }

check_target
scp -q -i "$KEY" "$HERE/login.py" "azureuser@$TEMP_IP:/tmp/login.py"
remote 'cd /opt/worktrack/deploy && ./c.sh restart api >/dev/null 2>&1 </dev/null; for i in $(seq 40); do curl -fsS -m 3 https://'$HOST'/healthz >/dev/null 2>&1 && exit 0; sleep 1; done; exit 1'
COUNTS="select json_build_object('user',(select count(*) from app_user),'project',(select count(*) from project),'task',(select count(*) from task),'time_log',(select count(*) from time_log),'task_move_history',(select count(*) from task_move_history),'activity_log',(select count(*) from activity_log),'notification',(select count(*) from notification))"
rows() { remote "cd /opt/worktrack/deploy && ./c.sh exec -T postgres psql -U worktrack -d worktrack -Atc \"$COUNTS\" </dev/null"; }
rows > "$D/rows-before.json"
trap 'rm -f "$D/tokens.json"; kill $(jobs -p) 2>/dev/null || true' EXIT
printf '%s\n' "$LOAD_PASSWORD" | remote 'read -r LOAD_PASSWORD; export LOAD_PASSWORD; docker run --rm --network worktrack_default -e LOAD_PASSWORD -v /tmp/login.py:/login.py:ro python:3-alpine python /login.py' > "$D/tokens.json"

SECS=$((RAMP + HOLD + 20))
remote "timeout $SECS bash -c 'while :; do t=\$(date +%s%3N); docker stats --no-stream --format \"{{.Name}},{{.CPUPerc}},{{.MemUsage}}\" | sed \"s/^/\$t,/\"; sleep 3; done'" > "$D/docker-stats.csv" 2>/dev/null &
( while :; do printf '%s,%s\n' "$(date +%s)" "$(top -l 2 -n 0 -s 3 | awk '/CPU usage/{l=$0} END{print l}')"; sleep 2; done ) > "$D/mac-cpu.csv" &
if [ "$KPI" = kpi ]; then
  ( sleep $((RAMP + HOLD / 3)); KPI_API="https://$HOST" KPI_RUNS=40 node "$HERE/../kpi/kanban-sync-latency.mjs" > "$D/kpi.log" 2>&1 ) &
fi

check_target
START="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
set +e
k6 run -e BASE_URL="https://$HOST" -e TOKENS_FILE="$D/tokens.json" -e VUS="$VUS" -e RAMP_S="$RAMP" -e HOLD_S="$HOLD" \
  -e THINK_MIN="${THINK_MIN:-3}" -e THINK_MAX="${THINK_MAX:-8}" -e OUT="$D/k6.json" --quiet --log-output="file=$D/k6.log" "$HERE/k6-200.js" | tee "$D/k6.txt"
echo "k6 exit ${PIPESTATUS[0]} (99 = có ngưỡng không đạt)" | tee "$D/exit.txt"
set -e
remote "cd /opt/worktrack/deploy && ./c.sh logs --no-log-prefix --since $START api </dev/null" | gzip > "$D/api.log.gz"
rows > "$D/rows-after.json"
rm -f "$D/tokens.json"
python3 "$HERE/analyze.py" "$D"
