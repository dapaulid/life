"""Children of C9 with 1 to 4 random flips, inv bang, judged like all others in late.py.
children.py RUNS_PER_FLIP OUT.jsonl"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parents[1] / "late"))
import gentle  # noqa: F401  first
import json, random, time
from multiprocessing import Pool
from late import job
from bigbang.rule import Rule
from bigbang.judge import can_have_creatures
from family_tree import C9
if __name__ == "__main__":
    rng = random.Random(9); base = Rule.decode(C9).entries.tolist(); jobs = [dict(name="C9", rule=C9, search="", flips=0)]
    skipped = 0
    for n in (1, 2, 3, 4):
        seen = set()
        while len(seen) < int(sys.argv[1]):
            f = tuple(sorted(rng.sample(range(1, 511), n)))
            if f in seen: continue
            seen.add(f); e = base.copy()
            for i in f: e[i] ^= 1
            r = Rule(e)
            jobs.append(dict(name=f"f{n}-{len(seen)}", rule=r.encode(), search="", flips=n, at=f, corners=not can_have_creatures(r)))
    t = time.time(); by = {j["name"]: j for j in jobs}
    with Pool(gentle.PROCESSES) as p, open(sys.argv[2], "w") as o:
        for r in p.imap_unordered(job, jobs):
            o.write(json.dumps(r | {k: v for k, v in by[r["name"]].items() if k != "search"}) + "\n"); o.flush()
    print("seconds", round(time.time() - t))
