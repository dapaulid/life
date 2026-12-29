"""Ten good children, drawn at random, and their parent, shuffled: one sheet per parent.
Each world at ticks 236, 1000 and 3000, size 512. Key in scratchpad/, not printed."""
from common import *
import random
from PIL import Image, ImageDraw
from eggpic import trail

R = [json.loads(l) for l in open(OUT / "children.jsonl")]
rnd = random.Random(1229)
key = {}
SIDE = 340
for n, parent in enumerate(("walking-mother", "find-20980", "find-19638")):
    own = [r for r in R if r["parent"] == parent and r.get("good")]
    mother = next(r for r in own if r["way"] == "parent")
    kids = {r["look"]: r for r in own if r["way"] != "parent" and r["look"] != mother["look"]}
    chosen = [mother, *rnd.sample(list(kids.values()), min(10, len(kids)))]
    rnd.shuffle(chosen)
    sheet = Image.new("RGB", (6 * (SIDE + 4), 6 * (SIDE + 4)), "gray")
    for i, r in enumerate(chosen):
        label = f"{'ABC'[n]}{i}"
        key[label] = r
        w = egg_world(Rule.decode(r["rule"]), r["start"], 512)
        for j, t in enumerate((236, 1000, 3000)):
            w.advance(t - w.tick)
            im = trail(w).resize((SIDE, SIDE), Image.Resampling.BOX).point(lambda v: min(255, int(v * 1.8)))
            ImageDraw.Draw(im).text((4, 4), f"{label} t{t}", fill="white")
            sheet.paste(im, ((i % 2 * 3 + j) * (SIDE + 4), i // 2 * (SIDE + 4)))
    sheet.save(OUT / f"kids-{'ABC'[n]}.png")
json.dump(key, open(OUT / "kids-key.json", "w"))
