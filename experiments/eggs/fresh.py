"""Freshness, frozen on 2026-12-29 before it was used on anything but five known eggs:
new 7 x 7 surroundings (nowhere in the world for 100 ticks) per living cell and tick, in the
second half of a life without any edge. 0: a machine. fresh.py IN OUT SECONDS [SIZE]"""

from common import *  # noqa: F403  first
import sys
import time
from multiprocessing import Pool

import gentle


def freshness(rule, egg, size=512):
    until = size // 2 - 16 - (size // 2 - 16) % 8
    w = egg_world(rule, egg, size)
    last = {}
    new_total = cells = 0
    new_by_part = [0, 0, 0, 0]
    pops = []
    for t in range(until):
        y, x = np.nonzero(w.cells)
        if len(y) == 0 or len(y) > 0.05 * size * size:
            return None
        lo, hi = min(y.min(), x.min()), max(y.max(), x.max())
        c = w.cells[max(0, lo - 3) : hi + 4, max(0, lo - 3) : hi + 4]
        padded = np.pad(c, 3)
        yy, xx = np.nonzero(c)
        codes = (padded[yy[:, None] + 3 + _DYX[0], xx[:, None] + 3 + _DYX[1]] * _BITS7).sum(1)
        ks = codes.tolist()
        n = sum(t - last.get(k, -10**9) > MEMORY for k in ks)
        last.update(dict.fromkeys(ks, t))
        if t % (until // 8) == 0:
            pops.append(len(y))
        if t >= until // 2:
            cells += len(y)
            new_total += n
            new_by_part[min(3, (t - until // 2) * 8 // until)] += n
        w.advance()
    y, x = np.nonzero(w.cells)
    return dict(
        fresh=new_total / max(1, cells),
        new=new_total,
        parts=new_by_part,
        pops=pops,
        box=[int(np.ptp(x)) + 1, int(np.ptp(y)) + 1],
    )


import common  # noqa: E402

_DYX, _BITS7 = (common._DY, common._DX), common._BITS


def job(entry):
    size = entry.get("size", 512)
    return entry, freshness(Rule.decode(entry["rule"]), entry.get("start", SINGLE), size)


if __name__ == "__main__":
    work = [json.loads(line) for line in open(sys.argv[1])]
    end = time.monotonic() + float(sys.argv[3])
    if len(sys.argv) > 4:
        work = [e | {"size": int(sys.argv[4])} for e in work]
    np.random.default_rng(1).shuffle(work)
    n = 0
    with Pool(gentle.PROCESSES) as pool, open(sys.argv[2], "w") as out:
        for e, f in pool.imap_unordered(job, work):
            n += 1
            out.write(json.dumps(e | (f or {"fresh": None})) + "\n")
            if time.monotonic() > end:
                pool.terminate()
                break
    print("done", n, "of", len(work))
