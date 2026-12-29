"""Shows the player of this folder on a phone in the same WLAN, without publishing it.

pls phone    until Ctrl+C

Everybody in this network can open it meanwhile, but only what is in web/player.
"""

from __future__ import annotations

import argparse
import socket
import sys
from collections.abc import Sequence
from functools import partial
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PLAYER = Path(__file__).parents[1] / "web" / "player"
PORT = 8100  # always the same, so that the address on the phone stays valid
MEASURE_SECONDS = 5
# Reserved for documentation. Nothing is sent there, we only ask which way it would take.
_SOMEWHERE = ("192.0.2.1", 9)


def main(arguments: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="pls phone",
        description=__doc__,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.parse_args(arguments)
    try:
        server = PlayerServer(own_address(), PORT)
    except OSError as error:
        print(f"Cannot offer the player: {error}. Is pls phone already running?", file=sys.stderr)
        return 1
    with server:
        print("Open on the phone, in the same WLAN (Ctrl+C ends it):")
        print(f"  Player        {server.address}")
        print(f"  Measurements  {server.address}?measure={MEASURE_SECONDS}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("Ended.")
    return 0


class PlayerServer(ThreadingHTTPServer):
    # on Windows, a second server could take the same port without an error
    allow_reuse_address = False

    def __init__(self, host: str, port: int) -> None:
        super().__init__((host, port), partial(_Handler, directory=str(PLAYER)))

    @property
    def address(self) -> str:
        host, port = self.server_address[:2]
        return f"http://{host}:{port}/"


def own_address() -> str:
    """Address of this computer in the local network."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
        probe.connect(_SOMEWHERE)
        return str(probe.getsockname()[0])


class _Handler(SimpleHTTPRequestHandler):
    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")  # otherwise the phone shows an old build
        super().end_headers()

    def list_directory(self, path: object) -> None:
        self.send_error(HTTPStatus.NOT_FOUND)

    def log_message(self, format: str, *args: object) -> None:
        pass  # each file of the page would be a line


if __name__ == "__main__":
    sys.exit(main())
