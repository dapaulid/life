from __future__ import annotations

import threading
from collections.abc import Iterator
from http.client import HTTPConnection, HTTPResponse

import pytest
from phone import PlayerServer


@pytest.fixture
def server() -> Iterator[PlayerServer]:
    with PlayerServer("127.0.0.1", 0) as server:
        thread = threading.Thread(target=server.serve_forever)
        thread.start()
        yield server
        server.shutdown()
        thread.join()


def get(server: PlayerServer, path: str) -> HTTPResponse:
    connection = HTTPConnection("127.0.0.1", server.server_port, timeout=10)
    connection.request("GET", path)
    return connection.getresponse()


def test_offers_the_player_always_fresh(server: PlayerServer) -> None:
    response = get(server, "/?measure=5")
    assert response.status == 200
    assert response.headers["Cache-Control"] == "no-store"
    assert b'id="canvas"' in response.read()


@pytest.mark.parametrize(
    "path", ["/../../README.md", "/%2e%2e/%2e%2e/README.md", "/..%5c..%5cREADME.md", "/src/"]
)
def test_offers_nothing_else(server: PlayerServer, path: str) -> None:
    # or it leads back to the player
    assert get(server, path).status in (404, 301)


def test_a_port_is_only_used_once(server: PlayerServer) -> None:
    with pytest.raises(OSError):
        PlayerServer("127.0.0.1", server.server_port)
