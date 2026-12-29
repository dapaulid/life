"""The measure as it is, fixed before looking, on all worlds Dani rated blind."""
import gentle  # noqa: F401
import collections, json, re
from multiprocessing import Pool
import numpy as np
from late import job
M = "C:/Users/dapaulid/projects/life/scratchpad/"
def rank(v): v = np.array(v); return np.array([(v < x).sum() + ((v == x).sum() - 1) / 2 for x in v])
if __name__ == "__main__":
    P = collections.defaultdict(list)
    for b in ("blind", "blind2", "blind3"):
        for line in open(f"{M}{b}/index.md", encoding="utf8"):
            x = re.match(r"\| \[([\w-]+)\]\([^)]*rule=([\w.-]+)[^)]*\) \|(.*)", line)
            if x and (d := re.search(r"\d", x[3])): P[x[2]].append(int(d[0]))
    with Pool(gentle.PROCESSES) as p: R = p.map(job, [dict(name=k, rule=k, search="") for k in P])
    rows = [(np.mean(P[r["rule"]]), r["fresh"] or 0.0) for r in R]
    a, b = np.array(rows).T; rho = np.corrcoef(rank(a), rank(b))[0, 1]
    rng = np.random.default_rng(0); chance = np.mean([np.corrcoef(rank(a), rng.permutation(rank(b)))[0, 1] >= rho for _ in range(5000)])
    print("worlds", len(rows), "rank correlation", round(rho, 2), "at least this by chance", round(chance, 3))
    for q in (0, 1, 2, 3): s = [f for p_, f in rows if q <= p_ < q + 1]; print(q, "points:", len(s), "worlds, median", round(float(np.median(s)), 4), "above 0.05:", sum(f > .05 for f in s), sorted((round(f, 3) for f in s), reverse=True)[:6])
