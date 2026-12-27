"""When does a world repeat? It has no randomness and a limited size, so
sooner or later all its cells are as they were before. Until then something new
happens: the tick from which it repeats tells how long its story lasts."""

from __future__ import annotations

from dataclasses import dataclass

from .world import World


@dataclass(frozen=True)
class Cycle:
    start: int  # tick
    period: int  # ticks


class CycleFinder:
    def __init__(self, world: World) -> None:
        self._world = world
        self._ticks: dict[int, int] = {}  # hash of all cells -> tick

    def run(self, until: int) -> Cycle | None:
        """Advances the world up to this tick, or to where it repeats. Can go on later."""
        while True:
            tick = self._world.tick
            first = self._ticks.setdefault(hash(self._world.cells.tobytes()), tick)
            if first < tick:
                return Cycle(first, tick - first)
            if tick >= until:
                return None
            self._world.advance()
