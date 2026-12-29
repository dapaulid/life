"""Do the 53 of 300 stand with other limits? The lives of the nursery again, with another memory."""
import sys
import fresh
from common import *
from multiprocessing import Pool
import gentle

def job(e):
    fresh.MEMORY = e["memory"]
    f = fresh.freshness(Rule.decode(e["rule"]), e["start"])
    return e["name"], e["start"], e["memory"], f["parts"][3] if f else 0

if __name__ == "__main__":
    L = [dict(name=r["name"], rule=r["rule"], **l) for i in range(3) for r in map(json.loads, open(OUT / f"nursery-{i}.jsonl")) for l in r["lives"]]
    last = {(l["name"], l["start"], 100): l["parts"][3] for l in L}
    # memory only matters for lives of separate things; longer memory can only make fewer new
    some = [l for l in L if l["things"] >= 3 and l["biggest"] < 0.8]
    with Pool(gentle.PROCESSES) as p:
        for n, s, m, x in p.imap_unordered(job, [dict(name=l["name"], rule=l["rule"], start=l["start"], memory=m) for l in some for m in (50, 200)]):
            last[n, s, m] = x
    def rules(memory, things, share, new=1):
        return {l["name"] for l in L if l["things"] >= things and l["biggest"] < share and last.get((l["name"], l["start"], memory), 0) >= new}
    base = rules(100, 5, 0.5)
    print("base", len(base))
    for a in [(50, 5, .5), (200, 5, .5), (100, 3, .5), (100, 10, .5), (100, 5, .3), (100, 5, .7), (100, 5, .5, 20), (100, 5, .5, 100), (200, 10, .3), (50, 3, .7)]:
        x = rules(*a); print(a, len(x), "of the 53:", len(x & base))
