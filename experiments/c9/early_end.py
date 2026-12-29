"""The inv bang of size 256 ends around tick 17,000, random starts live about a hundred times longer.
Chance? The same world with one random 10 x 10 patch at tick 3000 (its own future), until 40,000."""
from multiprocessing import Pool
from family_tree import *  # noqa: F403
def go(seed):
    w = world("inv", 256); w.advance(3000); rng = np.random.default_rng(seed); k = w.cells.copy(); y, x = rng.integers(0, 246, 2)
    k[y:y + 10, x:x + 10] = rng.integers(0, 2, (10, 10)); w.cells = k
    while w.tick < 40000:
        old = w.cells.copy(); w.advance(1536)
        if (old == w.cells).all(): return w.tick
if __name__ == "__main__":
    with Pool(4) as p: print("ended at (None: still going at 40,000)", p.map(go, range(32), chunksize=1))
