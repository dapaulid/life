"""The true big bang: does one living cell in an empty world hatch?

single.py random SECONDS   random rules, entry 0 = 0, random density, half of them mirrored
single.py graft SECONDS    finds, with each egg written into the nine entries of a single cell
"""

from common import *  # noqa: F403  first
import random
import sys
import time
from collections import Counter
from multiprocessing import Pool

import gentle
from bigbang.random_rules import random_rule

SEED = 20261229


def outcome(rule):
    w = egg_world(rule, SINGLE, 128)
    w.advance(1)
    n = w.alive_count
    if n == 0:
        return "dies at once"
    w.advance(39)
    n = w.alive_count
    if n == 0:
        return "dies later"
    if n > 0.2 * 128 * 128 * (80 / 128) ** 2:
        return "fills"
    before = shape(w.cells)
    w.advance(24 - 1)  # tick 63, before it can meet itself
    if len(shape(w.cells)) <= len(before) and w.alive_count < 60:
        return "stays small"
    w.advance(400 - w.tick)
    n = w.alive_count
    return "hatches" if 60 <= n < 0.08 * 128 * 128 else "stays small" if n < 60 else "fills"


def random_job(seed):
    rng = np.random.default_rng([SEED, seed])
    counts, found = Counter(), []
    for i in range(200):
        r = random_rule(rng, int(rng.integers(9)) if i % 2 else None)
        e = r.entries.copy()
        e[-1] = rng.integers(2)
        r = Rule(e.tolist())
        o = outcome(r)
        counts[o] += 1
        if o == "hatches":
            found.append(dict(rule=r.encode(), kind="random", mirrored=bool(i % 2), density=float(e.mean())))
    return counts, found


def graft_job(entry):
    rule = Rule.decode(entry["rule"])
    counts, found = Counter(), []
    for egg in range(1, 512):
        r = grafted(rule, egg)
        o = outcome(r)
        counts[o] += 1
        if o == "hatches":
            found.append(dict(rule=r.encode(), kind="graft", parent=entry["name"], egg=egg, flipped=int((r.entries != rule.entries).sum())))
    return counts, found


if __name__ == "__main__":
    kind, seconds = sys.argv[1], float(sys.argv[2])
    if kind == "random":
        job, work = random_job, range(10**6)
    else:
        fs = [f for f in finds() if f["category"] != "bands" and f["initial"] == "invbang"]
        rnd = random.Random(SEED)
        bred = [f for f in fs if "breed" in f["search"]]
        wild = [f for f in fs if "breed" not in f["search"]]
        names = ["walking-mother", "creatures", "last-embers", "dandelion", "mirage", "oncoming-traffic"]
        work = [dict(name=n, rule=rule_named(n).encode()) for n in names]
        for pair in zip(rnd.sample(wild, 100), rnd.sample(bred, 100), strict=True):
            work += pair
        job = graft_job
    end = time.monotonic() + seconds
    total, done = Counter(), 0
    with Pool(gentle.PROCESSES) as pool, open(OUT / f"single-{kind}.jsonl", "w") as out:
        for counts, found in pool.imap_unordered(job, work):
            total += counts
            done += 1
            for f in found:
                out.write(json.dumps(f) + "\n")
            if time.monotonic() > end:
                pool.terminate()
                break
    print(kind, "jobs", done, "rules", total.total(), dict(total))
