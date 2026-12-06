"""
Relay a DJI Tello's video feed to the Dronecast server.

The Tello broadcasts raw H.264 over UDP port 11111 once told to start
streaming. This script sends the SDK commands over Wi-Fi, then hands the
feed to ffmpeg, which republishes it to the RTMP server unchanged.

Setup:
  1. Connect this computer to the Tello's Wi-Fi network (TELLO-XXXXXX).
  2. Start the Dronecast server (see README).
  3. Run:  python3 tello_relay.py            # streams to localhost
      or:  python3 tello_relay.py rtmp://SERVER_IP:1935/live/drone

Needs ffmpeg installed. No Python packages required.
"""
import socket
import subprocess
import sys
import time

TELLO_ADDR = ("192.168.10.1", 8889)  # Tello's address on its own Wi-Fi network
VIDEO_PORT = 11111
DEFAULT_RTMP = "rtmp://localhost:1935/live/drone"


def send(cmd: str) -> bytes:
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
        sock.settimeout(5)
        sock.sendto(cmd.encode(), TELLO_ADDR)
        try:
            reply, _ = sock.recvfrom(1024)
            print(f"tello <- {cmd!r}: {reply!r}")
            return reply
        except socket.timeout:
            print(f"tello <- {cmd!r}: no reply (is this computer on the Tello Wi-Fi?)")
            sys.exit(1)


def main() -> None:
    rtmp = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_RTMP
    send("command")   # enter SDK mode
    send("streamon")  # start the video feed
    time.sleep(2)
    print(f"publishing to {rtmp}  (Ctrl+C to stop)")
    try:
        subprocess.run([
            "ffmpeg", "-hide_banner", "-loglevel", "warning",
            "-fflags", "nobuffer", "-flags", "low_delay",
            "-i", f"udp://0.0.0.0:{VIDEO_PORT}",
            "-c:v", "copy", "-f", "flv", rtmp,
        ])
    except KeyboardInterrupt:
        pass
    finally:
        send("streamoff")


if __name__ == "__main__":
    main()
