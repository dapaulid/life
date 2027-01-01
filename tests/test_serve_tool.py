from __future__ import annotations

import json
import threading
import time
from collections.abc import Iterator
from http.client import HTTPConnection, HTTPResponse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest
import serve
from serve import PLAYER, PNG_SIGNATURE, PlayerServer, parse_report

from bigbang import logbook, player
from bigbang.logbook import Logbook

JSON = "application/json"


@pytest.fixture
def server(tmp_path: Path) -> Iterator[PlayerServer]:
    with PlayerServer("127.0.0.1", 0) as server:
        server.logbook = Logbook(tmp_path)
        thread = threading.Thread(target=server.serve_forever, args=[0.01])
        thread.start()
        yield server
        server.shutdown()
        thread.join()


def get(server: PlayerServer, path: str) -> HTTPResponse:
    connection = HTTPConnection("127.0.0.1", server.server_port, timeout=10)
    connection.request("GET", path)
    return connection.getresponse()


def post(server: PlayerServer, path: str, body: str | bytes, content_type: str = JSON) -> int:
    connection = HTTPConnection("127.0.0.1", server.server_port, timeout=10)
    connection.request("POST", path, body, {"Content-Type": content_type})
    return connection.getresponse().status


def test_offers_the_player_always_fresh(server: PlayerServer) -> None:
    response = get(server, "/phone/?measure=5")
    assert response.status == 200
    assert response.headers["Cache-Control"] == "no-store"
    assert b'id="canvas"' in response.read()
    assert get(server, "/phone/main.css").status == 200


def test_links_find_the_server(server: PlayerServer) -> None:
    page = player.served_page(server.server_port)
    assert page == f"http://localhost:{server.server_port}/pc/"


def test_links_do_not_take_another_server_for_ours() -> None:
    with ThreadingHTTPServer(("127.0.0.1", 0), BaseHTTPRequestHandler) as other:
        thread = threading.Thread(target=other.serve_forever, args=[0.01])
        thread.start()
        assert player.served_page(other.server_port) is None
        other.shutdown()
        thread.join()
    assert player.served_page(other.server_port) is None  # now nobody is there


def test_only_our_server_switches_the_log_on(server: PlayerServer) -> None:
    assert '<meta name="log" content="log" data-time="1' in get(server, "/phone/").read().decode()
    assert 'name="log"' not in (PLAYER / "index.html").read_text(encoding="utf-8")


@pytest.mark.parametrize(
    ("path", "target"),
    [("/", "/unnamed/"), ("/?measure=5", "/unnamed/?measure=5"), ("/phone", "/phone/")],
)
def test_leads_to_a_name(server: PlayerServer, path: str, target: str) -> None:
    response = get(server, path)
    assert (response.status, response.headers["Location"]) == (302, target)


@pytest.mark.parametrize(
    "path",
    [
        "/../../README.md",
        "/%2e%2e/%2e%2e/README.md",
        "/phone/../../../README.md",
        "/phone/%2e%2e/%2e%2e/README.md",
        "/phone/..%5c..%5cREADME.md",
        "/phone/src/",
        "/main.css",
        "/nul/",
    ],
)
def test_offers_nothing_else(server: PlayerServer, path: str) -> None:
    # or it leads back to the player
    assert get(server, path).status in (404, 301)


