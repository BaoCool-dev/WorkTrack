#!/usr/bin/env python3
"""Gộp kết quả một lần đo (thư mục do run.sh tạo) thành summary.json: số đo k6 theo thao tác ở giai đoạn giữ,
thời gian xử lý phía máy chủ (duration_ms trong log API, cùng giai đoạn) và CPU/RAM."""
import gzip
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

d = Path(sys.argv[1])
k6 = json.loads((d / "k6.json").read_text())
M, cfg = k6["metrics"], k6["config"]
log = (d / "k6.log").read_text()
start = int(re.search(r"SCENARIO_START (\d+)", log).group(1))
lo, hi = start + cfg["rampS"] * 1000, start + (cfg["rampS"] + cfg["holdS"]) * 1000

U = r"[0-9a-f-]{36}"
ROUTES = [(m, re.compile(f"^/api/v1{p}$"), n) for m, p, n in [
    ("GET", f"/projects/{U}/board", "board"), ("GET", f"/projects/{U}/board/tasks", "board_tasks"),
    ("POST", f"/tasks/{U}/move", "task_move"), ("POST", f"/tasks/{U}/time-logs", "timelog_create"),
    ("POST", f"/tasks/{U}/subtasks", "subtask_create"), ("DELETE", f"/subtasks/{U}", "subtask_delete"),
    ("GET", "/me/notifications/unread-count", "notif_unread"), ("POST", f"/projects/{U}/tasks", "task_create"),
    ("PUT", f"/tasks/{U}", "task_update"), ("GET", f"/projects/{U}/reports", "report_project"),
    ("GET", "/reports/company", "report_company")]]


def pct(v, p):
    return sorted(v)[max(0, -(-len(v) * p // 100) - 1)] if v else None


def epoch_ms(iso):
    """Go bỏ số 0 cuối ở phần lẻ của giây nên độ dài thay đổi; tách riêng để chạy được trên Python cũ."""
    sec, _, frac = iso.rstrip("Z").partition(".")
    t = datetime.strptime(sec, "%Y-%m-%dT%H:%M:%S").replace(tzinfo=timezone.utc).timestamp()
    return t * 1000 + float("0." + (frac or "0")) * 1000


server, notes = {}, {}
for line in gzip.open(d / "api.log.gz", "rt"):
    try:
        e = json.loads(line)
    except ValueError:
        continue
    if e.get("msg") != "http request":
        if e.get("level") in ("WARN", "ERROR"):
            notes[e["msg"]] = notes.get(e["msg"], 0) + 1
        continue
    if not lo <= epoch_ms(e["time"]) <= hi:
        continue
    for m, rx, n in ROUTES:
        if e["method"] == m and rx.match(e["path"]):
            server.setdefault(n, []).append(e["duration_ms"])
            break


def val(metric, key):
    return M.get(metric, {}).get("values", {}).get(key)


r1 = lambda x: None if x is None else round(x, 1)
ops = {}
for n in [r[2] for r in ROUTES] + [None]:
    tag = f"name:{n},phase:hold" if n else "phase:hold"
    t = f"http_req_duration{{{tag}}}"
    s = server.get(n, []) if n else [x for v in server.values() for x in v]
    ops[n or "all"] = {"count": val(f"http_reqs{{{tag}}}", "count"), "p50": r1(val(t, "med")), "p95": r1(val(t, "p(95)")),
                       "p99": r1(val(t, "p(99)")), "max": r1(val(t, "max")), "failRate": val(f"http_req_failed{{{tag}}}", "rate"),
                       "serverCount": len(s), "serverP50": pct(s, 50), "serverP95": pct(s, 95), "serverMax": max(s, default=None)}

res = {}
for line in (d / "docker-stats.csv").read_text().splitlines():
    f = line.split(",")
    if len(f) < 4 or not f[0].isdigit() or not lo <= int(f[0]) <= hi:
        continue
    m = re.match(r"([\d.]+)(\w+)", f[3])
    mb = float(m[1]) * {"KiB": 1 / 1024, "MiB": 1, "GiB": 1024}.get(m[2], 0)
    res.setdefault(f[1].replace("worktrack-", "").replace("-1", ""), []).append((float(f[2].rstrip("%")), mb))
docker = {k: {"samples": len(v), "cpuAvg": r1(sum(x[0] for x in v) / len(v)), "cpuMax": max(x[0] for x in v),
              "ramAvgMiB": r1(sum(x[1] for x in v) / len(v)), "ramMaxMiB": r1(max(x[1] for x in v))} for k, v in res.items()}
mac = [100 - float(m[1]) for line in (d / "mac-cpu.csv").read_text().splitlines()
       if lo / 1000 <= int(line.split(",")[0]) <= hi / 1000 and (m := re.search(r"([\d.]+)% idle", line))]

out = {"run": d.name, "config": cfg, "holdFrom": lo, "holdTo": hi, "reqPerSec": r1(ops["all"]["count"] / cfg["holdS"]),
       "ops": ops, "errors": {k: val(f"{k}{{phase:hold}}", "count") or 0 for k in
                              ("http_409", "http_422", "http_429", "http_5xx", "http_no_response", "http_4xx_other")},
       "errorsWholeRun": {k: val(k, "count") or 0 for k in ("http_409", "http_422", "http_429", "http_5xx", "http_no_response", "http_4xx_other")},
       "ws": {"openOkRate": val("ws_open_ok", "rate"), "sessions": val("ws_sessions", "count"), "dropped": val("ws_dropped", "count") or 0,
              "events": val("ws_events", "count"), "connectP95": r1(val("ws_connecting", "p(95)"))},
       "docker": docker, "macCpu": {"avg": r1(sum(mac) / len(mac)) if mac else None, "max": r1(max(mac, default=0))},
       "apiWarnings": notes, "rowsBefore": json.loads((d / "rows-before.json").read_text()), "rowsAfter": json.loads((d / "rows-after.json").read_text())}
(d / "summary.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
print(json.dumps({k: out[k] for k in ("run", "reqPerSec", "errors", "errorsWholeRun", "ws", "docker", "macCpu", "apiWarnings", "rowsBefore")}, ensure_ascii=False))
for n, o in ops.items():
    print(f"{n:15} {o['count']!s:>6} p50={o['p50']} p95={o['p95']} max={o['max']} loi={o['failRate']} | server n={o['serverCount']} p50={o['serverP50']} p95={o['serverP95']}")
