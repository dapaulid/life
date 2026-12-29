"""The row 5485, 5708, 5735 inside the world: what stands where, with a crumb taken away.
Then the same for two other chains."""
import pickle
from family_tree import *  # noqa: F403
from bigbang.species import find_patterns
S = 256; m = 128
good = {(c[0], c[1]): c for c, _ in pickle.load(open("scratchpad/chains.pickle", "rb"))}
def cut(w, spots):
    k = w.cells.copy()
    for x, y in spots: k[(y + m) % S, (x + m) % S] = 0
    w.cells = k
def see(w, at, r=14):
    out = []
    for g in find_patterns(w.cells):
        x, y = min(g); dx, dy = (x - at[0] + m) % S - m, (y - at[1] + m) % S - m
        if abs(dx) <= r and abs(dy) <= r: out.append(f"{len(g)}@{dx:+d},{dy:+d}")
    return " ".join(out)
def story(title, cuts, looks):
    w = world("inv", S); todo = sorted([(t, 0, s) for t, s in cuts] + [(t, 1, at) for t, at in looks], key=lambda x: x[:2]); print(title)
    for t, what, x in todo:
        w.advance(t - w.tick)
        if what: print(f"   tick {t} near {x}: {see(w, x)}")
        else: cut(w, x)
c1, c2 = good[5485, 5708], good[5708, 5735]
A, B, C, D = c1[2], c1[3], c1[5], c2[5]
print("cells and ticks:", [(x[1], x[2]) for x in (A, B, c1[4], C, c2[4], D)])
looks = [(5480, B[2][0]), (5500, B[2][0]), (5704, C[2][0]), (5728, C[2][0]), (5732, D[2][0]), (5752, D[2][0]), (5800, (40, -124 + 65)), (5850, (40, -124 + 115)), (5900, (40, -124 + 165))]
story("as it is", [], looks); story("without the riser", [(A[1], A[2])], looks); story("without the first crumb", [(B[1], B[2])], looks)
story("without the second crumb", [(C[1], C[2])], looks); story("without the third crumb", [(D[1], D[2])], looks)
for key in ((3683, 3747), (4787, 4874), (5921, 5983)):
    c = good[key]; A, B, P, C = c[2:6]; at = P[2][0]; looks = [(A[1], A[2][0]), (P[1], at), (P[1] + 24, at), (P[1] + 48, at)]
    print("\n", key, "A", A[2], "B", B[2], "P", P[2], "C", C[2])
    for title, cuts in (("as it is", []), ("without A", [(A[1], A[2])]), ("without B", [(B[1], B[2])]), ("without P", [(P[1], P[2])])): story(title, cuts, looks)