def test_writes_what_the_player_reports(
    server: PlayerServer, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    assert post(server, "/Phone/log", json.dumps([[12.5, 7, "click", "at=1,2"]])) == 204
    log = (tmp_path / "current" / "phone" / "log.txt").read_text(encoding="utf-8")
    assert log.splitlines()[-1].endswith("      7  click     at=1,2")
    assert "at=1,2" in capsys.readouterr().out


@pytest.mark.parametrize(
    ("path", "body", "content_type", "status"),
    [
        ("/phone/log", "[]", "text/plain", 400),  # any page may send this
        ("/phone/other", "[]", JSON, 404),
        ("/phone/picture/", PNG_SIGNATURE, "image/png", 404),
        ("/phone/picture/..%5clook", PNG_SIGNATURE, "image/png", 404),
        ("/phone/picture/look", PNG_SIGNATURE, "text/plain", 400),
        ("/phone/picture/look", "<html>", "image/png", 400),
        ("/../log", "[]", JSON, 404),
        ("/phone/log", "no json", JSON, 400),
        ("/phone/log", "5", JSON, 400),
        ("/phone/log", "[[1, 2]]", JSON, 400),
        ("/phone/log", '[["x", 0, "a", "b"]]', JSON, 400),
        ("/phone/log", "[[NaN, 0, 0, 0]]", JSON, 400),
        ("/phone/log", "[[0, 1e999, 0, 0]]", JSON, 400),
    ],
)
def test_refuses_everything_else(
    server: PlayerServer,
    tmp_path: Path,
    path: str,
    body: str | bytes,
    content_type: str,
    status: int,
) -> None:
    assert post(server, path, body, content_type) == status
    assert not (tmp_path / "current" / "phone").exists()


def test_keeps_pictures_beside_the_log(
    server: PlayerServer, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(logbook, "MAX_PICTURES", 2)
    statuses = [
        post(server, "/phone/picture/look", PNG_SIGNATURE + bytes([i]), "image/png")
        for i in range(3)
    ]
    assert statuses == [200, 200, 507]
    pictures = sorted((tmp_path / "current" / "phone").iterdir())
    assert [path.name for path in pictures] == ["look-1.png", "look-2.png"]
    assert pictures[1].read_bytes() == PNG_SIGNATURE + b"\x01"


def test_no_event_is_in_the_future_or_long_ago() -> None:
    now = time.time()
    events = parse_report(
        json.dumps([[t * 1000, 0, "a", ""] for t in (now - 60, 1e15, 0)]).encode()
    )
    ages = [now - event.time.timestamp() for event in events]
    assert ages == pytest.approx([60, 0, serve.MAX_AGE_S], abs=1)


def test_refuses_too_much_before_reading_it(server: PlayerServer) -> None:
    connection = HTTPConnection("127.0.0.1", server.server_port, timeout=10)
    connection.putrequest("POST", "/phone/log")
    connection.putheader("Content-Type", JSON)
    connection.putheader("Content-Length", str(serve.MAX_PICTURE_BYTES + 1))
    connection.endheaders()
    assert connection.getresponse().status == 413


def test_a_report_may_not_be_as_large_as_a_picture(server: PlayerServer) -> None:
    assert post(server, "/phone/log", "[" + " " * serve.MAX_REPORT_BYTES + "]") == 413


def test_a_second_server_leaves_the_logs_of_the_first_alone(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    def fail(server: PlayerServer) -> None:
        raise AssertionError("two servers on the same port")  # instead of waiting for Ctrl+C

    monkeypatch.setattr(PlayerServer, "serve_forever", fail)
    phone = Logbook(tmp_path).folder / "phone"
    phone.mkdir()
    # as main() does it: Windows lets 127.0.0.1 and all addresses share a port
    with PlayerServer("", 0) as first:
        assert serve.main(["--port", str(first.server_port), "--logs", str(tmp_path)]) == 1
    assert "already running" in capsys.readouterr().err
    assert phone.exists()


def test_tells_the_addresses(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    def end(server: PlayerServer) -> None:
        raise KeyboardInterrupt

    monkeypatch.setattr(PlayerServer, "serve_forever", end)
    monkeypatch.setattr(serve, "own_address", lambda: "10.0.0.1")
    assert serve.main(["--port", "0", "--logs", str(tmp_path)]) == 0
    output = capsys.readouterr().out
    assert "http://localhost:" in output and "http://10.0.0.1:" in output
    assert (tmp_path / "current" / "started.txt").exists()
