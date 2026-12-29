"""Children of a (rule, egg) pair with the same egg: do they hatch, are they good, do they last?
breed.py SECONDS"""

from common import *  # noqa: F403  first
import sys
import time
from multiprocessing import Pool

import gentle
from fresh import freshness

PARENTS = {"walking-mother": 35, "find-20980": 250, "find-19638": 236}
CHILDREN = 45  # per parent, number of flips and way of flipping


def turned(index, move):
    return sum(1 << NEIGHBORS.index(move(dx, dy)) for b, (dx, dy) in enumerate(NEIGHBORS) if index >> b & 1)


MIRRORS = {
    "left-right": lambda x, y: (-x, y),
    "up-down": lambda x, y: (x, -y),
    "diagonal /": lambda x, y: (y, x),
    "diagonal \\": lambda x, y: (-y, -x),
}
MAPS = {k: np.array([turned(i, m) for i in range(512)]) for k, m in MIRRORS.items()}


def symmetry(rule):
    """The best mirror and how many pairs of entries break it (96 of 192 by chance)."""
    broken = {k: int((rule.entries != rule.entries[m]).sum()) // 2 for k, m in MAPS.items()}
    best = min(broken, key=broken.get)
    return best, broken[best]


def child(rule, flips, mirror, rng):
    e = rule.entries.copy()
    for i in rng.choice(np.arange(1, 511), flips, replace=False):
        e[i] ^= 1
        if mirror and MAPS[mirror][i] != i:
            e[MAPS[mirror][i]] ^= 1
    return Rule(e.tolist())


def is_good(l):
    return l["things"] >= 5 and l["biggest"] < 0.5 and l["parts"][3] > 0


def life(rule, egg):
    """As in the nursery, and then on to tick 3000 at size 512, across the edge."""
    out = {"hatches": hatches(rule, egg)}
    f = freshness(rule, egg) if out["hatches"] else None
    if not f:
        return out
    w = egg_world(rule, egg, 512)
    w.advance(236)
    labels, things = groups(np.argwhere(w.cells))
    out |= f | dict(things=things, biggest=float(np.bincount(labels).max() / len(labels)), look=hash(w.cells.tobytes()))
    out["good"] = is_good(out)
    if out["good"]:
        out["later"] = later(w)
    return out


def later(w):
    """Alive, and new surroundings per 100 ticks, at three ages."""
    rows = []
    for start in (900, 1900, 2800):
        w.advance(start - w.tick)
        if w.alive_count > 0.08 * w.size**2:
            rows.append([w.alive_count, None])
            break
        seen, new = set(), 0
        for t in range(200):
            y, x = np.nonzero(w.cells)
            p = np.pad(w.cells, 3, mode="wrap")
            codes = set((p[y[:, None] + 3 + common._DY, x[:, None] + 3 + common._DX] * common._BITS).sum(1).tolist())
            if t >= 100:
                new += len(codes - seen)
            seen |= codes
            w.advance()
        rows.append([w.alive_count, new])
    return rows


import common  # noqa: E402


def job(e):
    return {k: v for k, v in e.items()} | life(Rule.decode(e["rule"]), e["start"])


if __name__ == "__main__":
    rng = np.random.default_rng(2612)
    work = []
    for name, egg in PARENTS.items():
        rule = rule_named(name)
        mirror, broken = symmetry(rule)
        print(name, "mirror", mirror, "broken pairs", broken)
        work.append(dict(parent=name, flips=0, way="parent", rule=rule.encode(), start=egg))
        for flips in (1, 2, 3, 4):
            for way in ["single"] + (["pairs"] if broken < 40 else []):
                for _ in range(CHILDREN):
                    r = child(rule, flips, mirror if way == "pairs" else None, rng)
                    work.append(dict(parent=name, flips=flips, way=way, rule=r.encode(), start=egg))
    order = rng.permutation(len(work))
    end = time.monotonic() + float(sys.argv[1])
    n = 0
    with Pool(gentle.PROCESSES) as pool, open(OUT / "children.jsonl", "w") as f:
        for r in pool.imap_unordered(job, [work[i] for i in order]):
            f.write(json.dumps(r) + "\n")
            f.flush()
            n += 1
            if time.monotonic() > end:
                pool.terminate()
                break
    print("done", n, "of", len(work), time.strftime("%H:%M"))
