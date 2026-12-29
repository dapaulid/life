"""The 20 best of the nursery mixed with 12 others that hatch, shuffled, for looking without
knowing. Fixed before looking: at least 5 things, none with half of the cells, something new
in the last quarter, then by freshness, one egg per rule. blind.py build | key"""

from common import *  # noqa: F403
import random
import sys


def lives():
    out = []
    for p in OUT.glob("nursery-*.jsonl"):
        for line in open(p):
            r = json.loads(line)
            for l in r["lives"]:
                out.append({k: v for k, v in r.items() if k != "lives"} | l)
    return out


def good(l):
    return l["things"] >= 5 and l["biggest"] < 0.5 and l["parts"][3] > 0


def one_per_rule(ls):
    seen, out = set(), []
    for l in ls:
        if l["name"] not in seen:
            seen.add(l["name"])
            out.append(l)
    return out


if __name__ == "__main__":
    if sys.argv[1] == "build":
        ls = lives()
        top = one_per_rule(sorted(filter(good, ls), key=lambda l: -l["fresh"]))
        rest = one_per_rule(random.Random(5).sample(ls, len(ls)))
        names = {l["name"] for l in top[:20]}
        rest = [l for l in rest if l["name"] not in names][:12]
        both = [l | {"kind": "top"} for l in top[:20]] + [l | {"kind": "other"} for l in rest]
        random.Random(6).shuffle(both)
        json.dump(both, open(OUT / "blind-key.json", "w"))
        hidden = [{"rule": l["rule"], "start": l["start"], "pops": i, "kind": "?"} for i, l in enumerate(both)]
        json.dump(hidden, open(OUT / "blind-look.json", "w"))
        print(len(ls), "lives,", len(top), "rules with a good one, looking at", len(both))
    else:
        for i, l in enumerate(json.load(open(OUT / "blind-key.json"))):
            print(i, l["kind"], l["name"], "egg", l["start"], "fresh", round(l["fresh"], 4), "things", l["things"], "cells", l["pops"][-1], l["origin"][:40])
