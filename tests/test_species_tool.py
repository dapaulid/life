from __future__ import annotations

import pytest
import species

from bigbang import library


def test_report(capsys: pytest.CaptureFixture[str]) -> None:
    assert species.main(["creatures", "--tick", "900"]) == 0
    lines = capsys.readouterr().out.splitlines()
    assert lines[0] == "worlds/invbang/creatures, start invbang, size 256, tick 900"
    assert any("1 left " in line and "0.25" in line for line in lines)  # walker
    assert any("4 down " in line and "1.00" in line for line in lines)  # faller
    assert any(line.startswith("walker mother") and line.endswith("walker") for line in lines)
    assert any("without species" in line for line in lines)


def test_alone_shows_what_becomes_of_a_creature(capsys: pytest.CaptureFixture[str]) -> None:
    """In the world this one meets a walker instead and becomes a jellyfish."""
    assert species.main(["creatures", "--tick", "1050", "--alone", "114", "68"]) == 0
    lines = capsys.readouterr().out.splitlines()
    assert lines[2].endswith("not recognized")
    assert lines[5].startswith("1050   33")
    assert "1 blinker mother" in lines[-1] and "blinker;" in lines[-1]
    assert "jellyfish" not in "".join(lines)


def test_rule_string_with_another_start(capsys: pytest.CaptureFixture[str]) -> None:
    rule = library.find("creatures", library.load_all()).rule.encode()
    assert species.main([rule, "--start", "invbang", "--tick", "900"]) == 0
    assert "walker mother" in capsys.readouterr().out


def test_alone_until_nothing_is_left(capsys: pytest.CaptureFixture[str]) -> None:
    assert species.main(["creatures", "--tick", "1052", "--alone", "113", "75"]) == 0
    assert capsys.readouterr().out.splitlines()[-1].endswith("nothing")


@pytest.mark.parametrize(
    ("arguments", "message"),
    [("creaturs", "did you mean"), ("player/creatures", "too dense")],
)
def test_mistakes_are_explained(
    arguments: str, message: str, capsys: pytest.CaptureFixture[str]
) -> None:
    with pytest.raises(SystemExit):
        species.main(arguments.split())
    assert message in capsys.readouterr().err
