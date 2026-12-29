"""Follows every thing in C9 and keeps its family: from whom it split off, what merged into it,
how it ended. Same rules as `tracks.follow` (the largest part, or the largest partner, goes on),
but that one forgets the family and keeps every cell.

    family_tree.py START SIZE FROM TO OUT.pickle      START: inv or egg
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1] / "eggs"))
import gentle  # noqa: F401, I001  first

import pickle

import numpy as np

from bigbang.rule import Rule
from bigbang.species import find_patterns
from bigbang.world import Start, World

C9 = "020l221g20ew84txpQd86OKL.Ax-zZAxj92CFIcAN20BNq89xEB0KD1gtilVkOmif90wBw0UJ1wJCnLioBat72"
EGG = 236
GAP = 3  # ticks a thing may be out of sight, as in tracks.py


def world(start, size, rule=C9):
    from common import egg_world

    r = Rule.decode(rule)
    return World(r, size, Start.INV_BANG) if start == "inv" else egg_world(r, EGG, size)


class Thing:
    __slots__ = ("id", "born", "parents", "first_size", "sizes", "last", "end", "into", "eaten",
                 "children", "shapes", "places")

    def __init__(self, number, tick):
        self.id, self.born, self.last = number, tick, tick
        self.parents = []  # ids of the things it split off from
        self.sizes = []  # one per tick seen
        self.end, self.into = "alive", None
        self.eaten = []  # (tick, id, its size, own size before)
        self.children = []  # (tick, id, its size)
        self.shapes = {}  # tick: (cells relative to the corner, corner), last few and every 8th
        self.places = []  # (tick, x, y) every 8th


def shape_of(pattern):
    left, low = min(x for x, _ in pattern), min(y for _, y in pattern)
    return tuple(sorted((x - left, y - low) for x, y in pattern)), (left, low)


def follow(w, until, progress=False):
    size, mid = w.size, w.size // 2
    wrap = lambda x, y: ((x + mid) % size - mid, (y + mid) % size - mid)  # noqa: E731
    things, living, owners, alive = [], {}, {}, []
    while w.tick <= until:
        t = w.tick
        patterns = find_patterns(w.cells)
        alive.append((t, w.alive_count, len(patterns)))
        contacts = []
        for p in patterns:
            c = {}
            for x, y in p:
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        o = owners.get(wrap(x + dx, y + dy))
                        if o and t - o[1] <= GAP and o[0] in living:
                            c[o[0]] = c.get(o[0], 0) + 1
            contacts.append(c)
        heir = {}
        for n, c in enumerate(contacts):
            for o, k in c.items():
                if o not in heir or k > contacts[heir[o]][o]:
                    heir[o] = n
        for n, p in enumerate(patterns):
            own = [o for o in contacts[n] if heir[o] == n]
            if own:
                thing = things[max(own, key=lambda o: things[o].sizes[-1])]
                for o in own:
                    if o != thing.id:
                        other = things[o]
                        other.end, other.into = "merged", thing.id
                        thing.eaten.append((t, o, other.sizes[-1], thing.sizes[-1]))
                        del living[o]
            else:
                thing = Thing(len(things), t)
                thing.parents = sorted(contacts[n], key=lambda o: -contacts[n][o])
                things.append(thing)
                living[thing.id] = thing
                for o in thing.parents:
                    things[o].children.append((t, thing.id, len(p)))
            thing.sizes.append(len(p))
            thing.last = t
            s, corner = shape_of(p)
            thing.shapes[t] = (s, corner)
            old = t - 12
            if old in thing.shapes and old % 8:
                del thing.shapes[old]
            if t % 8 == 0:
                thing.places.append((t, *wrap(*corner)))
            for x, y in p:
                owners[wrap(x, y)] = (thing.id, t)
        for o in [o for o, x in living.items() if t - x.last > GAP]:
            things[o].end = "gone"
            del living[o]
        if progress and t % 500 == 0:
            print(t, alive[-1], len(things), flush=True)
            owners = {k: v for k, v in owners.items() if t - v[1] <= GAP}
        w.advance()
    return things, alive


if __name__ == "__main__":
    start, size, first, until, out = sys.argv[1:]
    w = world(start, int(size))
    w.advance(int(first))
    things, alive = follow(w, int(until), progress=True)
    with open(out, "wb") as f:
        pickle.dump((things, alive), f)
    print(np.mean([a for _, a, _ in alive]))
