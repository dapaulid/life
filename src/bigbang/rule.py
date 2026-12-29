"""Rules with two states: what becomes of each arrangement of a neighborhood."""

from __future__ import annotations

from collections.abc import Iterable

import numpy as np

# (dx, dy) of each neighbor, y pointing up. The position in this list is the bit
# of the neighbor in the index into the rule. Same order as `neighCoord` in
# web/player/src/world/simulation.ts: another one would rotate or mirror the worlds.
NEIGHBORS = (
    (0, 0),
    (1, 0),
    (1, 1),
    (0, 1),
    (-1, 1),
    (-1, 0),
    (-1, -1),
    (0, -1),
    (1, -1),
)
RULE_SIZE = 2 ** len(NEIGHBORS)

# Our base 64 alphabet: safe in URLs, and "0" stands for zero bits.
_ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-"
_BITS_PER_CHAR = 6
RULE_STRING_LENGTH = -(-RULE_SIZE // _BITS_PER_CHAR)  # rounded up


class RuleError(ValueError):
    """Not a valid rule."""


class Rule:
    def __init__(self, entries: Iterable[int]) -> None:
        values = list(entries)
        if len(values) != RULE_SIZE:
            raise RuleError(f"a rule needs {RULE_SIZE} entries, not {len(values)}")
        if any(value not in (0, 1) for value in values):
            raise RuleError("the entries of a rule must be 0 or 1")
        self.entries = np.array(values, dtype=np.uint8)
        self.entries.setflags(write=False)

    @classmethod
    def decode(cls, text: str) -> Rule:
        if len(text) != RULE_STRING_LENGTH:
            raise RuleError(f"a rule string has {RULE_STRING_LENGTH} characters, not {len(text)}")
        number = 0
        for char in reversed(text):
            digit = _ALPHABET.find(char)
            if digit < 0:
                raise RuleError(f"character {char!r} is not allowed in a rule string")
            number = number << _BITS_PER_CHAR | digit
        return cls(number >> i & 1 for i in range(RULE_SIZE))

    def encode(self) -> str:
        number = sum(int(entry) << i for i, entry in enumerate(self.entries))
        mask = len(_ALPHABET) - 1
        return "".join(
            _ALPHABET[number >> _BITS_PER_CHAR * i & mask] for i in range(RULE_STRING_LENGTH)
        )

    def inverted(self) -> Rule:
        """The rule of the same world with dead and alive swapped."""
        return Rule(1 - self.entries[::-1])

    def __eq__(self, other: object) -> bool:
        return isinstance(other, Rule) and np.array_equal(self.entries, other.entries)

    def __hash__(self) -> int:
        return hash(self.entries.tobytes())
