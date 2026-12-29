"""My own check of the guest's claims about C9: the eating chain and the end at tick 17,000."""
import gentle  # noqa: F401
import sys
from multiprocessing import Pool
import numpy as np
from bigbang.rule import Rule
from bigbang.species import find_patterns
from bigbang.world import Start, World
C9 = "020l221g20ew84txpQd86OKL.Ax-zZAxj92CFIcAN20BNq89xEB0KD1gtilVkOmif90wBw0UJ1wJCnLioBat72"
def world(t):
    w = World(Rule.decode(C9), 256, Start.INV_BANG); w.advance(t); return w
def show(w, x, y, r=12):
    ys = (np.arange(y + r, y - r - 1, -1) + 128) % 256; xs = (np.arange(x - r, x + r + 1) + 128) % 256
    return ["".join("#" if v else "." for v in row) for row in w.cells[np.ix_(ys, xs)]]
def end(_):
    w = world(3000); out = []
    while w.tick < 24000:
        out.append((w.tick, w.alive_count, max((len(p) for p in find_patterns(w.cells)), default=0))); w.advance(1000)
    return out
def chain(_):
    w = world(5470); a = show(w, 42, -107)
    v = world(5470)
    # take away the crumb the riser is about to eat: all resting cells near the place
    before = v.cells.copy(); v.advance(2); rest = before & v.cells; v = world(5470)
    ys, xs = (np.arange(-112, -101) + 128) % 256, (np.arange(37, 48) + 128) % 256
    m = np.zeros_like(rest); m[np.ix_(ys, xs)] = 1; gone = rest & m; v.cells = (v.cells & (1 - gone)).astype(np.uint8)
    lines = [f"removed {int(gone.sum())} resting cells at tick 5470"]
    lines += [p + "   " + q for p, q in zip(a, show(v, 42, -107))]
    for t, x, y in ((5500, 42, -92), (5700, 42, 108), (5720, 42, 128)):
        w.advance(t - w.tick); v.advance(t - v.tick)
        lines += [f"--- tick {t} around {x},{y}: real | first crumb removed"] + [p + "   " + q for p, q in zip(show(w, x, y), show(v, x, y))]
    return lines
def run(f): return f(0)
if __name__ == "__main__":
    with Pool(2) as p: e, c = p.map(run, [end, chain])
    print("tick, alive, largest thing"); print(*e); print("\n".join(c))
