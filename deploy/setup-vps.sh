#!/usr/bin/env bash
# Chạy MỘT LẦN trên VPS Ubuntu 24.04 mới, bằng root:  bash setup-vps.sh
# Cài Docker, tường lửa, tạo user "deploy", khóa SSH cho GitHub Actions, khóa đọc repo (deploy key).
set -euo pipefail
apt-get update -y && apt-get install -y ca-certificates curl git ufw openssl
command -v docker >/dev/null || curl -fsSL https://get.docker.com | sh
ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443/tcp && ufw --force enable
id deploy >/dev/null 2>&1 || adduser --disabled-password --gecos "" deploy
usermod -aG docker deploy
mkdir -p /opt/worktrack && chown deploy:deploy /opt/worktrack
sudo -u deploy bash <<'U'
set -e
mkdir -p ~/.ssh && chmod 700 ~/.ssh
[ -f ~/.ssh/github_repo ] || ssh-keygen -t ed25519 -N "" -f ~/.ssh/github_repo -C "worktrack-vps-read"
[ -f ~/.ssh/actions ]     || ssh-keygen -t ed25519 -N "" -f ~/.ssh/actions -C "github-actions-deploy"
grep -qf ~/.ssh/actions.pub ~/.ssh/authorized_keys 2>/dev/null || cat ~/.ssh/actions.pub >> ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys
cat > ~/.ssh/config <<'C'
Host github.com
  IdentityFile ~/.ssh/github_repo
  IdentitiesOnly yes
C
ssh-keyscan -H github.com >> ~/.ssh/known_hosts 2>/dev/null
U
echo
echo "=== 1) Thêm khóa này vào GitHub: repo → Settings → Deploy keys → Add (KHÔNG tick Allow write) ==="
cat /home/deploy/.ssh/github_repo.pub
echo
echo "=== 2) Secret VPS_SSH_KEY cho GitHub Actions (dán TOÀN BỘ, kể cả dòng BEGIN/END) ==="
cat /home/deploy/.ssh/actions
echo
echo "Secret VPS_USER = deploy ; VPS_HOST = $(curl -fsS https://api.ipify.org || hostname -I | awk '{print $1}')"
