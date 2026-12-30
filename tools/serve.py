"""Offers the player of this folder to this computer and to phones in the same WLAN,
without publishing it, and writes down what happens there.

pls serve    until Ctrl+C

The first part of the address is a name for the log, choose any:
http://.../flicker-test/ writes to logs/current/flicker-test/log.txt

Everybody in this network can open the player meanwhile, but only what is in web/player,
and write to these logs.
"""

from __future__ import annotations

import argparse
import io
import json
import socket
import sys
import time
from collections.abc import Sequence
from datetime import datetime
from functools import partial
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from bigbang import logbook
from bigbang.logbook import Event, Logbook

PLAYER = Path(__file__).parents[1] / "web" / "player"
PORT = 8100  # always the same, so that the address on the phone stays valid
MEASURE_SECONDS = 5
UNNAMED = "unnamed"
MAX_REPORT_BYTES = 1_000_000
MAX_PICTURE_BYTES = 20_000_000
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
MAX_AGE_S = 24 * 60 * 60
# Only our server adds this, so the public player and the one from disk never send anything.
# The time is for phones, their own clock may be wrong.
LOG_SWITCH = '<meta name="log" content="log" data-time="{time_ms:.0f}">'
_HEAD = "<head>"
# Reserved for documentation. Nothing is sent there, we only ask which way it would take.
_SOMEWHERE = ("192.0.2.1", 9)


