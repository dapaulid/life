"""Which chains need their first meeting? Everything alone in an empty world: A and B, then C comes.
Compared with the same without B, without A, without C. Then the longest rows of such links."""
import sys, pickle
from collections import Counter
from family_tree import *  # noqa: F403
from bigbang.species import Observer, Species, find_patterns
good = pickle.load(open("scratchpad/chains.pickle", "rb")); obs = Observer(Rule.decode(C9)); S = 256; m = 128
def d(k): return f"{k.max_cells}{'^' if k.dx == 0 and k.dy > 0 else '.' if not k.is_moving else '<' if k.dx < 0 else '?'}"
def put(w, spots):
    k = w.cells.copy()
    for x, y in spots: k[(y + m) % S, (x + m) % S] = 1
    w.cells = k
def what(w):
    out = Counter()
    for g in find_patterns(w.cells):
        k = obs.identify(shape_of(g)[0]); out[d(k) if isinstance(k, Species) else f"~{len(g)}"] += 1
    return " ".join(f"{v}x{k}" if v > 1 else k for k, v in sorted(out.items()))
def run(first, C, t0, t1, look=64):
    w = world("inv", S); w.cells = np.zeros((S, S), np.uint8)
    for s in first: put(w, s)
    w.advance(t1 - t0); put(w, C) if C else None; w.advance(look); return w
rows = []; links = {}
for c, _ in good:
    t1, t2, A, B, P, C, pid, cid, oid, bid, tid = c
    f = [run(x, y, A[1], P[1]) for x, y in (((A[2], B[2]), C[2]), ((A[2],), C[2]), ((B[2],), C[2]), ((A[2], B[2]), None))]
    # needed: with only one of them, C comes out untouched, as if it were alone
    lone = run((), C[2], A[1], P[1]).cells
    touched = [bool(((lone > 0) & (v.cells == 0)).any()) for v in f[:3]]
    needed = touched[0] and not touched[1] and not touched[2]
    rows.append((t1, t2, needed, d(A[0]), d(B[0]), d(P[0]), d(C[0]), *map(what, f[:3]), P[2][0]))
    if needed: links.setdefault((oid, t1), []).append((tid, t2))
print("chains", len(rows), "| second meeting only happens because of the first:", sum(r[2] for r in rows))
new = [r for r in rows if r[2]]
for r in new: print(f"{r[0]} -> {r[1]} at {r[10]}: {r[3]} + {r[4]} = {r[5]}, + {r[6]} -> {r[7] or 'nothing'}   (without B: {r[8]} | without A: {r[9]})")
def longest(k): return max(([k, *longest(n)] for n in links.get(k, [])), key=len, default=[k])
best = sorted((longest(k) for k in links), key=len, reverse=True)[:6]
print("longest rows of needed links:"); [print("  meetings", len(b), "ticks", [x[1] for x in b]) for b in best]
