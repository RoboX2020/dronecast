#!/bin/sh
set -e
sed "s|\${DRONECAST_PORT}|${DRONECAST_PORT:-8080}|" /app/mediamtx.yml > /tmp/mediamtx.rendered.yml
mediamtx /tmp/mediamtx.rendered.yml &
exec node /app/server.mjs
