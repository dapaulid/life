"""Eggs: up to 3 x 3 living cells in an empty world. What hatches, and is it alive?

A single cell becomes, after one tick, the egg that the nine rule entries with exactly one
living neighbor (or itself) describe. So the true big bang is an egg written into the rule.
"""

import gentle  # noqa: F401  first

import json
from pathlib import Path

import numpy as np

from bigbang import library
from bigbang.rule import NEIGHBORS, Rule
from bigbang.world import World

MAIN = Path("C:/Users/dapaulid/projects/life")
HERE = Path(__file__).parent
OUT = HERE.parents[1] / "scratchpad"
# the 49 cells around a cell, as bits
_DY, _DX = (a.ravel() for a in np.mgrid[-3:4, -3:4])
_BITS = np.uint64(1) << np.arange(49, dtype=np.uint64)
MEMORY = 100  # ticks; what repeats within them is not new


def egg_world(rule, egg, size):
    """Bit 0 is the lower left corner, row by row; 16 is the single cell in the middle."""
    w = World(rule, size)
    w.cells = np.zeros((size, size), np.uint8)
    c = size // 2
    for i in range(9):
        if egg >> i & 1:
            w.cells[c - 1 + i // 3, c - 1 + i % 3] = 1
    return w


SINGLE = 16
# entry of the rule that decides bit i of the egg after one tick of a single cell:
# the cell at offset (dx, dy) sees the living one at (-dx, -dy)
SINGLE_ENTRIES = [1 << NEIGHBORS.index((-(i % 3 - 1), -(i // 3 - 1))) for i in range(9)]


def first_egg(rule):
    return sum(int(rule.entries[e]) << i for i, e in enumerate(SINGLE_ENTRIES))


def grafted(rule, egg):
    entries = rule.entries.copy()
    for i, e in enumerate(SINGLE_ENTRIES):
        entries[e] = egg >> i & 1
    return Rule(entries.tolist())


def shape(cells):
    """The pattern without its position."""
    y, x = np.nonzero(cells)
    if len(y) == 0:
        return b""
    part = cells[y.min() : y.max() + 1, x.min() : x.max() + 1]
    return bytes([part.shape[0] % 256, part.shape[1] % 256]) + part.tobytes()


def hatches(rule, egg, seen=None):
    """As in round 1: 60 cells to 8 % alive at tick 400, size 128. `seen` skips eggs that
    become the same pattern as an earlier one."""
    w = egg_world(rule, egg, 128)
    for tick in (4, 12, 40):
        w.advance(tick - w.tick)
        if seen is not None or tick == 40:
            s = shape(w.cells)
            if not s:
                return False
            if seen is not None:
                if (tick, s) in seen:
                    return False
                seen.add((tick, s))
    if w.alive_count > 0.2 * 128 * 128:
        return False
    w.advance(400 - w.tick)
    return 60 <= w.alive_count < 0.08 * 128 * 128


def groups(points, gap=3):
    """Things: living cells up to `gap` apart belong together. Returns a label per point."""
    cell = {(int(y), int(x)): i for i, (y, x) in enumerate(points)}
    label = [-1] * len(points)
    count = 0
    for i in range(len(points)):
        if label[i] >= 0:
            continue
        label[i] = count
        stack = [i]
        while stack:
            y, x = points[stack.pop()]
            for dy in range(-gap, gap + 1):
                for dx in range(-gap, gap + 1):
                    j = cell.get((int(y) + dy, int(x) + dx))
                    if j is not None and label[j] < 0:
                        label[j] = count
                        stack.append(j)
        count += 1
    return np.array(label), count


def biography(rule, egg, size=512, until=240, every=60):
    """Without any edge (until < size / 2). A cell is restless if its 7 x 7 surroundings were
    nowhere in the world during the last MEMORY ticks. At some moments we count things, and
    restless things: those with a restless cell in this tick or the 3 before."""
    w = egg_world(rule, egg, size)
    last = {}
    recent = []
    rows = []
    samples = []
    fresh = 0
    while True:
        y, x = np.nonzero(w.cells)
        if len(y) == 0 or len(y) > 0.08 * size * size:
            break
        padded = np.pad(w.cells, 3, mode="wrap")
        codes = (padded[y[:, None] + 3 + _DY, x[:, None] + 3 + _DX] * _BITS).sum(1)
        t = w.tick
        new = np.array([t - last.get(c, -10**9) > MEMORY for c in codes.tolist()])
        last.update(dict.fromkeys(codes.tolist(), t))
        recent = [*recent[-3:], np.stack([y[new], x[new]], 1)]
        fresh += int(new.sum())
        if t % 5 == 0:
            points = np.stack([y, x], 1)
            labels, count = groups(points)
            mask = np.zeros((size, size), bool)
            for p in recent:
                mask[p[:, 0], p[:, 1]] = True
            for _ in range(4):  # a thing moves at most one cell per tick
                mask |= np.roll(mask, 1, 0) | np.roll(mask, -1, 0)
                mask |= np.roll(mask, 1, 1) | np.roll(mask, -1, 1)
            hot = np.unique(labels[mask[y, x]])
            sizes = np.bincount(labels, minlength=count)
            samples.append(
                (
                    len(y),
                    count,
                    len(hot),
                    int(sizes[hot].sum()) if len(hot) else 0,
                    int(sizes[hot].max()) if len(hot) else 0,
                    int(np.median(sizes)),
                )
            )
        if t and t % every == 0:
            m = np.mean(samples, axis=0)
            names = ("cells", "things", "restless", "restless_cells", "biggest", "median")
            row = {"tick": t} | {n: round(float(v), 1) for n, v in zip(names, m, strict=True)}
            row |= {"new": fresh, "box": [int(np.ptp(x)) + 1, int(np.ptp(y)) + 1]}
            rows.append(row)
            samples, fresh = [], 0
        if t >= until:
            break
        w.advance()
    return rows


def rule_named(name):
    scene = MAIN / "data" / "scenes" / f"{name}.json"
    if scene.exists():
        return Rule.decode(json.loads(scene.read_text(encoding="utf8"))["rule"])
    for f in finds():
        if f["name"] == name:
            return Rule.decode(f["rule"])
    return library.find(name, library.load_all()).rule


def finds():
    with open(MAIN / "finds/all.jsonl", encoding="utf8") as f:
        return [json.loads(line) for line in f]
