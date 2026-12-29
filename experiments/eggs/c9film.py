"""Film and sheet of C9 for Dani: c9film.py OUT FIRST TICKS"""
import gentle  # noqa: F401
import sys
from pathlib import Path
from bigbang.area import Area
from bigbang.labels import LabeledWorld
from bigbang.rule import Rule
from bigbang.views import film
from bigbang.world import Start
C9 = "020l221g20ew84txpQd86OKL.Ax-zZAxj92CFIcAN20BNq89xEB0KD1gtilVkOmif90wBw0UJ1wJCnLioBat72"
out, first, ticks = Path(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3])
w = LabeledWorld(Rule.decode(C9), 256, Start.INV_BANG); w.advance(first)
frames = w.labeled_frames(ticks)
film.save(frames, first, Area(0, 0, 128, 128), out.with_suffix(".gif"))
film.save_sheet(frames, first, Area(0, 0, 128, 128), out.with_suffix(".png"))
