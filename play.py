#!/usr/bin/env python3
"""Launch Liberty Soldier from the extracted folder, on this device only."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys
from urllib.parse import unquote, urlsplit
import webbrowser


ROOT = Path(__file__).resolve().parent
LOCAL = "127.0.0.1"
GAME_FILES = {"index.html", "logo.svg", *(p.name for p in ROOT.glob("*.css"))}


class GameServer(ThreadingHTTPServer):
    request_queue_size = 64


class StaticGame(SimpleHTTPRequestHandler):
    extensions_map = dict(SimpleHTTPRequestHandler.extensions_map, **{
        ".js": "text/javascript", ".ogg": "audio/ogg", ".webp": "image/webp",
        ".woff2": "font/woff2", ".json": "application/json",
    })

    def send_head(self):
        # Only the game's static files are served. No directory listings.
        name = unquote(urlsplit(self.path).path).lstrip("/") or "index.html"
        if not (name in GAME_FILES or name.startswith(("assets/", "sounds/", "js/"))):
            self.send_error(404)
            return None
        path = (ROOT / name).resolve()
        if ROOT not in path.parents or ".." in Path(name).parts or not path.is_file():
            self.send_error(404)
            return None
        if self.headers.get("Host", "") not in {
            f"{LOCAL}:{self.server.server_port}", f"localhost:{self.server.server_port}"
        }:
            self.send_error(400)
            return None
        return super().send_head()

    def log_request(self, code="-", size="-"):
        if str(code) not in {"200", "304"}:
            super().log_request(code, size)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8765, choices=range(1, 65536), metavar="PORT")
    parser.add_argument("--no-browser", action="store_true", help="Only start the local server")
    args = parser.parse_args()
    try:
        server = GameServer((LOCAL, args.port), partial(StaticGame, directory=str(ROOT)))
    except OSError as error:
        print(f"Could not open the game on port {args.port}. {error}", file=sys.stderr)
        print("Close an earlier copy or choose another port with --port.", file=sys.stderr)
        return 1
    with server:
        url = f"http://{LOCAL}:{server.server_port}/"
        print(f"Liberty Soldier is ready at {url}\nKeep this window open. Press Ctrl+C to stop.", flush=True)
        if not args.no_browser:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
