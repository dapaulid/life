"""How do the best children go on? Alive and new surroundings per 100 ticks up to tick 10000,
and pictures. longlife.py OUT.png SIZE LABEL ..."""
from common import *
import sys
from multiprocessing import Pool
from PIL import Image, ImageDraw
import gentle
from breed import later  # noqa: F401
from eggpic import trail

AGES = (1000, 3000, 6000, 10000)

def job(a):
    label, rule, egg, size = a
    w = egg_world(Rule.decode(rule), egg, size)
    ims, rows = [], []
    for t in AGES:
        w.advance(t - 112 - w.tick)
        if w.alive_count > 0.1 * size * size:
            rows.append((t, w.alive_count, "dense")); ims.append(trail(w)); continue
        seen, new = set(), 0
        for i in range(100):
            y, x = np.nonzero(w.cells); p = np.pad(w.cells, 3, mode="wrap")
            c = set((p[y[:, None] + 3 + common._DY, x[:, None] + 3 + common._DX] * common._BITS).sum(1).tolist())
            if i >= 50: new += len(c - seen)
            seen |= c; w.advance()
        rows.append((t, w.alive_count, new)); ims.append(trail(w))
    return label, rows, [np.asarray(i) for i in ims]

import common  # noqa: E402
if __name__ == "__main__":
    K = json.load(open(OUT / "kids-key.json")); size = int(sys.argv[2]); S = 480
    jobs = [(l, K[l]["rule"], K[l]["start"], size) for l in sys.argv[3:]]
    sheet = Image.new("RGB", (4 * (S + 4), len(jobs) * (S + 4)), "gray")
    with Pool(gentle.PROCESSES) as p:
        for i, (l, rows, ims) in enumerate(p.imap(job, jobs)):
            print(l, "size", size, rows)
            for j, im in enumerate(ims):
                im = Image.fromarray(im).resize((S, S), 4 if size > S else 0)
                ImageDraw.Draw(im).text((4, 4), f"{l} t{AGES[j]} size {size}", fill="white")
                sheet.paste(im, (j * (S + 4), i * (S + 4)))
    sheet.save(sys.argv[1])
