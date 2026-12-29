"""Rides along with the riser of tick 5480 (one cell up per tick), one picture every few ticks."""
import sys
from family_tree import *  # noqa: F403
from PIL import Image, ImageDraw
S = 256; m = 128
w = world("inv", S); w.advance(5476); x0, y0 = 48, -114 - 4
t0 = w.tick; ticks = [int(a) for a in sys.argv[2:]]; tiles = []
for t in ticks:
    w.advance(t - w.tick); cy = y0 + (t - t0); r = 20
    rows = [(cy + dy + m) % S for dy in range(r, -r, -1)]; cols = [(x0 - 3 + dx + m) % S for dx in range(-r, r)]
    a = w.cells[np.ix_(rows, cols)]
    img = np.zeros((*a.shape, 3), np.uint8); img[a > 0] = (255, 150, 40)
    im = Image.fromarray(img).resize((280, 280), 0); ImageDraw.Draw(im).text((4, 4), f"tick {t}", fill="white"); tiles.append(im)
n = 6; out = Image.new("RGB", (n * 284, -(-len(tiles) // n) * 284), "gray")
for i, im in enumerate(tiles): out.paste(im, (i % n * 284, i // n * 284))
out.save(sys.argv[1])
