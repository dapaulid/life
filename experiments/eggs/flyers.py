"""What does a lone cell do in random rules, by the number of corners in its egg?
A flyer: at tick 60 a finite pattern whose shape comes back within 40 ticks at another place."""

from common import *  # noqa: F403  first
from collections import Counter
from multiprocessing import Pool

import gentle
from bigbang.random_rules import random_rule

CORNERS = 0b101000101


def fate(rule):
    w = egg_world(rule, SINGLE, 256)
    w.advance(60)
    if not w.alive_count:
        return "dies"
    y, x = np.nonzero(w.cells)
    if max(np.ptp(x), np.ptp(y)) > 40:
        return "grows"
    first, y0, x0 = shape(w.cells), y.min(), x.min()
    for t in range(1, 41):
        w.advance()
        if not w.alive_count:
            return "dies"
        if shape(w.cells) == first:
            y, x = np.nonzero(w.cells)
            v = (int(x.min() - x0), int(y.min() - y0))
            if v == (0, 0):
                return "rests"
            return "flies diagonally, 1 cell per tick" if abs(v[0]) == abs(v[1]) == t else "moves otherwise"
    return "other"


def job(seed):
    rng = np.random.default_rng([7, seed])
    c = Counter()
    for i in range(100):
        r = random_rule(rng, int(rng.integers(9)) if i % 2 else None)
        e = first_egg(r)
        cells = "1 cell" if e.bit_count() == 1 else "more"
        c[(e & CORNERS).bit_count(), cells, fate(r)] += 1
    return c


if __name__ == "__main__":
    total = Counter()
    with Pool(gentle.PROCESSES) as pool:
        for c in pool.imap_unordered(job, range(200)):
            total += c
    for k, n in sorted(total.items()):
        print(*k, n)
