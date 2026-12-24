#!/usr/bin/env python3
"""Đăng nhập các tài khoản đo tải và in JSON token ra stdout. Chạy TRÊN máy chủ tạm, trong mạng Docker:

  docker run --rm -i --network worktrack_default -e LOAD_PASSWORD -v "$PWD/login.py:/login.py:ro" \
    python:3-alpine python /login.py > tokens.json

Vì sao gọi thẳng api:8080: login giới hạn theo IP (10 lượt, hồi 1 lượt/6 giây), 200 tài khoản từ một máy
sẽ bị 429. Mỗi tài khoản mang một X-Forwarded-For riêng, giống 200 người ở 200 địa chỉ. Không nới giới hạn.
Mật khẩu chỉ đọc từ biến môi trường LOAD_PASSWORD; token là bí mật, không để trong repo.
"""
import json
import os
import random
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor

API = os.environ.get("LOAD_API", "http://api:8080") + "/api/v1"
N = int(os.environ.get("LOAD_USERS", "200"))
PW = os.environ["LOAD_PASSWORD"]


def call(method, path, headers, body=None):
    req = urllib.request.Request(API + path, method=method, headers={"Content-Type": "application/json", **headers},
                                 data=None if body is None else json.dumps(body).encode())
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def login(i):
    email = f"load{i:03d}@load.worktrack.local"
    s = call("POST", "/auth/login", {"X-Forwarded-For": f"10.99.{i // 250}.{i % 250 + 1}"}, {"email": email, "password": PW})
    items = call("GET", "/projects?pageSize=100", {"Authorization": "Bearer " + s["accessToken"]})["items"]
    mine = sorted((p for p in items if p["name"].startswith("Dự án đo tải")), key=lambda p: p["name"])
    role = s["user"]["role"]
    # CEO xem được mọi dự án: chia mỗi người một bảng. Manager/Member chỉ thấy đúng dự án của mình.
    p = mine[(i - 1) % len(mine)] if role == "ceo" else mine[0]
    return {"email": email, "role": role, "userId": s["user"]["id"], "projectId": p["id"], "token": s["accessToken"]}


with ThreadPoolExecutor(2) as ex:  # bcrypt tốn CPU, máy chủ chỉ có 2 vCPU
    out = list(ex.map(login, range(1, N + 1)))
# Xếp xen kẽ theo tỷ lệ vai trò để chạy ít VU vẫn đủ vai trò: đầu danh sách là 1 CEO, 1 Manager, rồi Member.
# Xáo trộn trong từng vai trò (cố định theo seed) để 50 VU đầu không dồn hết vào dự án lớn.
ranked = []
for role in ("ceo", "manager", "member"):
    group = [u for u in out if u["role"] == role]
    random.Random(2026).shuffle(group)
    ranked += [(i / len(group), u) for i, u in enumerate(group)]
out = [u for _, u in sorted(ranked, key=lambda x: x[0])]
json.dump(out, sys.stdout)
print(f"{len(out)} token: " + ", ".join(f"{r}={sum(u['role'] == r for u in out)}" for r in ("ceo", "manager", "member")), file=sys.stderr)
