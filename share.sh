#!/usr/bin/env bash
# Share the local stream publicly with a free Cloudflare quick tunnel.
# No account, no card. The URL changes every run.
#
# Usage: ./share.sh
#
# If DRONECAST_DIRECTORY and DRONECAST_SESSION_TOKEN are set, the session URL
# is also announced to the directory page (e.g. https://dronecast.example.com)
# so viewers find it there without you sending the link around:
#   export DRONECAST_DIRECTORY="https://dronecast.prajvalarora.com"
#   export DRONECAST_SESSION_TOKEN="<the token you set on the directory>"
set -euo pipefail

if ! command -v cloudflared >/dev/null; then
  echo "Install cloudflared first: https://github.com/cloudflare/cloudflared/releases"
  exit 1
fi

echo "Starting a public tunnel to the viewer server on :${PORT:-8080} ..."
LOG=$(mktemp)
cloudflared tunnel --url "http://localhost:${PORT:-8080}" >"$LOG" 2>&1 &
CF=$!
trap 'kill $CF 2>/dev/null || true; rm -f "$LOG"' EXIT

# Wait for the quick-tunnel URL to appear in the log.
URL=""
for _ in $(seq 1 30); do
  URL=$(grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' "$LOG" | head -1 || true)
  [ -n "$URL" ] && break
  sleep 1
done
if [ -z "$URL" ]; then
  echo "Could not get a tunnel URL. Full log:"; cat "$LOG"; exit 1
fi

echo ""
echo "Public URL (send this to viewers):  $URL"
echo ""

if [ -n "${DRONECAST_DIRECTORY:-}" ] && [ -n "${DRONECAST_SESSION_TOKEN:-}" ]; then
  announce() {
    curl -fsS -X POST "$DRONECAST_DIRECTORY/api/session" \
      -H 'content-type: application/json' \
      -d "{\"token\":\"$DRONECAST_SESSION_TOKEN\",\"url\":\"$URL\",\"label\":\"${DRONECAST_SESSION_LABEL:-Live now}\"}" \
      >/dev/null 2>&1 || echo "(directory announce failed - viewers can still use the URL above)"
  }
  announce
  echo "Announced to $DRONECAST_DIRECTORY - it will list this session while it is live."
  # Heartbeat: keep the session listed; it expires ~2.5 min after this stops.
  while kill -0 $CF 2>/dev/null; do sleep 60; announce; done &
else
  echo "Tip: set DRONECAST_DIRECTORY and DRONECAST_SESSION_TOKEN to auto-list this session on your directory page."
fi

wait $CF
