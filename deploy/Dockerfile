# All-in-one Dronecast image: MediaMTX + viewer server.
FROM bluenviron/mediamtx:1.22.1 AS mtx
FROM node:22-alpine
RUN apk add --no-cache tini
COPY --from=mtx /mediamtx /usr/local/bin/mediamtx
COPY mediamtx.yml /app/mediamtx.yml
COPY server.mjs /app/server.mjs
COPY web /app/web
WORKDIR /app
EXPOSE 8080 1935 8888 8889
COPY deploy/start.sh /app/start.sh
RUN chmod +x /app/start.sh
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["/app/start.sh"]
