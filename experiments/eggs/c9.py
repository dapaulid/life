"""C9: egg against inv bang, trails of 12 ticks at size 256."""
import gentle  # noqa: F401
import sys
import numpy as np
from PIL import Image, ImageDraw
from bigbang.rule import Rule
from bigbang.world import Start, World
C9 = "020l221g20ew84txpQd86OKL.Ax-zZAxj92CFIcAN20BNq89xEB0KD1gtilVkOmif90wBw0UJ1wJCnLioBat72"
def egg_world(rule, egg, size):
    w = World(rule, size); w.cells = np.zeros((size, size), np.uint8); c = size // 2
    for i in range(9):
        if egg >> i & 1: w.cells[c + i // 3, c + i % 3] = 1
    return w
def trail(w, n=12):
    img = np.zeros((w.size, w.size, 3), np.uint8)
    for i in range(n):
        f = i / (n - 1); img[w.cells > 0] = (int(40 + 215 * f), int(110 - 20 * f), int(255 * (1 - f))); w.advance()
    return Image.fromarray(img[::-1]).resize((512, 512), 0)
r = Rule.decode(C9); print("entry 0", r.entries[0], "entry 511", r.entries[511])
ws = [("egg 236", egg_world(r, 236, 256)), ("inv bang", World(r, 256, Start.INV_BANG))]
out = Image.new("RGB", (5 * 516, 2 * 516), "gray")
for y, (n, w) in enumerate(ws):
    for x, t in enumerate((150, 500, 1500, 3000, 6000)):
        w.advance(t - w.tick); im = trail(w); ImageDraw.Draw(im).text((5, 5), f"C9 {n} tick {t} alive {w.alive_count}", fill="white"); out.paste(im, (x * 516, y * 516))
out.save(sys.argv[1])
