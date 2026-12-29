"""Ten random finds with several velocities, for comparison: prints their names."""
from common import *
import random
fs=[f for f in finds() if f["initial"]=="invbang" and f["velocities"]>1 and f["species"]>1]
r=random.Random(77); w=[f for f in fs if "breed" not in f["search"]]; b=[f for f in fs if "breed" in f["search"]]
print(*[f["name"] for f in r.sample(w,5)+r.sample(b,5)])
