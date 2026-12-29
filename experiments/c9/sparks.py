"""Every meeting of two known species (both under 40 cells) seen in the world, again in an empty one:
how often does a large body come out? sparks.py TREE.pickle"""
import sys, pickle
from collections import Counter, defaultdict
from family_tree import *  # noqa: F403
from bigbang.species import Observer, Species
things, alive = pickle.load(open(sys.argv[1], "rb")); obs = Observer(Rule.decode(C9)); S = 256; m = 128
def d(k): return f"{k.max_cells}{'^' if k.dx == 0 and k.dy > 0 else '.' if not k.is_moving else '<'}"
def at(th, u):
    s = th.shapes.get(u) if u >= th.born else None
    k = obs.identify(s[0]) if s else None
    return (k, [(x + s[1][0], y + s[1][1]) for x, y in s[0]]) if isinstance(k, Species) else None
seen = {}
for th in things:
    for t, o, *_ in th.eaten:
        u = (t - 1) // 8 * 8; a, b = at(th, u), at(things[o], u)
        if a and b and max(a[0].max_cells, b[0].max_cells) < 40:
            x0, y0 = min(a[1])  # the same meeting anywhere counts once
            rel = tuple(sorted(((x - x0 + m) % S, (y - y0 + m) % S) for x, y in a[1] + b[1]))
            seen.setdefault(rel, [a[0], b[0], 0, u])[2] += 1
res = Counter(); pairs = defaultdict(Counter); w = world("inv", S); once = Counter()
for rel, (a, b, n, u) in seen.items():
    k = np.zeros((S, S), np.uint8)
    for x, y in rel: k[y, x] = 1
    w.cells = k; peak = 0
    for i in range(30): w.advance(10); c = w.alive_count; peak = max(peak, c)
    out = "80+ cells at some time" if peak >= 80 else "40 to 79" if peak >= 40 else "nothing left" if c == 0 else "small"
    late = c >= 80
    res[out] += n; once[out] += 1; res["(80+ still at 300 ticks)"] += n * late
    pairs[" + ".join(sorted((d(a), d(b))))][out] += n
tot = sum(v for k, v in res.items() if k[0] != "(")
print("meetings", tot, "different", len(seen)); print({k: f"{100*v/tot:.1f} %" for k, v in res.items()})
print("pair, meetings, large body"); 
for k, c in sorted(pairs.items(), key=lambda kv: -sum(kv[1].values()))[:14]: print(f"  {k:10} {sum(c.values()):5} {c['80+ cells at some time']:4}")
