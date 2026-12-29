"""Pictures of eggs in an empty world: eggpic.py OUT NAME:EGG ..., one row each, trails of 12 ticks."""
import gentle  # noqa: F401
import sys
import numpy as np
from PIL import Image, ImageDraw
from common import rule_named, egg_world

def trail(w, n=12):
    s = w.size; img = np.zeros((s, s, 3), np.uint8)
    for i in range(n):
        f = i / (n - 1)
        img[w.cells > 0] = (int(40 + 215 * f), int(110 - 20 * f), int(255 * (1 - f)))
        w.advance()
    return Image.fromarray(img[::-1])

if __name__ == "__main__":
    out, rows = sys.argv[1], []
    for spec in sys.argv[2:]:
        name, egg = spec.split(":")
        w = egg_world(rule_named(name), int(egg), 512)
        row = Image.new("RGB", (4 * 516, 516), "gray")
        for i, t in enumerate((60, 236, 1000, 3000)):
            w.advance(t - w.tick); im = trail(w)
            if t <= 60: im = im.crop((128, 128, 384, 384)).resize((512, 512), 0)
            ImageDraw.Draw(im).text((5, 5), f"{spec} tick {t} alive {w.alive_count}" + (" 2x" if t <= 60 else ""), fill="white")
            row.paste(im, (i * 516, 0))
        rows.append(row)
    o = Image.new("RGB", (4 * 516, 516 * len(rows)))
    for i, r in enumerate(rows): o.paste(r, (0, 516 * i))
    o.save(out)
