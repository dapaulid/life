from __future__ import annotations

import numpy as np
import pytest

from bigbang.rule import RULE_SIZE, Rule, RuleError


def test_encode_puts_lowest_entries_first() -> None:
    entries = [0] * RULE_SIZE
    entries[0] = entries[3] = 1  # 1 + 8 in the first character
    entries[6] = 1  # 1 in the second one
    assert Rule(entries).encode() == "91" + "0" * 84


def test_encode_and_decode_are_opposites() -> None:
    entries = np.random.default_rng(1).integers(0, 2, RULE_SIZE)
    rule = Rule(entries)
    assert Rule.decode(rule.encode()) == rule


def test_inverted_twice_is_the_same_rule() -> None:
    rule = Rule(np.random.default_rng(2).integers(0, 2, RULE_SIZE))
    assert rule.inverted() != rule
    assert rule.inverted().inverted() == rule
    assert len({rule, rule.inverted(), rule.inverted().inverted()}) == 2


@pytest.mark.parametrize("text", ["", "0" * 85, "0" * 85 + "!"])
def test_decode_refuses_bad_strings(text: str) -> None:
    with pytest.raises(RuleError):
        Rule.decode(text)


@pytest.mark.parametrize("entries", [[0] * 511, [2] * RULE_SIZE])
def test_bad_entries_are_refused(entries: list[int]) -> None:
    with pytest.raises(RuleError):
        Rule(entries)
