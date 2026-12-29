"""Which stored finds still invent something at tick 5000, with room?

Fresh: share of living cells whose 7x7 surroundings were nowhere during the 300 ticks before.
Noise would score highest, so also: how many separate things, and the share of the largest one.
late.py SEED COUNT OUT"""
import gentle  # noqa: F401  first
import json, random, sys, time
from multiprocessing import Pool
import numpy as np
from bigbang.judge import can_have_creatures
from bigbang.rule import Rule
from bigbang.species import find_patterns
from bigbang.world import Start, World

FINDS = "C:/Users/dapaulid/projects/life/finds/all.jsonl"
W = np.random.default_rng(1).integers(1, 2**60, 49, dtype=np.uint64) | np.uint64(1)

def codes(c):
    y, x = np.nonzero(c); n = len(c); h = np.zeros(len(y), np.uint64); i = 0
    for dy in range(-3, 4):
        for dx in range(-3, 4):
            h += W[i] * c[(y + dy) % n, (x + dx) % n]; i += 1
    return h

def fresh(w, memory=300, watch=60, step=3):
    seen = set()
    for _ in range(memory):
        seen.update(codes(w.cells).tolist()); w.advance()
    new = total = 0
    for t in range(watch):
        h = codes(w.cells).tolist()
        if t % step == 0: new += sum(v not in seen for v in h); total += len(h)
        seen.update(h); w.advance()
    return new / max(1, total)

def things(c):
    sizes = [len(p) for p in find_patterns(c)]
    return len(sizes), max(sizes, default=0) / max(1, sum(sizes))

def job(e):
    r = Rule.decode(e["rule"]); w = World(r, 256, Start.INV_BANG); w.advance(1000); a1 = w.alive_count
    w.advance(3700); a = w.alive_count
    out = dict(name=e["name"], rule=e["rule"], a1000=a1, alive=a, category=e.get("category"), bred="breed" in e["search"])
    if not 40 <= a <= 0.05 * 65536: return out | dict(fresh=None)
    f = fresh(w); n, big = things(w.cells)
    return out | dict(fresh=round(f, 4), things=n, big=round(big, 3), end=w.alive_count)

if __name__ == "__main__":
    F = [json.loads(l) for l in open(FINDS)]
    F = [f for f in F if f["story"] is None and f.get("category") != "bands" and can_have_creatures(Rule.decode(f["rule"]))]
    print("candidates", len(F), "bred", sum("breed" in f["search"] for f in F), flush=True)
    S = random.Random(int(sys.argv[1])).sample(F, int(sys.argv[2])); t = time.time()
    if len(sys.argv) > 4: S = [dict(name="C9", rule="020l221g20ew84txpQd86OKL.Ax-zZAxj92CFIcAN20BNq89xEB0KD1gtilVkOmif90wBw0UJ1wJCnLioBat72", search="")] + S
    with Pool(gentle.PROCESSES) as p, open(sys.argv[3], "w") as o:
        for r in p.imap_unordered(job, S):
            o.write(json.dumps(r) + "\n"); o.flush()
    print("seconds", round(time.time() - t))
