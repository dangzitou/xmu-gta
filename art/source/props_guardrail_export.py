"""Export the runtime guardrail with a matching low-detail LOD.

Command:
  python3 tools/slot blender -b --factory-startup -t 3 --disable-autoexec \
    --python-exit-code 1 -P art/source/props_guardrail_export.py

The approved Blender master keeps the 2 mm presentation bevel and the pressed
collars; the runtime near level drops the bevel only, the far level keeps the
silhouette (post, ball finial, both rails, eight flat bars) at a fraction of
the triangles.
"""

from pathlib import Path
import sys
import bpy as B

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fabricate import ROOT, Batch, export
from props_guardrail import NAME, HALF, RAIL_TOP, RAIL_LOW

B.ops.wm.open_mainfile(filepath=str(ROOT / 'art' / (NAME + '.blend')),
                       load_ui=False, use_scripts=False)
near = B.data.objects[NAME]
# The presentation bevel does not change the footprint or the silhouette.
near.modifiers.clear()

far = Batch()
far.box('Base', 0, 0, .06, .22, .22, .12)
far.tube('Post', (0, 0, .12), (0, 0, 1.00), .042, n=8)
far.sphere('Cap', 0, 0, 1.003, .042, .042, .042, 8, 4)
for lo, hi in [(-HALF, -.05), (.05, HALF)]:
    cx = (lo + hi) / 2
    w = hi - lo
    far.box('Rail', cx, 0, RAIL_TOP, w, .050, .066)
    far.box('Rail', cx, 0, RAIL_LOW, w, .050, .058)
for x in [-1.35, -1.05, -.75, -.45, .45, .75, 1.05, 1.35]:
    far.box('Bar', x, 0, (RAIL_TOP + RAIL_LOW) / 2, .022, .022, RAIL_TOP - RAIL_LOW)
far.finish('GuardrailFar', 'Runtime')
(ROOT / 'art/exports').mkdir(exist_ok=True)
export(NAME)