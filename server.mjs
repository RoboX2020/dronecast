// Dronecast server: viewer pages + stream registry + MediaMTX auth hook, all on one port.
// - GET  /               home: grid of live streams
// - GET  /watch/<name>   player page
// - GET  /go-live        start-a-stream page (returns RTMP URL + stream key)
// - GET  /api/streams    JSON list of currently-live streams and remote sessions
// - POST /api/streams    claim a stream name, returns its secret key
// - POST /api/session    register/refresh a remote session (directory mode; needs SESSION_TOKEN)
// - POST /api/auth       MediaMTX external auth hook (localhost only)
// - /hls/*               proxied to MediaMTX HLS
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const PORT = process.env.PORT || 8080;
const HLS_HOST = process.env.HLS_HOST || "127.0.0.1";
const HLS_PORT = process.env.HLS_PORT || 8888;
const MTX_API = process.env.MTX_API || "http://127.0.0.1:9997";
const SESSION_TOKEN = process.env.SESSION_TOKEN || "";
const ROOT = path.dirname(new URL(import.meta.url).pathname);
const WEB_DIR = path.join(ROOT, "web");
const DATA_DIR = path.join(ROOT, "data");
const STORE = path.join(DATA_DIR, "streams.json");

const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".m3u8": "application/vnd.apple.mpegurl", ".ts": "video/mp2t", ".m4s": "video/iso.segment", ".svg": "image/svg+xml" };

function loadStore() {
  try { return JSON.parse(fs.readFileSync(STORE, "utf8")); } catch { return {}; }
}
function saveStore(s) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(STORE, JSON.stringify(s, null, 2));
}
function readBody(req) {
  return new Promise((resolve) => {
    let b = "";
    req.on("data", (c) => { b += c; if (b.length > 1e5) req.destroy(); });
    req.on("end", () => resolve(b));
  });
}
function send(res, code, obj) {
  res.writeHead(code, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(obj));
}

// MediaMTX calls this for every publish and read. Publish to live/<name> needs
// the key issued by POST /api/streams; reads are open to everyone.
async function handleAuth(req, res) {
  const ip = req.socket.remoteAddress;
  if (ip !== "127.0.0.1" && ip !== "::1" && ip !== "::ffff:127.0.0.1") return send(res, 403, {});
  let body;
  try { body = JSON.parse(await readBody(req)); } catch { return send(res, 400, {}); }
  if (body.action === "read" || body.action === "api" || body.action === "metrics") return send(res, 200, {});
  if (body.action !== "publish") return send(res, 403, {});
  const m = /^live\/([a-z0-9][a-z0-9-]{1,31})$/.exec(body.path || "");
  if (!m) return send(res, 403, {});
  const key = new URLSearchParams(body.query || "").get("key") || "";
  const store = loadStore();
  const rec = store[m[1]];
  if (!rec) return send(res, 403, {}); // unknown name: claim it on /go-live first
  const hash = crypto.createHash("sha256").update(key).digest("hex");
  if (hash !== rec.keyHash) return send(res, 403, {});
  return send(res, 200, {});
}

async function listLive() {
  const store = loadStore();
  try {
    const r = await fetch(`${MTX_API}/v3/paths/list`);
    const data = await r.json();
    return (data.items || [])
      .filter((p) => p.ready && /^live\//.test(p.name))
      .map((p) => {
        const name = p.name.slice(5);
        return { name, title: (store[name] && store[name].title) || name, watchUrl: `/watch/${name}` };
      });
  } catch {
    return [];
  }
}

// Remote sessions: a dronecast instance running on a laptop in the field can
// announce its public URL here so this page lists it. Heartbeat every 60s;
// entries expire 150s after the last heartbeat. In-memory only: on restart
// they re-register within a minute.
const sessions = new Map(); // url -> { url, label, at }
function liveSessions() {
  const now = Date.now();
  for (const [u, s] of sessions) if (now - s.at > 150_000) sessions.delete(u);
  return [...sessions.values()].map(({ url, label }) => ({ url, label }));
}

async function registerSession(req, res) {
  if (!SESSION_TOKEN) return send(res, 404, { error: "session registry disabled" });
  let body;
  try { body = JSON.parse(await readBody(req)); } catch { return send(res, 400, { error: "bad json" }); }
  if (String(body.token || "") !== SESSION_TOKEN) return send(res, 403, { error: "bad token" });
  const u = String(body.url || "").slice(0, 200);
  let parsed;
  try { parsed = new URL(u); } catch { return send(res, 400, { error: "bad url" }); }
  if (parsed.protocol !== "https:") return send(res, 400, { error: "url must be https" });
  const base = parsed.origin;
  const label = String(body.label || "").slice(0, 80) || base;
  sessions.set(base, { url: base, label, at: Date.now() });
  return send(res, 200, { ok: true });
}

async function createStream(req, res) {
  let body;
  try { body = JSON.parse(await readBody(req)); } catch { return send(res, 400, { error: "bad json" }); }
  const name = String(body.name || "").toLowerCase();
  const title = String(body.title || "").slice(0, 80) || name;
  if (!/^[a-z0-9][a-z0-9-]{1,31}$/.test(name)) return send(res, 400, { error: "name must be 2-32 chars of a-z 0-9 and dashes" });
  const store = loadStore();
  if (store[name]) return send(res, 409, { error: "that name is taken" });
  const key = crypto.randomBytes(12).toString("base64url");
  store[name] = { title, keyHash: crypto.createHash("sha256").update(key).digest("hex"), created: new Date().toISOString() };
  saveStore(store);
  const host = (req.headers.host || "localhost").split(":")[0];
  return send(res, 201, {
    name, title, key,
    rtmpUrl: `rtmp://${host}:1935/live/${name}?key=${key}`,
    watchPath: `/watch/${name}`,
  });
}

function serveFile(res, file) {
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("not found");
    return;
  }
  res.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const p = url.pathname;

  if (p === "/api/auth" && req.method === "POST") return handleAuth(req, res);
  if (p === "/api/session" && req.method === "POST") return registerSession(req, res);
  if (p === "/api/streams" && req.method === "GET") return send(res, 200, { streams: await listLive(), sessions: liveSessions() });
  if (p === "/api/streams" && req.method === "POST") return createStream(req, res);

  if (p.startsWith("/hls/")) {
    const upstream = http.request(
      { host: HLS_HOST, port: HLS_PORT, path: p.slice(4) + url.search, method: req.method },
      (up) => {
        const headers = { ...up.headers };
        delete headers["transfer-encoding"];
        delete headers["connection"];
        if (headers.location && headers.location.startsWith("/")) headers.location = "/hls" + headers.location;
        if (headers["set-cookie"]) headers["set-cookie"] = [].concat(headers["set-cookie"]).map((c) => c.replace(/; Secure/gi, ""));
        headers["cache-control"] = "no-store";
        headers["access-control-allow-origin"] = "*";
        if (MIME[path.extname(p)]) headers["content-type"] = MIME[path.extname(p)];
        res.writeHead(up.statusCode, headers);
        up.pipe(res);
      }
    );
    upstream.on("error", () => { res.writeHead(502); res.end("stream server unreachable"); });
    upstream.end();
    return;
  }

  if (p === "/") return serveFile(res, path.join(WEB_DIR, "index.html"));
  if (p === "/go-live") return serveFile(res, path.join(WEB_DIR, "go-live.html"));
  if (p.startsWith("/watch/")) return serveFile(res, path.join(WEB_DIR, "watch.html"));
  return serveFile(res, path.join(WEB_DIR, p));
});

server.listen(PORT, () => console.log(`dronecast on http://localhost:${PORT}`));
