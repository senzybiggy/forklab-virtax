#!/usr/bin/env bash
# Zero-card Virtax host spike: prove (or disprove) that this host can run
# Virtax single-node and boot a machine. Designed for a GitHub Actions
# ubuntu-24.04 x64 runner (free on public repos), works on any Linux host
# with /dev/kvm + kernel >= 6.17 + passwordless sudo + SSH to itself.
# No secrets are printed; the operator API key stays in .virtax-state/.
set -u
cd "$(dirname "$0")/.."
WORK="${SPIKE_DIR:-$PWD/.spike}"
mkdir -p "$WORK"
fail=0
step() { echo; echo "=== $* ==="; }

step "host facts"
uname -a; cat /etc/os-release | head -3; nproc; free -h; df -h . | tail -1
ls -l /dev/kvm || { echo "NO /dev/kvm — host cannot run Virtax"; exit 3; }
KVER="$(uname -r)"; echo "kernel $KVER"
python3 - "$KVER" <<'PY' || { echo "kernel < 6.17"; exit 4; }
import re,sys
m=re.match(r"(\d+)\.(\d+)",sys.argv[1]); sys.exit(0 if (int(m.group(1)),int(m.group(2)))>=(6,17) else 1)
PY
sudo -n true && echo "passwordless sudo OK" || { echo "no passwordless sudo"; exit 5; }

step "ssh to self (virtax-install drives the host over SSH)"
if ! ssh -o BatchMode=yes -o StrictHostKeyChecking=no "$(whoami)@127.0.0.1" true 2>/dev/null; then
  sudo apt-get update -qq && sudo apt-get install -y -qq openssh-server >/dev/null
  mkdir -p ~/.ssh && chmod 700 ~/.ssh
  [ -f ~/.ssh/id_ed25519 ] || ssh-keygen -t ed25519 -N "" -f ~/.ssh/id_ed25519 -q
  cat ~/.ssh/id_ed25519.pub >> ~/.ssh/authorized_keys; chmod 600 ~/.ssh/authorized_keys
  sudo service ssh start || sudo systemctl start ssh || true
  sleep 2
fi
ssh -o BatchMode=yes -o StrictHostKeyChecking=no "$(whoami)@127.0.0.1" 'sudo -n true && echo ssh+sudo OK' || { echo "ssh-to-self failed"; exit 6; }

step "download virtax-install (checksum-verified by installer script)"
cd "$WORK"
curl -fsSL https://storage.googleapis.com/virtax-releases/install-virtax-install.sh | sh
./virtax-install init --example single-node

step "patch cluster.toml for this host"
IFACE="$(ip route show default | awk '{print $5; exit}')"
ADDR="$(ip -4 -o addr show dev "$IFACE" | awk '{split($4,a,"/"); print a[1]; exit}')"
echo "iface=$IFACE addr=$ADDR user=$(whoami)"
sed -i "s|ssh = .*|ssh = \"$(whoami)@127.0.0.1\"|" cluster.toml
sed -i "s|at = .*|at = \"$ADDR\"|" cluster.toml
sed -i "s|blocks = .*|blocks = [\"$ADDR/32\"]|g" cluster.toml
sed -i "s|outside = .*|outside = \"$IFACE\"|" cluster.toml
# Small pool: CI runners have ~14 GB disk. Real server: keep 64GiB+.
sed -i -E 's|size = "[0-9]+GiB"|size = "6GiB"|' cluster.toml
grep -E '^(ssh|at|outside|size|blocks)' cluster.toml || true
grep -A2 '\[\[ingress\]\]' cluster.toml || true
sed -i -E "s|addresses = \[.*\]|addresses = [\"$ADDR\"]|" cluster.toml

step "dry run"
./virtax-install up cluster.toml --dry-run || fail=1

step "install single-node cluster (DKMS builds virtax_host.ko here)"
timeout 1200 ./virtax-install up cluster.toml || fail=1
ls -la .virtax-state/ 2>/dev/null | sed 's/^/state: /'

step "vx node list"
curl -fsSL https://storage.googleapis.com/virtax-releases/install-vx.sh | sh || true
export PATH="$HOME/.local/bin:$PATH"
KEY_FILE="$(grep -rl . .virtax-state/ 2>/dev/null | grep -i 'api' | head -1 || true)"
if [ -n "${KEY_FILE:-}" ]; then export VIRTAX_API_KEY="$(cat "$KEY_FILE")"; fi
export VIRTAX_API="$ADDR"
vx node list || fail=1

step "ForkLab rehearsal on the real cluster"
cd "$OLDPWD" 2>/dev/null || cd ..
npm ci --ignore-scripts >/dev/null 2>&1 || npm install --ignore-scripts >/dev/null
npm run build >/dev/null && node dist/src/cli.js demo || fail=1

echo; echo "SPIKE RESULT: $([ $fail -eq 0 ] && echo PASS || echo FAIL-see-logs-above)"
exit $fail
