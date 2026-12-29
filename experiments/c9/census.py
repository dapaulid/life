"""What lives in C9, and how things come and go. census.py SPLIT.pickle (from family_tree.py)"""
import sys, pickle
from collections import Counter, defaultdict
from family_tree import *  # noqa: F403
from bigbang.species import Observer, Species, Mother, Fate
import numpy as np
things, alive = pickle.load(open(sys.argv[1], "rb"))
obs = Observer(Rule.decode(C9))
T0, T1 = alive[0][0], alive[-1][0]
print("ticks", T0, T1, "size mean cells", round(np.mean([a[1] for a in alive])), "patterns", round(np.mean([a[2] for a in alive])))
# --- species: every 100 ticks, all cells of the shapes stored at that tick
names = {}
def name(k):
    if isinstance(k, Fate): return str(k)
    if k not in names: names[k] = f"{'mother' if isinstance(k, Mother) else 'S'}{len(names)}"
    return names[k]
def kind(th, t):
    s = th.shapes.get(t)
    return obs.identify(s[0]) if s else None
count, cells = Counter(), Counter(); n = 0
for t in range(T0 + 8 - T0 % 8, T1, 96):
    n += 1
    for th in things:
        if th.born <= t <= th.last and t in th.shapes:
            k = name(kind(th, t)); count[k] += 1; cells[k] += len(th.shapes[t][0])
print("\nper moment, mean of", n, "moments")
tot = sum(cells.values())
for k, c in count.most_common(14):
    sp = next((s for s, m in names.items() if m == k), None)
    d = f"period {sp.period} moves {sp.dx},{sp.dy} " + (f"cells {sp.min_cells}-{sp.max_cells}" if isinstance(sp, Species) else "children " + " ".join(name(x) for x in sp.children)) if sp else ""
    print(f"{k:32} {c/n:7.2f}  {100*cells[k]/tot:5.1f} % of cells  {d}")
# --- lives: only things that lasted at least MIN ticks
for MIN in (1, 12, 40):
    real = [x for x in things if x.last - x.born >= MIN - 1]
    ends = Counter(x.end for x in real); born = sum(x.born > T0 for x in real)
    k = (T1 - T0) / 100
    print(f"\nlasting {MIN}+ ticks: per 100 ticks born by a split {born/k:.1f}, merged {ends['merged']/k:.1f}, gone {ends['gone']/k:.1f}")
    if MIN == 12:
        print("per 500 ticks (born, merged, gone, there at the end):")
        for a in range(T0, T1, 500):
            b = a + 500
            print("  ", a, sum(a < x.born <= b for x in real), sum(x.end == "merged" and a < x.last <= b for x in real), sum(x.end == "gone" and a < x.last <= b for x in real), sum(x.born <= b <= x.last for x in real))
# --- large things
big = [x for x in things if max(x.sizes) >= 80]
print("\nthings that ever had 80+ cells:", len(big), "| median lifetime", np.median([x.last - x.born for x in big]), "| ends", Counter(x.end for x in big))
rows = []
for x in big:
    if x.born <= T0: continue
    i = next(i for i, s in enumerate(x.sizes) if s >= 80); 
    ate = [e for e in x.eaten if e[0] <= x.born + i]
    large = [e for e in ate if e[2] >= 40]
    rows.append((x.sizes[0], sum(e[2] for e in ate), len(large), x.id))
print("born inside the window:", len(rows), "| born with 40+ cells (split off):", sum(r[0] >= 40 for r in rows), "| of the others, swallowed a thing of 40+ on the way:", sum(r[0] < 40 and r[2] > 0 for r in rows), "| grew without one:", sum(r[0] < 40 and r[2] == 0 for r in rows))
print("size at the end of those gone:", sorted(x.sizes[-1] for x in big if x.end == "gone"))
dec = Counter(min(int(np.argmax(x.sizes)) * 4 // len(x.sizes), 3) for x in big if x.end != "alive"); print("peak in quarter of life:", dict(sorted(dec.items())))
