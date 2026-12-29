"""Random good children (fresh over 0.1) at tick 5000, 4 per number of flips, C9 hidden among them."""
import sys, json, random
from family_tree import *  # noqa: F403
from PIL import Image, ImageDraw
R = [json.loads(l) for l in open(sys.argv[1])]; rng = random.Random(4)
P = [r for r in R if r["flips"] == 0]
for n in (1, 2, 3, 4): P += rng.sample([r for r in R if r["flips"] == n and r["fresh"] is not None and r["fresh"] > .1 and r["things"] >= 5 and r["big"] < .5], 4 if n < 4 else 3)
rng.shuffle(P); out = Image.new("RGB", (4 * 516, 4 * 516), "gray"); key = {}
for i, r in enumerate(P):
    w = world("inv", 256, r["rule"]); w.advance(5000); img = np.zeros((256, 256, 3), np.uint8)
    for j in range(12): f = j / 11; img[w.cells > 0] = (int(40 + 215 * f), int(110 - 20 * f), int(255 * (1 - f))); w.advance()
    im = Image.fromarray(img[::-1]).resize((512, 512), 0); ImageDraw.Draw(im).text((5, 5), f"K{i}", fill="white"); out.paste(im, (i % 4 * 516, i // 4 * 516))
    key[f"K{i}"] = {k: r[k] for k in ("name", "flips", "fresh", "alive", "rule")}
out.save(sys.argv[2]); json.dump(key, open(sys.argv[3], "w"), indent=1)
