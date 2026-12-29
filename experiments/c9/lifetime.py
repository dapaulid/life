"""How long does C9 live before everything repeats? By size of the world. Every run starts
from its own random patches, 10 x 10 cells, one per 32 x 32 (one flipped cell was not enough,
it mostly dies and leaves the same future). Exact: the same state as 6 sizes ago
(all known creatures of C9 are back in place after that).

    lifetime.py PROCESSES UNTIL SIZE:RUNS ..."""
import sys, time
from multiprocessing import Pool
from family_tree import *  # noqa: F403
def life(job):
    size, seed, until = job
    w = world("inv", size); rng = np.random.default_rng([size, seed]); k = np.zeros((size, size), np.uint8)
    for _ in range((size // 32) ** 2):
        y, x = rng.integers(0, size, 2); r = (np.arange(10) + y) % size; c = (np.arange(10) + x) % size
        k[np.ix_(r, c)] = rng.integers(0, 2, (10, 10))
    w.cells = k
    old = None
    while w.tick < until:
        old = w.cells.copy(); w.advance(6 * size)
        if (old == w.cells).all(): return size, seed, w.tick - 6 * size, w.alive_count
    return size, seed, None, w.alive_count
if __name__ == "__main__":
    until = int(sys.argv[2]); jobs = [(int(s), i, until) for a in sys.argv[3:] for s, n in [a.split(":")] for i in range(int(n))]
    t = time.time(); out = {}
    with Pool(min(4, int(sys.argv[1]))) as p:
        for s, i, d, a in p.imap_unordered(life, jobs, chunksize=1): out.setdefault(s, []).append((d, a))
    for s, v in sorted(out.items()):
        dead = sorted(d for d, _ in v if d is not None); alive = [a for d, a in v if d is None]
        # constant risk per tick: total time lived, divided by deaths
        risk = (sum(d for d in dead) + len(alive) * until) / max(1, len(dead))
        print(f"size {s}: {len(v)} runs, {len(dead)} ended by tick {until}, mean life {'over ' if not dead else ''}{risk:.0f}, ends at {dead[:30]}")
    print("seconds", round(time.time() - t))
