#!/bin/sh
set -e
PORT="${PORT:-8080}"
export PORT
export DRONECAST_PORT="$PORT"
sed "s|\${DRONECAST_PORT}|$PORT|" /app/mediamtx.yml > /tmp/mediamtx.rendered.yml
mediamtx /tmp/mediamtx.rendered.yml &
exec node /app/server.mjs
