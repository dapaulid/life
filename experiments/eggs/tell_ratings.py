from common import *
K = json.load(open(OUT / "kids-key.json"))
P = {l.split()[0]: int(l.split()[1]) for l in open(HERE / "my-ratings-children.txt").read().splitlines()[1:]}
for g in "ABC":
    m = next(k for k in K if k[0] == g and K[k]["way"] == "parent")
    kids = [P[k] for k in K if k[0] == g and k != m]
    print(K[m]["parent"], "parent", m, P[m], "children", sorted(kids), "mean", round(float(np.mean(kids)), 2), "better", sum(x > P[m] for x in kids), "of", len(kids))
for k in ("A4", "A7", "A10", "C1", "C4", "C9", "C3", "C5"):
    r = K[k]
    print(k, r["flips"], "flipped, fresh", round(r["fresh"], 3), "later", r["later"], r["rule"])
