#!/usr/bin/env bash
# Start the Dronecast server locally: MediaMTX (ingest + HLS) and the viewer server.
# Usage: ./run-local.sh
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -x ./mediamtx ]; then
  echo "mediamtx binary not found. Download it from https://github.com/bluenviron/mediamtx/releases"
  echo "and place the 'mediamtx' binary in this folder."
  exit 1
fi

export DRONECAST_PORT="${PORT:-8080}"
sed "s|\${DRONECAST_PORT}|$DRONECAST_PORT|" mediamtx.yml > .mediamtx.rendered.yml
./mediamtx .mediamtx.rendered.yml &
MTX=$!
trap 'kill $MTX 2>/dev/null || true' EXIT

PORT="$DRONECAST_PORT" node server.mjs &
WEB=$!
trap 'kill $MTX $WEB 2>/dev/null || true' EXIT

echo ""
echo "Dronecast is up."
echo "  Viewer page (this network):  http://localhost:$DRONECAST_PORT"
echo "  Publish RTMP here:           rtmp://localhost:1935/live/drone"
echo ""
wait
