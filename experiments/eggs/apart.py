"""How many separate things (cells up to 3 apart belong together) at tick 236? apart.py IN OUT"""
from common import *  # noqa: F403  first
import sys
from multiprocessing import Pool
import gentle

def job(e):
    w = egg_world(Rule.decode(e["rule"]), e.get("start", SINGLE), 512)
    for _ in range(236):
        w.advance()
        if w.alive_count > 0.1 * 512 * 512:
            return e | {"things": None}
    p = np.argwhere(w.cells)
    if len(p) == 0:
        return e | {"things": 0}
    labels, count = groups(p)
    return e | {"things": count, "biggest": float(np.bincount(labels).max() / len(p)), "cells": len(p), "shape": hash(shape(w.cells))}

if __name__ == "__main__":
    work = [json.loads(line) for line in open(sys.argv[1])]
    with Pool(gentle.PROCESSES) as pool, open(sys.argv[2], "w") as out:
        for r in pool.imap_unordered(job, work):
            out.write(json.dumps(r) + "\n")
