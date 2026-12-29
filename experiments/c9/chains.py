"""Chains: A meets B, the product P meets C. Found in the family tree, then checked in the world
with one participant taken away, and with nobody but A, B and C.

    chains.py TREE.pickle START SIZE
"""
import sys, pickle
from collections import Counter
from family_tree import *  # noqa: F403
from bigbang.species import Observer, Species, find_patterns
things, alive = pickle.load(open(sys.argv[1], "rb")); START, SIZE = sys.argv[2], int(sys.argv[3])
T0 = alive[0][0]; rule = Rule.decode(C9); obs = Observer(rule)
def before(th, t):
    """Species and spots of a thing at the last stored tick (every 8th) before t."""
    u = (t - 1) // 8 * 8
    if u < th.born: u = t - 1  # only if it is among the last ones
    s = th.shapes.get(u)
    if not s: return None
    k = obs.identify(s[0])
    return (k, u, [(x + s[1][0], y + s[1][1]) for x, y in s[0]]) if isinstance(k, Species) else None
clean = {}  # (thing, tick): the two
for th in things:
    by = {}
    for e in th.eaten: by.setdefault(e[0], []).append(e)
    for t, es in by.items():
        if len(es) == 1 and th.born < t:
            a, b = before(th, t), before(things[es[0][1]], t)
            if a and b: clean[th.id, t] = (a, b, es[0][1])
print("meetings of two species:", len(clean))
def last_meal(th, t): return max((e[0] for e in th.eaten if e[0] < t), default=None)
def origin(pid, t):
    """The clean meeting a thing comes from, if nothing else had a part in it."""
    p = things[pid]; m = last_meal(p, t)
    if m is not None: return (pid, m) if (pid, m) in clean else None
    if len(p.parents) != 1: return None
    x = things[p.parents[0]]; m = last_meal(x, p.born + 1)
    return (x.id, m) if m is not None and (x.id, m) in clean else None
chains = []
for (tid, t2), (a, b, eid) in clean.items():
    for pid, p, c, cid in ((tid, a, b, eid), (eid, b, a, tid)):
        o = origin(pid, t2)
        if o is None: continue
        A, B, bid = clean[o]
        if p[0] in (A[0], B[0]) or cid in (o[0], bid) or o[0] in things[cid].parents: continue
        chains.append((o[1], t2, A, B, p, c, pid, cid, o[0], bid, tid))
print("chains by the family tree:", len(chains), "| kinds of P:", len({c[4][0] for c in chains}))
def spots_of(cells): return find_patterns(cells)
def put(w, spots, v):
    m = w.size // 2; cells = w.cells.copy()
    for x, y in spots: cells[(y + m) % w.size, (x + m) % w.size] = v
    w.cells = cells
def has(w, spots, near=0):
    m = w.size // 2
    if not all(w.cells[(y + m) % w.size, (x + m) % w.size] for x, y in spots): return False
    s = set(((x + m) % w.size, (y + m) % w.size) for x, y in spots)
    return not any(w.cells[(y + dy) % w.size, (x + dx) % w.size] and ((x + dx) % w.size, (y + dy) % w.size) not in s
                   for x, y in s for dx in range(-3, 4) for dy in range(-3, 4))
def local(w, at, reach=40):
    """What there is near a place."""
    out = Counter(); m = w.size
    for g in find_patterns(w.cells):
        x, y = g[0]
        if min((x - at[0]) % m, (at[0] - x) % m) <= reach and min((y - at[1]) % m, (at[1] - y) % m) <= reach:
            k = obs.identify(shape_of(g)[0]); out[f"p{k.period}({k.dx},{k.dy})x{k.max_cells}" if isinstance(k, Species) else str(k)] += 1
    return dict(out)
def empty(): 
    w = world(START, SIZE); w.cells = np.zeros_like(w.cells); return w
good = []
for c in sorted(chains, key=lambda c: c[1]):
    t1, t2, A, B, P, C, *ids = c
    if A[1] != B[1]: continue
    # only A and B in an empty world: does P come, same place, same tick?
    w = empty(); put(w, A[2], 1); put(w, B[2], 1); w.advance(P[1] - A[1])
    if not has(w, P[2]): continue
    # A alone, B alone: not?
    solo = []
    for one in (A, B):
        v = empty(); put(v, one[2], 1); v.advance(P[1] - A[1]); solo.append(has(v, P[2]))
    if any(solo) or P[1] != C[1]: continue
    # then C comes in. What comes out of P + C alone, after 60 and 200 ticks?
    v = empty(); put(v, P[2], 1); put(v, C[2], 1); at = P[2][0]
    res = []
    for d in (60, 200): v.advance(d - (v.tick)); res.append((v.alive_count, local(v, at, 10**6)))
    good.append((c, res))
print("of these also with A and B alone, and not without one of them:", len(good))
desc = lambda k: f"{k.max_cells} cells p{k.period} ({k.dx},{k.dy})"  # noqa: E731
big = sorted(good, key=lambda g: -g[1][0][0])
for c, res in big[:25]:
    t1, t2, A, B, P, C, *ids = c
    print(f"t {t1} -> {t2} at {A[2][0]} {P[2][0]} | A {desc(A[0])} + B {desc(B[0])} = P {desc(P[0])}; + C {desc(C[0])} -> 60: {res[0][0]} cells, 200: {res[1][0]} cells {res[1][1] if res[1][0] < 60 else ''}")
print("P + C after 60 ticks: nothing", sum(r[0][0] == 0 for _, r in good), "| 1-20 cells", sum(0 < r[0][0] <= 20 for _, r in good), "| 21-79", sum(20 < r[0][0] < 80 for _, r in good), "| 80+", sum(r[0][0] >= 80 for _, r in good))
pickle.dump(good, open("scratchpad/chains.pickle", "wb"))
