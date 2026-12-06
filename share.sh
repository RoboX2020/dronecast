#!/usr/bin/env bash
# Share the local stream publicly with a free Cloudflare quick tunnel.
# No account, no card. The URL changes every run - send it to your viewers.
# Usage: ./share.sh
set -euo pipefail

if ! command -v cloudflared >/dev/null; then
  echo "Install cloudflared first: https://github.com/cloudflare/cloudflared/releases"
  exit 1
fi

echo "Starting a public tunnel to the viewer server on :8080 ..."
echo "Look for the https://....trycloudflare.com URL below and send THAT to viewers."
cloudflared tunnel --url http://localhost:8080
