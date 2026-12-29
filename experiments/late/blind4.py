"""Fourth blind test: finds that still invent at tick 5000 against other bred finds. Prints nothing about them."""
import json, random, re
from collections import Counter
from pathlib import Path
from bigbang import player
from bigbang.library import StoredWorld, load_all
from bigbang.rule import Rule
from bigbang.world import Start
M = Path("C:/Users/dapaulid/projects/life/scratchpad"); F = M / "blind4"; F.mkdir(exist_ok=True)
assert not (F / "key.json").exists(), "already drawn"
seen = {k["name"] for t in ("blind", "blind2", "blind3") for k in json.load(open(M / t / "key.json")).values()}
seen |= set(re.findall(r"find-\d+", (M.parent / "finds/2026-12-28-212805-breed/index.md").read_text(encoding="utf-8")))
seen |= {"C9"}; kept = {w.rule.encode() for w in load_all()}
R = [r for r in map(json.loads, open(M / "brainstorm/late.jsonl")) if r["fresh"] is not None and r["bred"] and r["name"] not in seen and r["rule"] not in kept
     and r["things"] >= 5 and r["big"] < 0.5 and r["alive"] <= 0.03 * 65536 and r["end"] > 40]
new, other = [r for r in R if r["fresh"] >= 0.3], [r for r in R if r["fresh"] < 0.05]
drawn = [("inventive", r) for r in random.sample(new, 10)] + [("other", r) for r in random.sample(other, 10)]
random.shuffle(drawn); key, lines = {}, []
for i, (kind, f) in enumerate(drawn, 1):
    n = f"tide-{i:02}"; key[n] = {"kind": kind, **f}
    lines.append(f"| [{n}]({player.markdown_link(StoredWorld(n, Rule.decode(f['rule']), 256, Start.INV_BANG), F, 'blind')}) |  |  |")
(F / "key.json").write_text(json.dumps(key, indent=1))
(F / "index.md").write_text("""# Fourth blind test

20 worlds, a click opens the player. Please do not open `key.json` before all are rated, nor the pictures `late1.png` and `late2.png`.

**Let each world run to about tick 5000** before you decide (turn up the speed), this time it is about what is left then.

0 boring, clicked away; 1 okay, but seen before; 2 something striking; 3 want to see it again; 4 extraordinary; 5 life!

Fixed before the test: two groups of 10. We compare their means, and count it as a success from 1.0 points of difference on, if chance does that in less than 5 % of the draws.

| World | Points | Notes |
| --- | --- | --- |
""" + "\n".join(lines) + "\n", encoding="utf-8")
print(len(new), "and", len(other), "to choose from;", Counter(k["kind"] for k in key.values()))
