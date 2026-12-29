"""If a lone cell gives birth at a corner, nothing finite can exist: check, then search the rest.

Proof: take the topmost row of any finite pattern, and in it the rightmost cell p. The cell at
p + (1, 1) sees p and otherwise only empty cells, so the lone-cell entry decides it. The same
for the other corners. So the pattern grows by one row and lives forever. corners.py SECONDS"""

from common import *  # noqa: F403  first
import sys
import time
from collections import Counter
from multiprocessing import Pool
import gentle
from bigbang.random_rules import random_rule
from single import outcome

CORNERS = 0b101000101
FREE = [e for e in range(1, 512) if not e & CORNERS and e.bit_count() >= 2]


def check(rounds=300):
    rng = np.random.default_rng(4)
    ok = 0
    for _ in range(rounds):
        e = rng.integers(0, 2, 512)
        e[0] = 0
        r = grafted(Rule(e.tolist()), 256)  # bit 8: upper right corner, nothing else
        w = World(r, 128)
        w.cells = np.zeros((128, 128), np.uint8)
        w.cells[60:66, 60:66] = rng.integers(0, 2, (6, 6))
        if not w.alive_count:
            continue
        top = np.nonzero(w.cells)[0].max()
        w.advance(40)
        ok += np.nonzero(w.cells)[0].max() == top + 40
    return ok, rounds


def job(seed):
    rng = np.random.default_rng([99, seed])
    counts, found = Counter(), []
    for i in range(200):
        r = random_rule(rng, int(rng.integers(9)) if i % 2 else None)
        e = r.entries.copy()
        e[-1] = rng.integers(2)
        egg = int(rng.choice(FREE))
        r = grafted(Rule(e.tolist()), egg)
        o = outcome(r)
        counts[o] += 1
        if o == "hatches":
            found.append(dict(rule=r.encode(), kind="cornerless", egg=egg, density=float(r.entries.mean())))
    return counts, found


if __name__ == "__main__":
    print("grew one row per tick", check(), "| eggs without corners, 2 cells or more:", len(FREE))
    end, total = time.monotonic() + float(sys.argv[1]), Counter()
    with Pool(gentle.PROCESSES) as pool, open(OUT / "single-cornerless.jsonl", "w") as out:
        for counts, found in pool.imap_unordered(job, range(10**6)):
            total += counts
            for f in found:
                out.write(json.dumps(f) + "\n")
            if time.monotonic() > end:
                pool.terminate()
                break
    print("rules", total.total(), dict(total))
