from __future__ import annotations

import pytest
import species


def test_report(capsys: pytest.CaptureFixture[str]) -> None:
    assert species.main(["creatures", "--tick", "900"]) == 0
    lines = capsys.readouterr().out.splitlines()
    assert lines[0] == "worlds/invbang/creatures, start invbang, size 256, tick 900"
    assert any("1 left " in line and "0.25" in line for line in lines)  # walker
    assert any("4 down " in line and "1.00" in line for line in lines)  # faller
    assert any(line.startswith("walker mother") and line.endswith("walker") for line in lines)
    assert any("without species" in line for line in lines)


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
