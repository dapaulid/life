from __future__ import annotations

import numpy as np

from bigbang.library import ROOT
from bigbang.species import REACH, Spot
from bigbang.tracks import End, Stream, find_stream, follow, split
from bigbang.views import portraits
from bigbang.world import Cells

SIZE = 64
T_SHAPE = ((0, 0), (0, 1), (-1, 2), (0, 2), (1, 2))


def frame(*spots: Spot) -> Cells:
    """Coordinates may lie beyond the edge."""
    cells = np.zeros((SIZE, SIZE), dtype=np.uint8)
    for x, y in spots:
        cells[(y + SIZE // 2) % SIZE, (x + SIZE // 2) % SIZE] = 1
    return cells


def moved(spots: tuple[Spot, ...], dx: int, dy: int) -> list[Spot]:
    return [(x + dx, y + dy) for x, y in spots]


def in_the_rain(ticks: int) -> list[Cells]:
    """A letter stands still while everything around it goes up."""
    drops = tuple((x, 7 * x) for x in range(-30, 31, 6) if x)
    return [frame(*T_SHAPE, *moved(drops, 0, tick)) for tick in range(ticks)]


def test_a_thing_is_followed_across_the_edge_of_the_world() -> None:
    [track] = follow([frame((28 + tick, 0), (29 + tick, 0)) for tick in range(10)])
    assert track.duration == 9
    assert track.velocity == (1.0, 0.0)
    assert track.end is End.ALIVE
    assert {step.shape for step in track.steps} == {((0, 0), (1, 0))}


def test_when_things_meet_the_largest_goes_on() -> None:
    big = ((10, 0), (10, 1), (10, 2))
    tracks = follow([frame((tick, 0), *big) for tick in range(9)])
    assert [(track.end, len(track.steps[0].spots)) for track in tracks] == [
        (End.MERGED, 1),
        (End.ALIVE, 3),
    ]


def test_a_thing_may_be_missing_for_a_moment() -> None:
    thing, nothing = frame((0, 0)), frame()
    assert len(follow([thing, nothing, nothing, thing])) == 1
    first, second = follow([thing, *[nothing] * 5, thing])
    assert (first.end, second.end) == (End.GONE, End.ALIVE)


def test_the_stream_is_told_from_the_rest() -> None:
    frames = in_the_rain(40)
    stream = find_stream(frames)
    assert stream is not None
    assert (stream.dx, stream.dy) == (0, 4)
    inside, outside = split(frames, stream)
    # the lower part of a letter covers itself neither 4 ticks before nor after
    assert outside[20].tolist() == frame(*T_SHAPE).tolist()
    assert (inside[20] + outside[20]).tolist() == frames[20].tolist()


def test_no_stream_when_things_go_different_ways() -> None:
    frames = [frame((tick, 0), (-tick, 9), (20, tick), (-20, -tick)) for tick in range(20)]
    assert find_stream(frames) is None
    assert find_stream(frames[:3]) is None  # too short to tell


def test_portrait_of_what_does_not_go_with_the_stream() -> None:
    frames = in_the_rain(60)
    stream, [portrait] = portraits.find(frames)
    assert isinstance(stream, Stream)
    assert not portrait.is_in_stream
    assert portrait.track.velocity == (0.0, 0.0)
    assert "5 to 5 cells" in portrait.title(1, 100)
    start, ticks, area = portrait.film(SIZE)
    assert (start, ticks, area.x, area.width) == (4, 52, 0, 64)

    image = portraits.render(frames, 100, [portrait])
    middle = (20 * 4 + 1, 14 + 20 * 4 + 1)
    assert image.getpixel(middle) == (255, 170, 40)


def test_portraits_without_a_stream_and_each_kind_only_once() -> None:
    pair = ((0, 0), (0, 1), (1, 1), (1, 0))
    frames = [
        frame(*moved(pair, tick, 0), *moved(pair, -tick, 20), *moved(T_SHAPE, 0, 9 + tick % 2))
        for tick in range(40)
    ]
    stream, found = portraits.find(frames)
    assert stream is None
    assert len(found) == 2  # a pair going right and one going left are mirror images


def test_a_film_ends_when_the_thing_leaves_its_area() -> None:
    frames = [frame(*moved(T_SHAPE, 0, tick), (20, 0), (24, 0), (28, 0)) for tick in range(100)]
    _, found = portraits.find(frames)
    start, ticks, area = next(p for p in found if p.track.velocity[1] > 0).film(SIZE)
    assert ticks == 41
    assert area.y == start + 21


def test_player_sees_the_same_things() -> None:
    source = (ROOT / "web" / "player" / "things.js").read_text("utf-8")
    assert f"const REACH = {REACH};" in source
