"""One chain under the microscope: inside the world with each participant taken away, and alone.
check_chain.py T1 T2  (from chains.pickle, C9 inv bang 256)"""
import sys, pickle
sys.argv, args = [sys.argv[0], "scratchpad/c9-inv256.pickle", "inv", "256"], [int(a) for a in sys.argv[1:]]
import io, contextlib
from family_tree import *  # noqa: F403
from bigbang.species import Observer, Species, find_patterns
good = pickle.load(open("scratchpad/chains.pickle", "rb")); rule = Rule.decode(C9); obs = Observer(rule)
c = next(c for c, _ in good if (c[0], c[1]) == tuple(args)); t1, t2, A, B, P, C, *_ = c
S = 256; m = S // 2
def put(w, spots, v):
    k = w.cells.copy()
    for x, y in spots: k[(y + m) % S, (x + m) % S] = v
    w.cells = k
def near(w, at, reach):
    y, x = np.nonzero(w.cells); dx = (x - m - at[0] + m) % S - m; dy = (y - m - at[1] + m) % S - m
    return int(((abs(dx) <= reach) & (abs(dy) <= reach)).sum())
def things(w, at, reach):
    out = []
    for g in find_patterns(w.cells):
        x, y = g[0]
        if abs((x - at[0] + m) % S - m) <= reach and abs((y - at[1] + m) % S - m) <= reach:
            k = obs.identify(shape_of(g)[0]); out.append(f"{len(g)}{'~' if not isinstance(k, Species) else '^' if (k.dx, k.dy > 0) == (0, True) else '.' if not k.is_moving else '<'}")
    return " ".join(sorted(out, key=lambda s: -int(s[:-1])))
start = A[1]
w0 = world("inv", S); w0.advance(start); base = w0.cells.copy()
def back(spots_later, dt, who):  # where C is at `start`: found by running the world, C must exist then
    return None
# C at the start tick: the pattern of the same species that flies or rests into place
def earlier(kind, spots, tick):
    from collections import Counter
    for g in find_patterns(base):
        if obs.identify(shape_of(g)[0]) != kind: continue
        v = world("inv", S); v.cells = np.zeros_like(base); put(v, g, 1); v.advance(tick - start)
        if all(v.cells[(y + m) % S, (x + m) % S] for x, y in spots) and v.alive_count == len(spots): return g
C0 = earlier(C[0], C[2], C[1]); at = C[2][0]
d = lambda k: f"{k.min_cells}-{k.max_cells} cells, period {k.period}, moves {k.dx},{k.dy}"  # noqa: E731
print(f"tick {start}: A {d(A[0])} at {A[2][0]}; B {d(B[0])} at {B[2][0]}; tick {P[1]}: P {d(P[0])} at {P[2][0]}; C {d(C[0])} at {at}; C there at the start: {bool(C0)}")
looks = [t2 - 4, t2 + 20, t2 + 60, t2 + 120, t2 + 200]
def run(name, w, cut=None):
    print(f"\n{name}")
    for t in looks:
        if cut and w_tick[0] < cut[0] <= t:
            w.advance(cut[0] - w_tick[0]); put(w, cut[1], 0); w_tick[0] = cut[0]
        w.advance(t - w_tick[0]); w_tick[0] = t
        print(f"  tick {t}: within 12 of the second place: {near(w, at, 12):4} cells | within 30: {near(w, at, 30):4} | all: {w.alive_count:5} | {things(w, at, 12)[:90]}")
for name, gone in (("the world as it is", []), ("without A", A[2]), ("without B", B[2]), ("without C", C0 or [])):
    if name == "without C" and not C0: continue
    w = world("inv", S); w.cells = base.copy(); put(w, gone, 0); w_tick = [start]; run(name, w)
w = world("inv", S); w.cells = base.copy(); w_tick = [start]; run("P taken away before the second meeting", w, (P[1], P[2]))
if C0:
    for name, who in (("only A, B and C in an empty world", (A[2], B[2], C0)), ("only A and C", (A[2], C0)), ("only B and C", (B[2], C0)), ("only A and B", (A[2], B[2]))):
        w = world("inv", S); w.cells = np.zeros_like(base)
        for s in who: put(w, s, 1)
        w_tick = [start]; run(name, w)
        if name.startswith("only A, B and C"): 
            for t in (t2 + 500, t2 + 1000, t2 + 2000, t2 + 5000, t2 + 10000): w.advance(t - w_tick[0]); w_tick[0] = t; print("     later: tick", t, "all", w.alive_count)
