"""Breeds worlds: children of worlds we like, and children of these children.

Nothing here knows what a good world is, all our numbers for that have failed
(docs/search.md). A child has to be a find, as in the search, and different from
all worlds we have. So the families spread into all directions, and Dani chooses
from what families the next night starts.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass

import numpy as np

from .fingerprint import Fingerprint, distances
from .rule import RULE_SIZE, Rule

# Closer than this, two worlds look like brothers. Provisional, chosen by eye
# from children of `dandelion`, `creatures` and `mirage`.
MIN_DISTANCE = 0.12
# Entries flipped. With up to 4 about 70 % of the children are finds, with 16
# still 25 %, with 48 none.
FLIPS = (1, 2, 4, 8, 16)
CROSSING_SHARE = 0.1  # of the children have a second parent from another family


@dataclass(frozen=True, eq=False)
class Member:
    name: str
    family: str  # name of its founder
    rule: Rule
    fingerprint: Fingerprint
    generation: int = 0
    distance: float = 0.0  # from the founder


@dataclass(frozen=True)
class Child:
    """Not judged yet."""

    rule: Rule
    parent: Member
    origin: str


class Population:
    def __init__(self, founders: Sequence[Member]) -> None:
        self.families: dict[str, list[Member]] = {founder.family: [founder] for founder in founders}
        self._fingerprints = [founder.fingerprint for founder in founders]
        self._next_family = 0

    def breed(self, rng: np.random.Generator) -> Child:
        """The families take turns. Within a family, everyone has the same chance."""
        names = list(self.families)
        name = names[self._next_family % len(names)]
        self._next_family += 1
        parent = _choose(self.families[name], rng)
        others = [other for other in names if other != name]
        if others and rng.random() < CROSSING_SHARE:
            partner = _choose(self.families[others[int(rng.integers(len(others)))]], rng)
            return Child(crossed(parent.rule, partner.rule, rng), parent, f"x {partner.name}")
        flips = int(rng.choice(FLIPS))
        return Child(mutated(parent.rule, flips, rng), parent, f"{flips} flipped")

    def claim(self, fingerprint: Fingerprint) -> bool:
        """Is it new? Then the next one like it is not."""
        if distances(fingerprint, np.array(self._fingerprints)).min() < MIN_DISTANCE:
            return False
        self._fingerprints.append(fingerprint)
        return True

    def add(self, name: str, child: Child, fingerprint: Fingerprint) -> Member:
        family = self.families[child.parent.family]
        distance = float(distances(fingerprint, family[0].fingerprint[np.newaxis])[0])
        member = Member(
            name,
            child.parent.family,
            child.rule,
            fingerprint,
            child.parent.generation + 1,
            distance,
        )
        family.append(member)
        return member


def mutated(rule: Rule, flips: int, rng: np.random.Generator) -> Rule:
    entries = rule.entries.copy()
    # the first and the last one stay: empty space stays empty, full space full
    entries[rng.choice(np.arange(1, RULE_SIZE - 1), flips, replace=False)] ^= 1
    return Rule(entries.tolist())


def crossed(first: Rule, second: Rule, rng: np.random.Generator) -> Rule:
    """Each entry from one of the two."""
    return Rule(np.where(rng.random(RULE_SIZE) < 0.5, first.entries, second.entries).tolist())


def representatives(family: Sequence[Member], count: int) -> list[Member]:
    """Some children, from close to the founder to far away, as different from each
    other as possible."""
    children = sorted(family[1:], key=lambda member: member.distance)
    chosen: list[Member] = []
    for part in np.array_split(np.arange(len(children)), count):
        if len(part) == 0:
            continue
        seen = np.array([member.fingerprint for member in [family[0], *chosen]])
        candidates = [children[i] for i in part]
        chosen.append(
            max(candidates, key=lambda member: float(distances(member.fingerprint, seen).min()))
        )
    return chosen


def _choose(members: Sequence[Member], rng: np.random.Generator) -> Member:
    return members[int(rng.integers(len(members)))]