def main(arguments: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="pls serve",
        description=__doc__,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("--port", type=int, default=PORT, help="0 for any free one")
    parser.add_argument("--logs", type=Path, default=logbook.FOLDER, help="folder for the logs")
    options = parser.parse_args(arguments)
    if isinstance(sys.stdout, io.TextIOWrapper):
        sys.stdout.reconfigure(errors="replace")  # a phone may send what a terminal cannot show
    try:
        server = PlayerServer("", options.port)
    except OSError as error:
        print(f"Cannot offer the player: {error}. Is pls serve already running?", file=sys.stderr)
        return 1
    with server:
        try:
            # only now: if another server is running, these are its logs
            server.logbook = Logbook(options.logs)
        except OSError as error:
            print(f"Cannot start a new log: {error}. Is a file in it still open?", file=sys.stderr)
            return 1
        port = server.server_port
        print("Open in the browser (Ctrl+C ends it):")
        print(f"  PC            http://localhost:{port}/pc/")
        address = own_address()
        if address:
            phone = f"http://{address}:{port}/phone/"
            print(f"  Phone         {phone}   (in the same WLAN)")
            print(f"  Measurements  {phone}?measure={MEASURE_SECONDS}")
        print(f"Any other name works, too. Logs: {server.logbook.folder / 'NAME' / 'log.txt'}")
        print(flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("Ended.")
    return 0


class PlayerServer(ThreadingHTTPServer):
    # on Windows, a second server could take the same port without an error
    allow_reuse_address = False
    logbook: Logbook | None = None

    def __init__(self, host: str, port: int) -> None:
        super().__init__((host, port), partial(_Handler, directory=str(PLAYER)))


def own_address() -> str | None:
    """Address of this computer in the local network, None without a network."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
        try:
            probe.connect(_SOMEWHERE)
        except OSError:
            return None
        return str(probe.getsockname()[0])


def parse_report(body: bytes) -> list[Event]:
    """Raises ValueError if it does not come from our player."""
    now = time.time()
    try:
        return [
            Event(
                datetime.fromtimestamp(min(max(float(time_ms) / 1000, now - MAX_AGE_S), now)),
                int(tick),
                str(what),
                str(details),
            )
            for time_ms, tick, what, details in json.loads(body)
        ]
    except (TypeError, OverflowError, RecursionError) as error:
        raise ValueError(f"not a report: {error}") from error


# --- Internals ----------------------------------------------------------------


class _Handler(SimpleHTTPRequestHandler):
    def do_GET(self) -> None:
        name, path = self._split_path()
        if name is None:
            return
        if path in ("/", "/index.html"):
            self._send_page()
        else:
            self.path = path
            super().do_GET()

    def do_HEAD(self) -> None:
        self.send_error(HTTPStatus.METHOD_NOT_ALLOWED)

    def do_POST(self) -> None:
        body = self._read_body()
        if body is None:
            return
        name, path = self._split_path()
        if name is None:
            return
        assert isinstance(self.server, PlayerServer) and self.server.logbook
        logs = self.server.logbook
        _, _, kind = path.partition("/picture/")
        if path == "/log":
            if self._accepts("application/json", body, MAX_REPORT_BYTES):
                self._write_report(logs, name, body)
        elif logbook.is_name(kind):
            if self._accepts("image/png", body, MAX_PICTURE_BYTES):
                self._save_picture(logs, name, kind, body)
        else:
            self.send_error(HTTPStatus.NOT_FOUND)

    def _read_body(self) -> bytes | None:
        """Before any answer, also a refusal: if we close the connection with something
        left to read, Windows may cut it off before the answer has arrived.
        None if there is no telling its size or it is too large, which is answered here."""
        length = self.headers.get("Content-Length", "")
        if not length.isdecimal():
            self.send_error(HTTPStatus.BAD_REQUEST)
        elif int(length) > MAX_PICTURE_BYTES:
            self.send_error(HTTPStatus.REQUEST_ENTITY_TOO_LARGE)
        else:
            return self.rfile.read(int(length))
        return None

    def _accepts(self, content_type: str, body: bytes, max_bytes: int) -> bool:
        """If not, it is answered here."""
        # A page from elsewhere may only send these types if we allowed it, which we do not.
        if self.headers.get_content_type() != content_type:
            self.send_error(HTTPStatus.BAD_REQUEST)
        elif len(body) > max_bytes:
            self.send_error(HTTPStatus.REQUEST_ENTITY_TOO_LARGE)
        else:
            return True
        return False

    def _write_report(self, logs: Logbook, name: str, body: bytes) -> None:
        try:
            events = parse_report(body)
        except ValueError:
            self.send_error(HTTPStatus.BAD_REQUEST)
            return
        for line in logs.write(name, self.client_address[0], events):
            print(f"{name:<12}  {line}", flush=True)
        self.send_response(HTTPStatus.NO_CONTENT)
        self.end_headers()

    def _save_picture(self, logs: Logbook, name: str, kind: str, body: bytes) -> None:
        if not body.startswith(PNG_SIGNATURE):
            self.send_error(HTTPStatus.BAD_REQUEST)
            return
        file = logs.save_picture(name, kind, body)
        if file is None:
            self.send_error(HTTPStatus.INSUFFICIENT_STORAGE)
            return
        self._send(file, "text/plain")

    def _split_path(self) -> tuple[str | None, str]:
        """The name for the log and the path behind it. Without a name it is answered here."""
        address = urlsplit(self.path)
        name, slash, path = address.path.lstrip("/").partition("/")
        if name and not logbook.is_name(name.lower()):
            self.send_error(HTTPStatus.NOT_FOUND)
        elif not slash:
            query = f"?{address.query}" if address.query else ""
            self.send_response(HTTPStatus.FOUND)
            self.send_header("Location", f"/{name or UNNAMED}/{query}")
            self.end_headers()
        else:
            return name.lower(), f"/{path}"
        return None, ""

    def _send_page(self) -> None:
        page = (PLAYER / "index.html").read_text(encoding="utf-8")
        switch = LOG_SWITCH.format(time_ms=time.time() * 1000)
        self._send(page.replace(_HEAD, _HEAD + switch, 1), "text/html")

    def _send(self, text: str, content_type: str) -> None:
        content = text.encode()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", f"{content_type}; charset=utf-8")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")  # otherwise the phone shows an old build
        super().end_headers()

    def list_directory(self, path: object) -> None:
        self.send_error(HTTPStatus.NOT_FOUND)

    def log_message(self, format: str, *args: object) -> None:
        pass  # each file of the page would be a line


if __name__ == "__main__":
    sys.exit(main())
