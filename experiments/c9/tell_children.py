"""Table for children.py. A child is good if at tick 5000 it has room (at most 5 % alive), 5 things or
more, none with half of the cells, and still new shapes."""
import json, sys
R = [json.loads(l) for l in open(sys.argv[1])]
def ok(r, least): return r["fresh"] is not None and r["fresh"] >= least and r["things"] >= 5 and r["big"] < 0.5
print("C9", [{k: r.get(k) for k in ("alive", "fresh", "things", "big", "end")} for r in R if r["flips"] == 0])
print("flips  children  excluded by corners  under 40 cells  crowded  no new shapes  good, fresh>0.01  >0.1  >0.3")
for n in (1, 2, 3, 4):
    G = [r for r in R if r["flips"] == n]
    print(n, len(G), sum(r["corners"] for r in G), sum(r["alive"] < 40 for r in G), sum(r["alive"] > .05 * 65536 for r in G),
          sum(r["fresh"] is not None and r["fresh"] <= 0.01 for r in G), *(sum(ok(r, x) for r in G) for x in (.01, .1, .3)), sep="\t")
G = [r for r in R if r["flips"] and ok(r, .1)]
print("alive of the good ones", sorted(r["alive"] for r in G))
print("never touched: same as C9", sum(r["fresh"] is not None and r["flips"] and (r["alive"], r["end"]) == next((c["alive"], c["end"]) for c in R if not c["flips"]) for r in R))
