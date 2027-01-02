"""3 m municipal median separation fence, Front = -Y, units in metres.

Command:
  python3 tools/slot blender -b --factory-startup -t 3 --disable-autoexec \
    --python-exit-code 1 -P art/source/props_guardrail.py
Comment: append `-- render` to reopen the saved asset and shoot four Cycles views.

Layout: one bay carries a single post at its centre, so bays tile on a 3 m
pitch without coincident geometry. Rails cantilever 1.5 m to either side and
butt against the neighbouring bay, giving one post every 3 m as on site.
"""

from pathlib import Path
import sys
import bpy as B
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fabricate import Batch, clean, register, ROOT

NAME = 'PropsGuardrail'
BAY = 3.0
HALF = BAY / 2
POST_R = 0.038
RAIL_TOP = 0.92
RAIL_LOW = 0.30
BAR_PITCH = 0.15
TOTAL_H = 1.045


def model():
    clean()
    register(dict(Post=('e6eae7', .34, .55), Rail=('e0e5e2', .35, .52),
                  Bar=('d7dcd9', .38, .48), Cap=('eef1ee', .30, .40),
                  Base=('343b40', .58, .30), Bolt=('929a9e', .42, .72),
                  Reflector=('c0392f', .30, .10)))
    b = Batch()
    # Cast foot on a square flange keeps the post plumb and sits flat on Z=0.
    b.box('Base', 0, 0, .012, .24, .24, .024)
    b.lathe('Base', 0, 0, [(.024, .112), (.052, .112), (.070, .086), (.098, .062)], 20)
    b.lathe('Bolt', 0, 0, [(.098, .062), (.112, .058)], 20)
    # Post, ball finial and the collar welded under the top rail.
    b.tube('Post', (0, 0, .108), (0, 0, 1.000), POST_R, n=18)
    
    b.sphere('Cap', 0, 0, 1.003, .042, .042, .042, 16, 8)
    # Top and bottom rails, split around the post and capped at the bay joint.
    for lo, hi in [(-HALF + .006, -.054), (.054, HALF - .006)]:
        cx = (lo + hi) / 2
        w = hi - lo
        b.box('Rail', cx, 0, RAIL_TOP, w, .046, .062)
        b.box('Rail', cx, 0, RAIL_LOW, w, .046, .054)
    for side in (-1, 1):
        b.box('Rail', side * (HALF - .006), 0, RAIL_TOP, .012, .052, .068)
        b.box('Rail', side * (HALF - .006), 0, RAIL_LOW, .012, .052, .060)
    # Vertical bars between the two rails, each with a pressed centre collar.
    x = -HALF + BAR_PITCH
    while x <= HALF - BAR_PITCH + 1e-6:
        if abs(x) > .2:
            b.tube('Bar', (x, 0, RAIL_LOW), (x, 0, RAIL_TOP), .010, n=10)
            b.lathe('Bar', x, 0, [(.572, .0155), (.648, .0155)], 10)
            b.lathe('Rail', x, 0, [(.318, .014), (.332, .014)], 10)
        x = round(x + BAR_PITCH, 4)
    # Web plate tying the rails into the post, and paired face reflectors.
    for side in (-1, 1):
        b.box('Rail', side * .054, 0, (RAIL_TOP + RAIL_LOW) / 2, .013, .050,
              RAIL_TOP - RAIL_LOW)
    for side in (-1, 1):
        b.box('Reflector', 0, side * .0415, .742, .050, .007, .132)
        for dz in (-.078, .078):
            b.box('Bolt', 0, side * .0435, .742 + dz, .010, .004, .010)
    ob = b.finish(NAME, 'Street furniture', .002, 1)
    assert abs(min(v[2] for v in b.v)) < 1e-7
    assert abs(max(v[2] for v in b.v) - TOTAL_H) < 2e-3
    ob['license'] = 'Project-original'
    B.context.scene.render.filepath = '//../.work/'
    for screen in B.data.screens:
        for area in screen.areas:
            for space in area.spaces:
                if space.type == 'FILE_BROWSER' and space.params:
                    space.params.directory = b'//'
    target = ROOT / 'art' / f'{NAME}.blend'
    if target.exists():
        import shutil, time
        (ROOT / '.work').mkdir(exist_ok=True)
        shutil.copy2(target, ROOT / '.work' / f'{NAME}-{time.time_ns()}.blend')
    B.ops.wm.save_as_mainfile(filepath=str(target), compress=True)


def photos():
    B.ops.wm.open_mainfile(filepath=str(ROOT / 'art' / f'{NAME}.blend'),
                           load_ui=False, use_scripts=False)
    sc = B.context.scene
    ob = B.data.objects[NAME]
    ev = ob.evaluated_get(B.context.evaluated_depsgraph_get())
    mesh = ev.to_mesh()
    print('Triangles:', sum(len(p.vertices) - 2 for p in mesh.polygons))
    assert abs(min(v.co.z for v in mesh.vertices)) < 1e-6
    ev.to_mesh_clear()
    register(dict(Paving='bbb6ab', Joint='7e807e'))
    b = Batch()
    b.box('Joint', 0, 0, -.07, 60, 60, .11)
    for k in range(-14, 15):
        for j in range(-16, 17):
            b.box('Paving', (k + .5 * (j % 2)) * .75, j * .5, -.01, .746, .496, .02)
    b.finish('Studio', 'Review only')
    sc.world = B.data.worlds.new('Outdoor')
    sc.world.color = (.52, .61, .74)
    for pos, power, size, tint in [((-2, -3, 4), 420, 3, (1, .89, .74)),
                                   ((3, 1.5, 3), 320, 2, (.79, .91, 1))]:
        B.ops.object.light_add(type='AREA', location=pos)
        o = B.context.object
        o.rotation_euler = (Vector((0, 0, .45)) - o.location).to_track_quat('-Z', 'Y').to_euler()
        o.data.energy = power
        o.data.size = size
        o.data.color = tint
    B.ops.object.camera_add()
    cam = sc.camera = B.context.object
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 6
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 3
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = 960, 600, 100
    sc.render.use_stamp_filename = sc.render.use_stamp_date = False
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGB'
    out = ROOT / 'docs/previews/props-guardrail'
    out.mkdir(exist_ok=True, parents=True)
    for tag, loc, target, lens in [('front', (0, -5.2, 1.06), (0, 0, .58), 50),
                                   ('detail', (-.62, -1.16, .22), (-.02, -.03, .17), 55),
                                   ('oblique', (3.44, -3.44, 1.92), (0, 0, .55), 46),
                                   ('rear', (.5, 5.2, 1.14), (0, 0, .60), 50)]:
        if 'detail-only' in sys.argv and tag != 'detail':
            continue
        cam.location = loc
        cam.rotation_euler = (Vector(target) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        cam.data.lens = lens
        sc.render.filepath = str(out / f'blender-{tag}.png')
        B.ops.render.render(write_still=True)


if __name__ == '__main__':
    photos() if 'render' in sys.argv else model()