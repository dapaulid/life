"""Many worlds on one sheet, trails of 12 ticks. sheet.py IN.json OUT.png TICK FROM COUNT [SIZE]"""
from common import *  # noqa: F403
import sys
from PIL import Image, ImageDraw
from eggpic import trail

def unique(rows):
    seen, out = set(), []
    for r in rows:
        k = str(r["pops"])
        if k not in seen:
            seen.add(k)
            out.append(r)
    return out

if __name__ == "__main__":
    rows = unique(json.load(open(sys.argv[1])))
    tick, first, count = map(int, sys.argv[3:6])
    size = int(sys.argv[6]) if len(sys.argv) > 6 else 512
    cols, side = 4, 512
    part = rows[first : first + count]
    sheet = Image.new("RGB", (cols * (side + 4), -(-len(part) // cols) * (side + 4)), "gray")
    for i, r in enumerate(part):
        w = egg_world(Rule.decode(r["rule"]), r.get("start", SINGLE), size)
        w.advance(tick)
        im = trail(w)
        if size > side:
            a = np.asarray(im).reshape(side, size // side, side, size // side, 3).max((1, 3))
            im = Image.fromarray(a)
        d = ImageDraw.Draw(im)
        d.text((4, 4), f"{first + i} {r.get('name') or r.get('parent') or r['kind']}", fill="white")
        sheet.paste(im, (i % cols * (side + 4), i // cols * (side + 4)))
    sheet.save(sys.argv[2])
    print(len(rows), "different")
