"""The nursery: eggs of 300 finds. nursery.py PART SECONDS (parts 0, 1, 2 of 100 rules each)

Of each rule all 3 x 3 eggs; those that hatch into different patterns are followed without any
edge (size 512, 240 ticks), at most EGGS of them, drawn at random."""

from common import *  # noqa: F403  first
import random
import sys
import time
from multiprocessing import Pool

import gentle
from fresh import freshness

SEED = 20261229
EGGS = 8


def sample():
    fs = [f for f in finds() if f["category"] != "bands" and f["initial"] == "invbang"]
    rnd = random.Random(SEED)
    wild = rnd.sample([f for f in fs if "breed" not in f["search"]], 150)
    bred = rnd.sample([f for f in fs if "breed" in f["search"]], 150)
    return [f for pair in zip(wild, bred, strict=True) for f in pair]


def job(find):
    rule = Rule.decode(find["rule"])
    seen, eggs = set(), []
    for egg in range(1, 512):
        if egg & 7 and egg & 0b001001001 and hatches(rule, egg, seen):
            eggs.append(egg)
    out = []
    for egg in random.Random(find["name"]).sample(eggs, min(EGGS, len(eggs))):
        f = freshness(rule, egg)
        if not f:
            continue
        w = egg_world(rule, egg, 512)
        w.advance(236)
        labels, things = groups(np.argwhere(w.cells))
        out.append(f | dict(start=egg, things=things, biggest=float(np.bincount(labels).max() / len(labels))))
    keep = ("name", "rule", "search", "category", "mothers", "story", "origin")
    return {k: find[k] for k in keep} | dict(different=len(eggs), lives=out)


if __name__ == "__main__":
    part = int(sys.argv[1])
    end = time.monotonic() + float(sys.argv[2])
    n = 0
    with Pool(gentle.PROCESSES) as pool, open(OUT / f"nursery-{part}.jsonl", "w") as f:
        for r in pool.imap_unordered(job, sample()[part * 100 : part * 100 + 100]):
            f.write(json.dumps(r) + "\n")
            f.flush()
            n += 1
            if time.monotonic() > end:
                pool.terminate()
                break
    print("part", part, "rules", n)
