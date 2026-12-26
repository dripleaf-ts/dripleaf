#!/usr/bin/env bash
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
sha1=33680f5f2ac32864d6d7cf5e56a705fdb3e05f4c
port=${MC_PORT:-25565}
work=$(mktemp -d)
server_pid=

cleanup() {
  if [[ -n "$server_pid" ]]; then
    kill "$server_pid" 2>/dev/null || true
    wait "$server_pid" 2>/dev/null || true
  fi
  rm -rf "$work"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

curl -fsSLo "$work/server.jar" "https://piston-data.mojang.com/v1/objects/$sha1/server.jar"
printf '%s  %s\n' "$sha1" "$work/server.jar" | sha1sum -c
cat >"$work/eula.txt" <<'EOF'
eula=true
EOF
cat >"$work/server.properties" <<EOF
server-ip=127.0.0.1
server-port=$port
online-mode=false
enable-command-block=true
spawn-protection=0
op-permission-level=4
EOF
python3 - "$work/ops.json" <<'PY'
import hashlib, json, sys, uuid
name = "DripleafSmoke"
raw = bytearray(hashlib.md5(f"OfflinePlayer:{name}".encode()).digest())
raw[6] = raw[6] & 0x0f | 0x30
raw[8] = raw[8] & 0x3f | 0x80
with open(sys.argv[1], "w") as f:
    json.dump([{"uuid": str(uuid.UUID(bytes=bytes(raw))), "name": name, "level": 4, "bypassesPlayerLimit": False}], f)
PY

(
  cd "$work"
  exec java -Xms1G -Xmx1G -jar server.jar nogui >server.log 2>&1
) &
server_pid=$!
ready=false
for _ in $(seq 1 180); do
  if [[ -f "$work/server.log" ]] && grep -q 'Done (' "$work/server.log"; then
    ready=true
    break
  fi
  if ! kill -0 "$server_pid" 2>/dev/null; then
    cat "$work/server.log"
    echo "Vanilla server exited before becoming ready" >&2
    exit 1
  fi
  sleep 1
done
if [[ "$ready" != true ]]; then
  cat "$work/server.log"
  echo "Timed out waiting for vanilla server readiness" >&2
  exit 1
fi

cd "$root"
if [[ ${1:-} == --packet-parity ]]; then
  (
    cd "$work"
    classpath="versions/26.3/server-26.3.jar:$(find libraries -name '*.jar' | paste -sd:)"
    if ! java -cp "$classpath" net.minecraft.data.Main --reports --output reports >reports.log 2>&1; then
      cat reports.log >&2
      exit 1
    fi
  )
  bun scripts/packet-parity.ts "$work/reports/reports/packets.json" "$port"
else
  DRIPLEAF_INTEGRATION=1 MC_HOST=127.0.0.1 MC_PORT="$port" bun test tests/integration/join.test.ts
fi
