"""Trails of the best at tick 5000: sheet.py TOP.json FROM COUNT OUT"""
import gentle  # noqa: F401
import json, sys
import numpy as np
from multiprocessing import Pool
from PIL import Image, ImageDraw
from bigbang.rule import Rule
from bigbang.world import Start, World
def pic(r):
    w = World(Rule.decode(r["rule"]), 256, Start.INV_BANG); w.advance(5000)
    img = np.zeros((256, 256, 3), np.uint8)
    for i in range(12):
        f = i / 11; img[w.cells > 0] = (int(40 + 215 * f), int(110 - 20 * f), int(255 * (1 - f))); w.advance()
    im = Image.fromarray(img[::-1]).resize((512, 512), 0); ImageDraw.Draw(im).text((5, 5), f"{r['name']} {r['fresh']}", fill="white"); return im
if __name__ == "__main__":
    R = json.load(open(sys.argv[1]))[int(sys.argv[2]):][:int(sys.argv[3])]
    with Pool(gentle.PROCESSES) as p: P = p.map(pic, R)
    out = Image.new("RGB", (4 * 516, -(-len(P) // 4) * 516), "gray")
    for i, im in enumerate(P): out.paste(im, (i % 4 * 516, i // 4 * 516))
    out.save(sys.argv[4])
