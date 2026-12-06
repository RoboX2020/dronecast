# Streaming from a DJI camera drone (DJI Fly)

DJI Fly can push the live feed straight to the Dronecast server, no laptop
relay needed.

1. Start the Dronecast server, open `/go-live`, and claim a stream name.
   You get one RTMP address:
   `rtmp://<computer-ip>:1935/live/<your-name>?key=<secret>`
2. In DJI Fly: profile/Settings (…) -> Transmission -> Livestreaming platforms
   -> choose **RTMP**.
3. Enter your RTMP address from the go-live page, key included.
4. Start the livestream in the app. The viewer page goes LIVE within a few
   seconds.

Notes:
- The phone/controller needs a route to the server (same network, or the
  deployed public server). Streaming over 4G/5G from the field requires the
  deployed server or a tunnel.
- Keep the resolution on Auto in DJI Fly; cellular upload is the usual
  bottleneck.
