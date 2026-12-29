"""What comes out when two creatures meet, alone in an endless empty world?

react.py SECONDS WORLD ...

Generation 0 are the most frequent finite species of the world. Pairs of them meet at random
offsets and phases. New finite species that come out are the next generation, and meet the
frequent ones of before. A meeting counts only if the two influence each other: something is
different from both living alone."""

from common import *  # noqa: F403  first
import os
import sys
import time
from collections import Counter
from multiprocessing import Pool

import gentle
from bigbang.species import Mother, Observer, Species, SpeciesError
from bigbang.world import Start

EGGS = {"walking-mother": 35, "find-20980": 250, "find-19638": 236}
PER_GENERATION = 4
GENERATIONS = int(os.environ.get("GENERATIONS", 3))
MEETINGS = 60  # per pair
TRIES = 800
REACH = 9  # cells, offset at the start
WAIT = 120  # ticks until they have met, or have missed each other
SETTLE = 240  # ticks for the outcome to become recognizable
MAX_CELLS = 160


def frequent(rule, name):
    observer, count = Observer(rule), Counter()
    atoms = Atoms(observer)
    worlds = [(World(rule, 256, Start.INV_BANG), (300, 600, 1000))]
    if name in EGGS:
        worlds.append((egg_world(rule, EGGS[name], 512), (400, 900, 1500)))
    for w, ticks in worlds:
        for t in ticks:
            w.advance(t - w.tick)
            try:
                for s in observer.observe(w.cells):
                    if isinstance(s.kind, Species):
                        count.update(atoms.parts(s.kind))
            except SpeciesError:
                pass
    return count


class Atoms:
    """A clump of species that stand or fly side by side without touching is not a new one."""

    def __init__(self, observer):
        self.observer, self.known = observer, {}

    def parts(self, kind):
        if isinstance(kind, Mother):
            return (kind,)
        if kind not in self.known:
            self.known[kind] = self._split(kind)
        return self.known[kind]

    def _split(self, kind):
        whole = list(kind.shape)
        for _ in range(min(kind.period, 8)):  # parts may look like one in some phases
            for gap in (1, 2):
                labels, count = groups(np.array(whole), gap)
                if count < 2:
                    continue
                parts = [[s for s, l in zip(whole, labels, strict=True) if l == i] for i in range(count)]
                if self._independent(whole, parts, kind.period):
                    kinds = [self.observer.identify(part) for part in parts]
                    if all(isinstance(k, Species) for k in kinds):
                        return tuple(p for k in kinds for p in self.parts(k))
            whole = self.observer.advance(whole)
        return (kind,)

    def _independent(self, whole, parts, period):
        for _ in range(period):
            whole = self.observer.advance(whole)
            parts = [self.observer.advance(p) for p in parts]
            if set(whole) != set().union(*parts):
                return False
        return True


def later(observer, spots, ticks):
    for _ in range(ticks):
        spots = observer.advance(spots)
    return spots


def meet(observer, atoms, a, b, rng):
    """None if they miss each other, otherwise the kinds that come out, or a word."""
    first = later(observer, a.shape, int(rng.integers(a.period)))
    second = later(observer, b.shape, int(rng.integers(b.period)))
    ox, oy = (int(v) for v in rng.integers(-REACH, REACH + 1, 2))
    x0, y0 = first[0]
    x1, y1 = second[0]
    second = [(x - x1 + x0 + ox, y - y1 + y0 + oy) for x, y in second]
    if min(max(abs(x - u), abs(y - v)) for x, y in first for u, v in second) <= 3:
        return None  # too close, that would be a new pattern and not a meeting
    both = [*first, *second]
    for _ in range(WAIT):
        first, second, both = map(observer.advance, (first, second, both))
        if set(both) != set(first) | set(second):
            break
        if min(max(abs(x - u), abs(y - v)) for x, y in first for u, v in second) > 2 * REACH + 8:
            return None
    else:
        return None
    for tick in range(SETTLE):
        if not both:
            return ()
        if len(both) > MAX_CELLS:
            return "large"
        if tick >= 30 and tick % 15 == 0:
            kinds = [s.kind for s in observer.observe_plane(both)]
            if all(isinstance(k, Species | Mother) for k in kinds):
                return tuple(sorted((p for k in kinds for p in atoms.parts(k)), key=repr))
        both = observer.advance(both)
    return "never settles"


