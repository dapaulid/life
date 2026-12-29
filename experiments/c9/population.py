"""Cells alive in C9 over a long time, mean per 1000 ticks, for several starts and sizes."""
import sys
from family_tree import world
import numpy as np
for start, size, until in (("inv", 256, 30000), ("egg", 256, 30000), ("inv", 512, 12000), ("egg", 512, 12000)):
    w = world(start, size); row = []
    for _ in range(until // 1000):
        c = []
        for _ in range(100):
            w.advance(10); c.append(w.alive_count)
        row.append(100 * np.mean(c) / size**2)
    print(start, size, "percent alive per 1000 ticks:", " ".join(f"{v:.2f}" for v in row), flush=True)
