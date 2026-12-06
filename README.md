# Dronecast

Live drone streaming for everyone, YouTube-live style. Anyone can start a
stream, many pilots can broadcast at once, and viewers open a home page,
pick a stream, and watch in the browser. No accounts, no paid services, no
app installs.

## How it works

```
 drone app / Tello relay --RTMP(+key)--> MediaMTX --HLS--> viewer pages (any browser)
```

- [MediaMTX](https://github.com/bluenviron/mediamtx) (free, open source)
  receives each RTMP stream and turns it into HLS.
- `server.mjs` (Node, no dependencies) serves the pages, issues stream keys,
  and authenticates publishers through MediaMTX's external auth hook.
- Three pages: `/` (home: grid of every live stream), `/go-live` (claim a
  name, get your RTMP address), `/watch/<name>` (the player).

## Run it locally (same Wi-Fi as your viewers)

1. Download the MediaMTX binary for your machine from
   https://github.com/bluenviron/mediamtx/releases and put `mediamtx` in this
   folder (or use `docker compose up`).
2. `./run-local.sh`
3. Home page: `http://<your-computer-ip>:8080`

## Share it publicly, free, no account

1. Install `cloudflared`: https://github.com/cloudflare/cloudflared/releases
2. With the server running: `./share.sh`
3. Send people the `https://....trycloudflare.com` URL it prints.

The quick-tunnel URL changes every run, so send a fresh link each session.
Expect a few seconds of delay (normal for HLS). One tunnel URL carries the
home page, go-live page, and all streams.

### Optional: a stable directory page

Free hosts forward HTTP only, so RTMP ingest must always reach a machine you
control (your laptop). You can still give viewers one stable address by
deploying this same app to any free HTTP host as a *directory* and letting
field sessions announce themselves to it:

1. Deploy the Docker image (`deploy/Dockerfile`) to your host with env var
   `SESSION_TOKEN=<pick a long random string>`.
2. Before a session, on the laptop:
   ```sh
   export DRONECAST_DIRECTORY="https://<your-directory-host>"
   export DRONECAST_SESSION_TOKEN="<same token>"
   ./share.sh
   ```
3. `share.sh` heartbeats the session URL to the directory every 60s; the
   directory home page lists it while it is live and drops it ~2.5 minutes
   after the tunnel stops. Several laptops can register at once.

## Start a stream (anyone)

1. Open `/go-live`, pick a stream name.
2. You get ONE RTMP address like
   `rtmp://<server>:1935/live/<your-name>?key=<secret>` - paste it into your
   streaming app. The key is shown once; anyone who has it can publish to
   your stream name.
3. Your stream appears on the home page within seconds, titled however you
   named it.

Works with anything that speaks RTMP:

- **DJI camera drones (DJI Fly)**: Settings -> Transmission -> Livestreaming
  -> RTMP, paste the address. See `broadcaster/DJI-FLY-SETUP.md`.
- **DJI Tello / Tello EDU**: connect a laptop to the Tello Wi-Fi and run
  `python3 broadcaster/tello_relay.py <your-rtmp-address>` (needs ffmpeg).
- **Phones (Larix Broadcaster), OBS, GoPro**: same RTMP address.

## Watch a stream

Open the home page, click a stream. That's it. Or open a watch link directly.

## Deploy it (later, optional)

`deploy/` has a Dockerfile and a `fly.toml` for Fly.io's free allowance
(Fly asks for a card on file even on the free tier). Render's free web tier
also runs the image as a directory page (HTTP only - fine for a directory,
not for RTMP ingest). Oracle Cloud's Always Free VM is the truly card-free
option for full 24/7 ingest. Until then, the laptop + tunnel setup above
costs exactly nothing.

## Notes and limits (v2)

- Stream names are first-come, stored in `data/streams.json`. There is no
  account system and no moderation tooling - it is a platform for friends
  and club members who have the link, not the open internet.
- Reads (watching) are open to anyone with the URL. Publishing needs a key.
- Stream registry is a plain JSON file; delete `data/streams.json` to reset
  all names and keys.
