"""My own check of "nothing new after tick 1000": exact 7x7 surroundings, no hashes."""
import gentle  # noqa: F401  first
import json, random, sys
from multiprocessing import Pool
import numpy as np
from bigbang.rule import Rule
from bigbang.world import Start, World

def codes(c):
    c = c.astype(np.uint64)
    row = sum(np.roll(c, d, 1) << np.uint64(d + 3) for d in range(-3, 4))
    full = sum(np.roll(row, d, 0) << np.uint64(7 * (d + 3)) for d in range(-3, 4))
    return np.unique(full[c > 0])

def job(e):
    w = World(Rule.decode(e["rule"]), 256, Start.INV_BANG)
    seen = np.empty(0, np.uint64); last = 0; per = [0] * 5
    w.advance(200)
    while w.tick < 5000:
        new = np.setdiff1d(codes(w.cells), seen, assume_unique=True)
        if len(new):
            seen = np.union1d(seen, new); last = w.tick; per[w.tick // 1000] += len(new)
        w.advance()
    return e["name"], last, per

if __name__ == "__main__":
    F = [json.loads(l) for l in open("finds/all.jsonl")]
    F = [f for f in F if f.get("story", 0) is None]
    print("finds with story over the limit:", len(F))
    S = random.Random(7).sample(F, 16)
    with Pool(gentle.PROCESSES) as p:
        for r in p.imap_unordered(job, S):
            print(*r, flush=True)
