"""How the large bodies (80+ cells) of C9 begin and end. bodies.py TREE.pickle"""
import sys, pickle
from collections import Counter
from family_tree import *  # noqa: F403
from bigbang.species import Observer, Species
things, alive = pickle.load(open(sys.argv[1], "rb")); obs = Observer(Rule.decode(C9)); T0, T1 = alive[0][0], alive[-1][0]
def d(k): return f"{k.max_cells}{'^' if k.dx == 0 and k.dy > 0 else '.' if not k.is_moving else '<'}"
big = [x for x in things if max(x.sizes) >= 80]
end = Counter()
for x in big:
    if x.end == "alive": end["still there at the end of the watch"] += 1; continue
    s = x.sizes[-1]; shrunk = s < 40
    if x.end == "gone": end["shrank, then died"] += 1
    else:
        o = things[x.into]
        end["shrank below 40, the rest was swallowed" if shrunk else "fused with a larger one while large"] += 1
print("ends", dict(end))
# beginning: go back to the last moment when it was a known species, and what it met then
begin, met = Counter(), Counter()
for x in big:
    if x.born <= T0: continue
    i = next(i for i, s in enumerate(x.sizes) if s >= 80); t80 = x.born + i
    if x.sizes[0] >= 40: begin["a large piece of a larger one"] += 1; continue
    # known species at some stored tick before it got large?
    ts = [t for t in x.shapes if t < t80 and isinstance(obs.identify(x.shapes[t][0]), Species)]
    if not ts: begin["grew from a small piece that never was a known species"] += 1; continue
    t = max(ts); meal = [e for e in x.eaten if t < e[0] <= t80]
    if not meal: begin["was a known species, then grew without swallowing (tracking gap)"] += 1; continue
    begin["was a known small species until it met something"] += 1
    o = things[meal[0][1]]; u = (meal[0][0] - 1) // 8 * 8; s = o.shapes.get(u) if u >= o.born else None
    k = obs.identify(s[0]) if s else None
    met[f"{d(obs.identify(x.shapes[t][0]))} meets {d(k) if isinstance(k, Species) else 'something irregular'}"] += 1
print("begin", dict(begin)); print("met", met.most_common(15))