def pair_job(args):
    rule, a, b, seed = args
    rng = np.random.default_rng(seed)
    observer, out = Observer(Rule.decode(rule)), Counter()
    atoms = Atoms(observer)
    for _ in range(TRIES):
        r = meet(observer, atoms, a, b, rng)
        if r is not None:
            out[r] += 1
            if out.total() >= MEETINGS:
                break
    return a, b, out


def kind_of(a, b, out):
    if isinstance(out, str):
        return out
    if not out:
        return "both gone"
    if any(isinstance(k, Mother) for k in out):
        return "a mother"
    if any(k not in (a, b) for k in out):
        return "something else"
    before, after = Counter([a, b]), Counter(out)
    if before == after:
        return "both unchanged"
    return "one gone" if after < before else "more of the same" if len(out) > 2 else "one becomes the other"


def text(s):
    return f"{s.min_cells}-{s.max_cells} cells p{s.period} ({s.dx},{s.dy})"


def study(pool, name, end):
    rule = rule_named(name)
    count = frequent(rule, name)
    print(f"\n=== {name}: {len(count)} species seen")
    names = {}
    generation = [s for s, _ in count.most_common(PER_GENERATION)]
    known, everything = [], []
    ever = set(generation)  # came out in an earlier generation, also if not chosen
    for g in range(GENERATIONS):
        for s in generation:
            names[s] = f"{'ABC'[g]}{generation.index(s) + 1}"
            print("  ", names[s], text(s), "seen in the world", count.get(s, 0))
        pairs = [(a, b) for i, a in enumerate(generation) for b in [*generation[i:], *known]]
        pairs = [(a, b) for a, b in pairs if a != b or a.period > 1]
        jobs = [(rule.encode(), a, b, [g, i]) for i, (a, b) in enumerate(pairs)]
        new, total = Counter(), Counter()
        for a, b, out in pool.imap(pair_job, jobs):
            classes = Counter()
            for r, n in out.items():
                classes[kind_of(a, b, r)] += n
                if not isinstance(r, str):
                    for k in set(r):
                        if isinstance(k, Species) and k not in names:
                            new[k] += n
                everything.append((names[a], names[b], r, n))
            total += classes
            if time.monotonic() > end:
                print("   out of time")
                return names, everything
        known += generation
        n = max(1, total.total())
        print("   meetings", total.total(), {k: f"{v / n:.0%}" for k, v in total.most_common()})
        first = [k for k in new if k not in ever]
        print("   come out for the first time:", len(first), "| of these also in the world:", sum(k in count for k in first))
        ever |= set(new)
        generation = [s for s, _ in Counter({k: new[k] for k in first}).most_common(PER_GENERATION)]
        if not generation:
            print("   closed: nothing new")
            break
    return names, everything


def network(names, everything):
    """Who is made from others, and which meetings give more than they take?"""
    made, more, total = {}, 0, 0
    for a, b, r, n in everything:
        total += n
        if isinstance(r, str):
            continue
        more += n * (len(r) > 2)
        for k in set(r):
            if isinstance(k, Species) and k in names and names[k] not in (a, b):
                made.setdefault(names[k], Counter())[f"{a}+{b}"] += n
    print("   made from others:", {k: v.most_common(4) for k, v in sorted(made.items())})
    print(f"   {total} meetings, {more} with more than two things afterwards")


if __name__ == "__main__":
    end = time.monotonic() + float(sys.argv[1])
    with Pool(gentle.PROCESSES) as pool:
        for name in sys.argv[2:]:
            network(*study(pool, name, end))
            print(time.strftime("%H:%M:%S"), flush=True)
        pool.terminate()
