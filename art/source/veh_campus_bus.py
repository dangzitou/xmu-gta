"""Refined 8.545 m Xiamen King Long M8 pure-electric city bus (XMQ6850DGBEVL02)
wearing Xiamen Bus Group's '蓝天白云' (sky-blue & white clouds) campus transit livery.

Official M8 reference dimensions (m):
  Length: 8.545 (X in [-4.27, +4.27])
  Width:  2.52  (beltline +/-1.26, subtle tumblehome to +/-1.21 at roof cant rail)
  Height: 3.24  (roof crown 2.98, stepped rear battery pod 3.24)
  Wheelbase: 5.60 (front axle +2.28, rear axle -3.32 -> 1.99 front / 0.95 rear overhang)
  Tires: 265/70R19.5 (R = 0.45, single front, twin dual rear)

Blender -> glTF maps (X, Y, Z) -> (X, Z, -Y):
  - Nose points +X in both Blender and glTF.
  - Doors sit on Blender -Y = glTF +Z (right-hand curb):
      Front boarding door: X in [2.98, 3.88] (center 3.43)
      Mid alighting door:  X in [-1.18, -0.02] (center -0.60)
  - Wheels spin about Blender Y (= glTF -Z), steer about Blender Z (= glTF +Y).
  - Door hinges rotate about Blender Z (= glTF +Y).
"""
from __future__ import annotations

from math import cos, sin, pi, sqrt
from pathlib import Path
import subprocess
import sys

import bpy
import bmesh
from mathutils import Vector, Matrix

ART = Path(__file__).resolve().parents[1]
ROOT = ART.parent
TEX_DIR = ROOT / '.work' / 'kinglong_tex'

# Ensure procedural original livery textures exist in gitignored .work cache.
tex_script = ART / 'source' / 'kinglong_m8_textures.py'
if not (TEX_DIR / 'm8_side_left.png').exists():
    subprocess.run([sys.executable, str(tex_script)], check=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.render.filepath = '//'
scene.render.use_stamp_filename = scene.render.use_stamp_date = False
bpy.context.preferences.filepaths.save_version = 0


def srgb_lin(hex_color: str):
    return tuple((int(hex_color[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4))


def finish(name, hex_color, rough=.36, metal=0., light=0., opacity=1., coat=0., img_path: Path | None = None):
    m = bpy.data.materials.new('CampusBus_' + name)
    rgb = srgb_lin(hex_color)
    m.diffuse_color = (*rgb, opacity)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    inp = bsdf.inputs
    inp['Base Color'].default_value = (*rgb, opacity)
    inp['Metallic'].default_value = metal
    inp['Roughness'].default_value = rough
    if coat > 0 and 'Coat Weight' in inp:
        inp['Coat Weight'].default_value = coat
        inp['Coat Roughness'].default_value = 0.08
    if img_path is not None and img_path.exists():
        img = bpy.data.images.load(str(img_path), check_existing=True)
        img.pack()
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = img
        tex.extension = 'EXTEND'
        nt.links.new(tex.outputs['Color'], inp['Base Color'])
    if opacity < 1:
        inp['Alpha'].default_value = opacity
        m.surface_render_method = 'BLENDED'
    if light:
        inp['Emission Color'].default_value = (*rgb, 1.)
        inp['Emission Strength'].default_value = light
    return m


# Near high-detail PBR materials
paint_sky = finish('Sky', '1799df', .20, .18, coat=0.82)
paint_sky_deep = finish('SkyDeep', '0e7bc0', .24, .18, coat=0.72)
paint_side_l = finish('SideL', '1799df', .22, .16, coat=0.80, img_path=TEX_DIR / 'm8_side_left.png')
paint_side_r = finish('SideR', '1799df', .22, .16, coat=0.80, img_path=TEX_DIR / 'm8_side_right.png')
front_mask_mat = finish('FrontMask', '0d1116', .14, .22, coat=0.85, img_path=TEX_DIR / 'm8_front_mask.png')
rear_panel_mat = finish('RearPanel', '1799df', .22, .16, coat=0.80, img_path=TEX_DIR / 'm8_rear_panel.png')
rear_glass_mat = finish('RearGlass', '141c24', .10, .28, coat=0.90, img_path=TEX_DIR / 'm8_rear_glass.png')
paint_cloud = finish('Cloud', 'eef6fb', .28, .06, coat=0.45)
piano_black = finish('PianoBlack', '0c1116', .11, .20, coat=0.88)
trim_dark = finish('Trim', '192128', .46, .14)
rubber = finish('Rubber', '181b1f', .82, 0.)
alloy = finish('Alloy', 'd2dae0', .22, .88)
chrome = finish('Chrome', 'e6edf2', .12, .96)
steel = finish('Pole', 'd5dbe0', .24, .82)
rail_yellow = finish('Rail', 'f2b824', .34, .10)
floor_mat = finish('Floor', '2f363c', .76, 0.)
seat_cyan = finish('SeatCyan', '0fa0ba', .52, 0.)
seat_orange = finish('SeatOrange', 'db6c44', .52, 0.)
seat_shell = finish('SeatBack', 'dbe3e7', .46, 0.)
ev_plate = finish('Plate', '64d185', .30, .04)
glass = finish('Glass', '3c6678', .06, .16, opacity=.33)
glass_far = finish('GlassFar', '14242f', .12, .26)
led_board = finish('LED', '0c1218', .26, .12)

# Dedicated non-clearcoat materials for CampusBus_Far so Three.js loads plain MeshStandardMaterial and batchBusParts merges them to 1 draw call.
far_sky = finish('FarSky', '1799df', .26, .16)
far_sky_deep = finish('FarSkyDeep', '0e7bc0', .28, .16)
far_black = finish('FarBlack', '0c1116', .18, .20)
far_cloud = finish('FarCloud', 'eef6fb', .34, .05)

# Exact 4 emissive lamp materials required by tests/campusBus.test.mjs & campusBus.ts
head_lamp = finish('Head', 'fff8e4', .10, .04, .28)
drl_white = finish('DRL', 'f2fbff', .10, .04, .46)
tail_lamp = finish('Tail', 'ee241c', .16, .06, .28)
marker_amber = finish('Amber', 'ff9e1c', .22, .04, .40)

# Constants (official King Long M8 XMQ6850DGBEVL02 geometry)
L = 8.54
HX = L * 0.5          # 4.27
HY_BELT = 1.26        # W = 2.52 at beltline
HY_ROOF = 1.21        # subtle tumblehome inward at cant rail
XF = 2.28             # Front axle (overhang 1.99 m)
XR = -3.32            # Rear axle  (overhang 0.95 m, wheelbase 5.60 m!)
WHEEL_R = 0.45
ARCH_R = 0.535
ARCH_ZC = 0.46
Z_BOT = 0.25
Z_WIN_BOT = 1.00
Z_WIN_TOP = 2.44
Z_ROOF = 2.94
CORNER_R = 0.21
DOOR_F0, DOOR_F1 = 2.98, 3.88   # Front boarding door (center 3.43)
DOOR_M0, DOOR_M1 = -1.18, -0.02 # Mid alighting door (center -0.60)


def side_y(z: float) -> float:
    """Gentle automotive tumblehome cross-section along height Z."""
    if z < 0.72:
        t = max(0.0, (0.72 - z) / 0.47)
        return HY_BELT - 0.042 * (t * t)
    t = max(0.0, min(1.0, (z - 0.72) / (Z_ROOF - 0.72)))
    return HY_BELT - (HY_BELT - HY_ROOF) * (t ** 1.35)


def nose_x(y: float, z: float) -> float:
    """Crowned curved front fascia X(y, z) with gentle upper rake."""
    yn = max(-1.0, min(1.0, y / HY_BELT))
    bow = 0.145 * (yn * yn)
    rake = 0.095 * max(0.0, (z - 1.02) / 1.92)
    return HX - bow - rake


def rear_x(y: float, z: float) -> float:
    """Gently crowned rear fascia X(y, z)."""
    yn = max(-1.0, min(1.0, y / HY_BELT))
    bow = 0.08 * (yn * yn)
    rake = 0.03 * max(0.0, (z - 1.20) / 1.74)
    return -HX + bow + rake


def roof_z_at(y: float, base_z: float = Z_ROOF) -> float:
    yn = max(-1.0, min(1.0, y / HY_ROOF))
    return base_z + 0.055 * (1.0 - yn * yn)


def link(name, data, parent, at=(0, 0, 0)):
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    if data is None:
        obj.empty_display_size = .12
    obj.parent = parent
    obj.location = at
    return obj


class Part:
    """Smooth manifold mesh builder with explicit UV coordinates."""
    def __init__(self, low_detail=False):
        self.verts = []
        self.faces = []
        self.uvs = []
        self.slots = []
        self.indices = []
        self.low_detail = low_detail

    def add_mat(self, mat):
        if mat not in self.slots:
            self.slots.append(mat)
        return self.slots.index(mat)

    def _add_face(self, idxs, mi, uv_list=None):
        self.faces.append(idxs)
        self.indices.append(mi)
        if uv_list is not None:
            self.uvs.append(uv_list)
        else:
            self.uvs.append([(0.5, 0.5)] * len(idxs))

    def box(self, mat, center, size, bevel=0.):
        mi = self.add_mat(mat)
        hx, hy, hz = size[0] * .5, size[1] * .5, size[2] * .5
        cx, cy, cz = center
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((hx * 2, hy * 2, hz * 2, 1.0)))
        if bevel > 1e-4 and not self.low_detail:
            b = min(bevel, hx * .46, hy * .46, hz * .46)
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=b, segments=3, affect='EDGES', clamp_overlap=True)
        bmesh.ops.translate(bm, vec=(cx, cy, cz), verts=list(bm.verts))
        self._append_bm(bm, mi)
        bm.free()

    def cyl(self, mat, center, radius, length, axis='Y', segs=28, r2=None):
        mi = self.add_mat(mat)
        bm = bmesh.new()
        bmesh.ops.create_cone(
            bm, cap_ends=True, cap_tris=False,
            segments=max(8, segs // 2 if self.low_detail else segs),
            radius1=radius, radius2=radius if r2 is None else r2, depth=length,
        )
        if axis == 'Y':
            bmesh.ops.rotate(bm, matrix=Matrix.Rotation(pi * .5, 3, 'X'), verts=list(bm.verts))
        elif axis == 'X':
            bmesh.ops.rotate(bm, matrix=Matrix.Rotation(pi * .5, 3, 'Y'), verts=list(bm.verts))
        bmesh.ops.translate(bm, vec=center, verts=list(bm.verts))
        self._append_bm(bm, mi)
        bm.free()

    def lathe_y(self, mat, center, profile_ry, segs=32):
        """Revolve a closed/open (radius, y_offset) profile about the Y axis at center."""
        mi = self.add_mat(mat)
        s = max(12, segs // 2 if self.low_detail else segs)
        cx, cy, cz = center
        rings = []
        for r, yo in profile_ry:
            rings.append([
                self._push_vert((cx + r * cos(2 * pi * k / s), cy + yo, cz + r * sin(2 * pi * k / s)))
                for k in range(s)
            ])
        for r0, r1 in zip(rings, rings[1:]):
            for k in range(s):
                k2 = (k + 1) % s
                self._add_face((r0[k], r0[k2], r1[k2], r1[k]), mi)

    def _push_vert(self, p):
        idx = len(self.verts)
        self.verts.append(Vector(p))
        return idx

    def grid_shell(self, mat, grid, uv_grid=None, flip=False, thicken=0.0, back_mat=None):
        """Emit a smooth curved quad patch from rows x cols grid of 3D points."""
        mi = self.add_mat(mat)
        rows = len(grid)
        cols = len(grid[0])
        ids = [[self._push_vert(p) for p in row] for row in grid]
        for i in range(rows - 1):
            for j in range(cols - 1):
                a, b, c, d = ids[i][j], ids[i][j + 1], ids[i + 1][j + 1], ids[i + 1][j]
                uva = uv_grid[i][j] if uv_grid else (j / (cols - 1), i / (rows - 1))
                uvb = uv_grid[i][j + 1] if uv_grid else ((j + 1) / (cols - 1), i / (rows - 1))
                uvc = uv_grid[i + 1][j + 1] if uv_grid else ((j + 1) / (cols - 1), (i + 1) / (rows - 1))
                uvd = uv_grid[i + 1][j] if uv_grid else (j / (cols - 1), (i + 1) / (rows - 1))
                if not flip:
                    self._add_face((a, b, c, d), mi, [uva, uvb, uvc, uvd])
                else:
                    self._add_face((d, c, b, a), mi, [uvd, uvc, uvb, uva])
        if abs(thicken) > 1e-4:
            bmi = self.add_mat(back_mat or mat)
            # Compute simple inward offset along vertex normals
            bids = []
            for i in range(rows):
                brow = []
                for j in range(cols):
                    p = Vector(grid[i][j])
                    dx = Vector(grid[i][min(cols - 1, j + 1)]) - Vector(grid[i][max(0, j - 1)])
                    dz = Vector(grid[min(rows - 1, i + 1)][j]) - Vector(grid[max(0, i - 1)][j])
                    n = dx.cross(dz)
                    if n.length > 1e-6:
                        n.normalize()
                    else:
                        n = Vector((0, 1, 0))
                    if flip:
                        n = -n
                    brow.append(self._push_vert(p - n * thicken))
                bids.append(brow)
            for i in range(rows - 1):
                for j in range(cols - 1):
                    a, b, c, d = bids[i][j], bids[i][j + 1], bids[i + 1][j + 1], bids[i + 1][j]
                    if not flip:
                        self._add_face((d, c, b, a), bmi)
                    else:
                        self._add_face((a, b, c, d), bmi)
            # Stitch perimeter rim cleanly
            for j in range(cols - 1):
                self._add_face((ids[0][j + 1], ids[0][j], bids[0][j], bids[0][j + 1]), bmi)
                self._add_face((ids[-1][j], ids[-1][j + 1], bids[-1][j + 1], bids[-1][j]), bmi)
            for i in range(rows - 1):
                self._add_face((ids[i][0], ids[i + 1][0], bids[i + 1][0], bids[i][0]), bmi)
                self._add_face((ids[i + 1][-1], ids[i][-1], bids[i][-1], bids[i + 1][-1]), bmi)

    def side_panel_strip(self, mat, x0: float, x1: float, z0: float, z1: float, side: int,
                         nx: int = 8, nz: int = 6, textured: bool = True, inset: float = 0.0,
                         cut_arch: float | None = None, wall_thick: float = 0.045):
        """Curved side panel with tumblehome and optional true circular wheel-arch bottom edge."""
        cols = max(2, nx // 2 if self.low_detail else nx)
        rows = max(2, nz // 2 if self.low_detail else nz)
        grid = []
        uvs = []
        for i in range(rows + 1):
            tz = i / rows
            grow = []
            urow = []
            for j in range(cols + 1):
                tx = j / cols
                x = x0 + (x1 - x0) * tx
                zb = z0
                if cut_arch is not None:
                    dx = x - cut_arch
                    if abs(dx) < ARCH_R:
                        zb = max(z0, ARCH_ZC + sqrt(max(0.0, ARCH_R * ARCH_R - dx * dx)))
                z = zb + (z1 - zb) * tz
                y = side * (side_y(z) - inset)
                grow.append((x, y, z))
                if textured:
                    # Outward facing left-to-right reading order:
                    #   +Y (driver side, viewed from +Y looking -Y): +X is LEFT (u=0), -X is RIGHT (u=1)
                    #   -Y (door side, viewed from -Y looking +Y):   -X is LEFT (u=0), +X is RIGHT (u=1)
                    u = (HX - x) / L if side > 0 else (x + HX) / L
                    v = (z - 0.22) / (3.00 - 0.22)
                    urow.append((max(0.0, min(1.0, u)), max(0.0, min(1.0, v))))
                else:
                    urow.append((tx, tz))
            grid.append(grow)
            uvs.append(urow)
        # Note: side>0 (+Y left) wants outward normal +Y -> flip=True; side<0 (-Y right) -> flip=False
        self.grid_shell(mat, grid, uvs, flip=(side > 0), thicken=wall_thick if not self.low_detail else 0.0, back_mat=trim_dark)

    def tube(self, mat, pts, r, segs=10):
        mi = self.add_mat(mat)
        s = max(6, segs // 2 if self.low_detail else segs)
        rings = []
        pts = [Vector(p) for p in pts]
        for i, p in enumerate(pts):
            if i == 0:
                t = (pts[1] - p).normalized()
            elif i == len(pts) - 1:
                t = (p - pts[i - 1]).normalized()
            else:
                t = (pts[i + 1] - pts[i - 1]).normalized()
            ref = Vector((0, 0, 1)) if abs(t.z) < .85 else Vector((1, 0, 0))
            u = t.cross(ref).normalized()
            v = t.cross(u).normalized()
            rings.append([self._push_vert(p + (u * cos(2 * pi * k / s) + v * sin(2 * pi * k / s)) * r) for k in range(s)])
        self._add_face(list(reversed(rings[0])), mi)
        self._add_face(rings[-1], mi)
        for r0, r1 in zip(rings, rings[1:]):
            for a in range(s):
                b = (a + 1) % s
                self._add_face((r0[a], r0[b], r1[b], r1[a]), mi)

    def quad_box(self, mat, p0, p1, p2, p3, thick_vec):
        mi = self.add_mat(mat)
        t = Vector(thick_vec)
        pts = [Vector(p0), Vector(p1), Vector(p2), Vector(p3)]
        b = [self._push_vert(p) for p in pts] + [self._push_vert(p + t) for p in pts]
        for q in [
            (b[0], b[1], b[2], b[3]),
            (b[7], b[6], b[5], b[4]),
            (b[0], b[4], b[5], b[1]),
            (b[1], b[5], b[6], b[2]),
            (b[2], b[6], b[7], b[3]),
            (b[3], b[7], b[4], b[0]),
        ]:
            self._add_face(q, mi)

    def _append_bm(self, bm, mi):
        off = len(self.verts)
        self.verts.extend([v.co.copy() for v in bm.verts])
        bm.verts.index_update()
        for f in bm.faces:
            self._add_face([off + v.index for v in f.verts], mi)

    def build(self, name, parent, at=(0, 0, 0)):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.verts, [], self.faces)
        for m in self.slots:
            mesh.materials.append(m)
        mesh.polygons.foreach_set('material_index', self.indices)
        uv_layer = mesh.uv_layers.new(name='UVMap')
        for poly, poly_uvs in zip(mesh.polygons, self.uvs):
            for li, uv in zip(poly.loop_indices, poly_uvs):
                uv_layer.data[li].uv = uv
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        for f in bm.faces:
            f.smooth = True
        for e in bm.edges:
            e.smooth = len(e.link_faces) == 2 and e.calc_face_angle() < .78
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        return link(name, mesh, parent, at)


def build_wheel_tire_and_rim(p: Part, y_off: float, far=False, outer_sign=1):
    """Sculpted rounded-shoulder 265/70R19.5 tire + deep-dish 10-hole aluminum alloy wheel rim."""
    hw = 0.132  # 264 mm section width
    # Revolved tire cross-section with realistic chamfered shoulders & sidewalls
    tire_prof = [
        (0.255, y_off - hw + 0.015),
        (0.325, y_off - hw),
        (0.415, y_off - hw),
        (0.442, y_off - hw + 0.022),
        (0.450, y_off - hw + 0.052),
        (0.450, y_off + hw - 0.052),
        (0.442, y_off + hw - 0.022),
        (0.415, y_off + hw),
        (0.325, y_off + hw),
        (0.255, y_off + hw - 0.015),
    ]
    p.lathe_y(rubber, (0, 0, 0), tire_prof, segs=32 if not far else 14)

    if far:
        p.cyl(alloy, (0, y_off, 0), 0.255, 0.22, axis='Y', segs=12)
        return

    # Deep-dish alloy rim shell (outer face bows inward nicely for front/rear realistic stance!)
    s = outer_sign
    dish = [
        (0.258, y_off + s * 0.105),
        (0.242, y_off + s * 0.095),
        (0.205, y_off + s * 0.032),
        (0.115, y_off + s * 0.052),
        (0.095, y_off + s * 0.092),
        (0.002, y_off + s * 0.092),
    ]
    if s < 0:
        dish = list(reversed(dish))
    p.lathe_y(alloy, (0, 0, 0), dish, segs=28)
    # Dark inner brake drum backing
    p.cyl(trim_dark, (0, y_off - s * 0.02, 0), 0.23, 0.12, axis='Y', segs=20)
    # Center grease/hub cap + ring
    p.cyl(trim_dark, (0, y_off + s * 0.102, 0), 0.068, 0.042, axis='Y', segs=16)
    p.cyl(chrome, (0, y_off + s * 0.122, 0), 0.046, 0.016, axis='Y', segs=16)
    # 10 oval cooling vents (dark recessed discs) + 10 chrome lug nuts!
    for k in range(10):
        a = 2 * pi * k / 10
        p.cyl(trim_dark, (0.195 * cos(a), y_off + s * 0.052, 0.195 * sin(a)), 0.026, 0.028, axis='Y', segs=10)
        p.cyl(chrome, (0.132 * cos(a + pi / 10), y_off + s * 0.068, 0.132 * sin(a + pi / 10)), 0.012, 0.026, axis='Y', segs=8)


def build_wheel(parent, name, at, side: int, dual=False, far=False):
    p = Part(low_detail=far)
    if not dual:
        build_wheel_tire_and_rim(p, 0.0, far=far, outer_sign=side)
    else:
        # Twin rear tires mounted cleanly on shared axle hub
        build_wheel_tire_and_rim(p, side * 0.145, far=far, outer_sign=side)
        build_wheel_tire_and_rim(p, -side * 0.145, far=far, outer_sign=-side)
    return p.build(name, parent, at)


def build_door_leaf(parent, hinge_name, mesh_name, hinge_at, leaf_dx, far=False):
    hinge = link(hinge_name, None, parent, hinge_at)
    w = abs(leaf_dx)
    cx = leaf_dx * .5
    p = Part(low_detail=far)
    h = 2.08
    # Slim glossy black glazed M8-style door frames (matches m8_front_34.jpg!)
    p.box(piano_black, (cx, 0, h - 0.045), (w, 0.052, 0.09))
    p.box(piano_black, (cx, 0, 0.18), (w, 0.054, 0.36))
    p.box(piano_black, (cx, 0, 1.00), (w, 0.050, 0.06))
    p.box(piano_black, (0.036 * (1 if leaf_dx > 0 else -1), 0, h * .5), (0.072, 0.052, h))
    p.box(piano_black, (leaf_dx - 0.036 * (1 if leaf_dx > 0 else -1), 0, h * .5), (0.072, 0.052, h))
    gm = glass_far if far else glass
    p.box(gm, (cx, 0, 1.52), (w - 0.11, 0.018, 0.94))
    p.box(gm, (cx, 0, 0.67), (w - 0.11, 0.018, 0.56))
    if not far:
        hx = leaf_dx * .72
        p.tube(rail_yellow, [(hx, 0.072, 0.80), (hx, 0.072, 1.48)], 0.014, 8)
    p.build(mesh_name, hinge)
    return hinge


def build_seat(p: Part, x, y, floor_z, cushion_mat, facing_front=True):
    s = 1 if facing_front else -1
    p.box(trim_dark, (x - s * 0.06, y, floor_z + 0.19), (0.06, 0.08, 0.38))
    p.box(cushion_mat, (x + s * 0.03, y, floor_z + 0.43), (0.42, 0.41, 0.065), bevel=0.022)
    p.box(seat_shell, (x - s * 0.18, y, floor_z + 0.72), (0.048, 0.41, 0.56), bevel=0.022)
    p.box(cushion_mat, (x - s * 0.145, y, floor_z + 0.72), (0.032, 0.37, 0.48), bevel=0.016)
    p.box(steel, (x - s * 0.18, y, floor_z + 1.01), (0.034, 0.24, 0.028), bevel=0.008)


def add_wheel_arch_lip_and_tub(p: Part, ax: float, side: int, depth: float, far=False):
    """Curved molded rubber flare lip & dark closed wheel-well tub housing."""
    segs = 10 if far else 20
    # Arch flare lip curving cleanly around the semicircular cutout
    pts = []
    for k in range(segs + 1):
        a = pi * k / segs
        x = ax + (ARCH_R + 0.01) * cos(a)
        z = ARCH_ZC + (ARCH_R + 0.01) * sin(a)
        pts.append((x, side * (side_y(z) + 0.008), z))
    p.tube(trim_dark, pts, 0.028 if not far else 0.020, 8)
    if not far:
        # Dark curved inner wheel-well tub so camera never sees daylight through wheel gap
        grid = []
        y_out = side * (HY_BELT - 0.01)
        y_in = side * (HY_BELT - depth)
        for yv in (y_out, y_in):
            row = []
            for k in range(segs + 1):
                a = pi * k / segs
                row.append((ax + (ARCH_R + 0.02) * cos(a), yv, ARCH_ZC + (ARCH_R + 0.02) * sin(a)))
            grid.append(row)
        p.grid_shell(trim_dark, grid, flip=(side > 0))
        # Back vertical bulkhead wall closing the inner side of the wheel arch
        back_pts = [(ax + (ARCH_R + 0.02) * cos(pi * k / segs), y_in, ARCH_ZC + (ARCH_R + 0.02) * sin(pi * k / segs)) for k in range(segs + 1)]
        b_bot = [p._push_vert((pt[0], y_in, Z_BOT + 0.04)) for pt in back_pts]
        b_top = [p._push_vert(pt) for pt in back_pts]
        mi = p.add_mat(trim_dark)
        for k in range(segs):
            if side > 0:
                p._add_face((b_bot[k], b_bot[k + 1], b_top[k + 1], b_top[k]), mi)
            else:
                p._add_face((b_top[k], b_top[k + 1], b_bot[k + 1], b_bot[k]), mi)


def build_bus(far=False):
    root = link('CampusBus_Far' if far else 'CampusBus_Near', None, None)
    body = Part(low_detail=far)
    sky_m = far_sky if far else paint_sky
    sky_deep_m = far_sky_deep if far else paint_sky_deep
    blk_m = far_black if far else piano_black
    cld_m = far_cloud if far else paint_cloud
    side_m_l = far_sky if far else paint_side_l
    side_m_r = far_sky if far else paint_side_r
    gm = glass_far if far else glass

    # Chassis floor & low-floor interior deck (narrowed over wheel wells so floor never pokes across front tires!)
    body.box(floor_mat, (0.05, 0, 0.34), (L - 0.34, 1.56, 0.08))
    body.box(floor_mat, (-0.52, 0, 0.34), (4.42, 2.38, 0.08))
    body.box(floor_mat, (3.43, 0, 0.34), (1.16, 2.38, 0.08))
    body.box(floor_mat, (-3.32, 0, 0.56), (1.76, 1.48, 0.22))
    body.box(trim_dark, (0.0, 0, 0.22), (L - 0.45, 1.62, 0.12))
    # Yellow caution step edges at front & mid curb doors
    body.box(rail_yellow, ((DOOR_F0 + DOOR_F1) * 0.5, -HY_BELT + 0.13, 0.385), (DOOR_F1 - DOOR_F0 - 0.04, 0.12, 0.032))
    body.box(rail_yellow, ((DOOR_M0 + DOOR_M1) * 0.5, -HY_BELT + 0.13, 0.385), (DOOR_M1 - DOOR_M0 - 0.04, 0.12, 0.032))

    # --- 1. LEFT SIDE WALL (Driver side, +Y): true semicircular wheel-arch cutouts + tumblehome ---
    left_spans = [
        (-HX + CORNER_R, XR - ARCH_R, None),
        (XR - ARCH_R, XR + ARCH_R, XR),
        (XR + ARCH_R, XF - ARCH_R, None),
        (XF - ARCH_R, XF + ARCH_R, XF),
        (XF + ARCH_R, HX - CORNER_R, None),
    ]
    for x0, x1, arch in left_spans:
        if x1 - x0 < 0.02:
            continue
        body.side_panel_strip(side_m_l, x0, x1, Z_BOT, Z_WIN_BOT + 0.14, 1,
                              nx=16 if arch else 10, nz=6, textured=not far, cut_arch=arch)
    # Upper sky-blue roof cant frieze above panoramic glass
    body.side_panel_strip(sky_m, -HX + CORNER_R, HX - CORNER_R, Z_WIN_TOP, Z_ROOF, 1,
                          nx=16, nz=4, textured=False)

    # --- 2. RIGHT SIDE WALL (Curb / door side, -Y): arch cutouts + doorway cutouts ---
    right_spans = [
        (-HX + CORNER_R, XR - ARCH_R, None),
        (XR - ARCH_R, XR + ARCH_R, XR),
        (XR + ARCH_R, DOOR_M0, None),
        # [DOOR_M0, DOOR_M1] open for mid double door!
        (DOOR_M1, XF - ARCH_R, None),
        (XF - ARCH_R, XF + ARCH_R, XF),
        (XF + ARCH_R, DOOR_F0, None),
        # [DOOR_F0, DOOR_F1] open for front boarding door!
        (DOOR_F1, HX - CORNER_R, None),
    ]
    for x0, x1, arch in right_spans:
        if x1 - x0 < 0.02:
            continue
        body.side_panel_strip(side_m_r, x0, x1, Z_BOT, Z_WIN_BOT + 0.14, -1,
                              nx=16 if arch else 8, nz=6, textured=not far, cut_arch=arch)
    body.side_panel_strip(sky_m, -HX + CORNER_R, HX - CORNER_R, Z_WIN_TOP, Z_ROOF, -1,
                          nx=16, nz=4, textured=False)

    # Subtle far-LOD glossy black panoramic window belt stripe
    if far:
        body.box(blk_m, (0, HY_BELT - 0.03, 1.05), (L - 0.42, 0.06, 0.22))
        body.box(blk_m, (0, -HY_BELT + 0.03, 1.05), (L - 0.42, 0.06, 0.22))
        body.box(cld_m, (0, HY_BELT - 0.015, 0.42), (L - 1.2, 0.04, 0.16))
        body.box(cld_m, (0, -HY_BELT + 0.015, 0.42), (L - 1.2, 0.04, 0.16))

    # Molded wheel-arch lips & recessed dark wheel wells
    for side in (-1, 1):
        add_wheel_arch_lip_and_tub(body, XF, side, 0.44, far=far)
        add_wheel_arch_lip_and_tub(body, XR, side, 0.62, far=far)

    # Side panoramic glass band (stepped slightly inward with black window frame mullions!)
    # Driver side full strip
    body.side_panel_strip(gm, -HX + CORNER_R, HX - CORNER_R, Z_WIN_BOT + 0.12, Z_WIN_TOP + 0.02, 1,
                          nx=12, nz=2, textured=False, inset=0.028, wall_thick=0.0)
    # Right side around doors
    for x0, x1 in [(-HX + CORNER_R, DOOR_M0), (DOOR_M1, DOOR_F0)]:
        body.side_panel_strip(gm, x0, x1, Z_WIN_BOT + 0.12, Z_WIN_TOP + 0.02, -1,
                              nx=8, nz=2, textured=False, inset=0.028, wall_thick=0.0)

    # Black M8 flush mullions + horizontal sliding transom window bar (matching m8_side_left.jpg!)
    for side in (-1, 1):
        # Continuous top & bottom black glass bezel
        body.box(blk_m, (0, side * (HY_BELT - 0.022), Z_WIN_TOP + 0.01), (L - 2 * CORNER_R, 0.055, 0.10))
        if not far:
            # Horizontal sliding upper-window vent transom bar
            bar_x = [(-HX + CORNER_R, HX - CORNER_R)] if side > 0 else [(-HX + CORNER_R, DOOR_M0), (DOOR_M1, DOOR_F0)]
            for bx0, bx1 in bar_x:
                body.box(blk_m, ((bx0 + bx1) * 0.5, side * (HY_BELT - 0.036), 1.66), (bx1 - bx0, 0.042, 0.048))
        pillars = (-2.95, -1.60, -0.35, 0.85, 2.05, 3.05) if side > 0 else (-2.95, -1.95, -1.20, -0.00, 1.00, 2.02, 2.96)
        for px in pillars:
            body.box(blk_m, (px, side * (HY_BELT - 0.030), (Z_WIN_BOT + 0.12 + Z_WIN_TOP) * 0.5),
                     (0.095, 0.052, Z_WIN_TOP - Z_WIN_BOT - 0.10))
    # Side route LED sign recess above passenger bay between doors
    body.box(led_board, (1.42, -side_y(2.58) - 0.006, 2.58), (1.36, 0.030, 0.22))

    # --- 3. SMOOTH CURVED CORNER PILLARS (joining bowed nose/rear into tumblehome sides!) ---
    for is_front in (True, False):
        x_end_side = (HX - CORNER_R) if is_front else (-HX + CORNER_R)
        for side in (-1, 1):
            for z0, z1, mat in [
                (Z_BOT, 1.04, sky_m),
                (1.04, 2.52, blk_m),
                (2.52, Z_ROOF, sky_m),
            ]:
                grid = []
                n_arc = 4 if far else 8
                n_z = 2 if far else 4
                for iz in range(n_z + 1):
                    z = z0 + (z1 - z0) * (iz / n_z)
                    ys = side_y(z)
                    x_face_corner = nose_x(side * (ys - CORNER_R), z) if is_front else rear_x(side * (ys - CORNER_R), z)
                    row = []
                    for ia in range(n_arc + 1):
                        th = (pi * 0.5) * (ia / n_arc)
                        if is_front:
                            cx = x_end_side + (x_face_corner - x_end_side) * cos(th)
                            if abs(x_face_corner - x_end_side) < 0.01:
                                cx = x_end_side + CORNER_R * cos(th)
                        else:
                            cx = x_end_side - CORNER_R * cos(th)
                        cy = side * (ys - CORNER_R + CORNER_R * sin(th))
                        if is_front:
                            # Smoothly blend into curved nose_x at th=0
                            bx_f = nose_x(cy, z)
                            w_blend = (1.0 - sin(th)) ** 2
                            cx = cx * (1.0 - w_blend) + bx_f * w_blend
                        else:
                            bx_r = rear_x(cy, z)
                            w_blend = (1.0 - sin(th)) ** 2
                            cx = cx * (1.0 - w_blend) + bx_r * w_blend
                        row.append((cx, cy, z))
                    grid.append(row)
                flip_flag = (is_front and side < 0) or ((not is_front) and side > 0)
                body.grid_shell(mat, grid, flip=flip_flag, thicken=0.04 if not far else 0.0)

    # --- 4. BOWED CURVED FRONT FASCIA (King Long M8 Y-starburst mask + arrow triple-LED pods!) ---
    ny = 10 if far else 20
    # Lower sky-blue sculpted front bumper apron (Z: 0.25 -> 0.66)
    bumper_grid = []
    for iz, z in enumerate((0.27, 0.36, 0.50, 0.64)):
        row = []
        for iy in range(ny + 1):
            y = -(HY_BELT - CORNER_R) + 2 * (HY_BELT - CORNER_R) * (iy / ny)
            lip = 0.045 if z < 0.42 else 0.015
            row.append((nose_x(y, z) + lip, y, z))
        bumper_grid.append(row)
    body.grid_shell(sky_m, bumper_grid, flip=False, thicken=0.08 if not far else 0.0)
    # Recessed lower center tow/plate channel + subtle bumper seam
    body.box(blk_m, (nose_x(0, 0.34) + 0.055, 0, 0.34), (0.04, 0.56, 0.16), bevel=0.012)
    body.box(ev_plate, (nose_x(0, 0.34) + 0.072, 0, 0.34), (0.015, 0.46, 0.13))

    # Iconic King Long M8 curved piano-black Y-starburst front mask (Z: 0.62 -> 1.04)
    mask_grid = []
    mask_uvs = []
    for iz in range(5):
        tz = iz / 4
        z = 0.62 + 0.42 * tz
        row, urow = [], []
        for iy in range(ny + 1):
            ty = iy / ny
            y = -1.04 + 2.08 * ty
            row.append((nose_x(y, z) + 0.018, y, z))
            urow.append((1.0 - ty, tz))
        mask_grid.append(row)
        mask_uvs.append(urow)
    body.grid_shell(blk_m if far else front_mask_mat, mask_grid, mask_uvs, flip=False, thicken=0.04 if not far else 0.0)

    # Swept silver-chrome bottom lip bordering the curved Y-starburst mask (m8_front_ortho.jpg!)
    lip_pts = [(nose_x(y, 0.62) + 0.030, y, 0.62 + 0.08 * ((y / 1.05) ** 4)) for y in [(-1.04 + 2.08 * k / 18) for k in range(19)]]
    body.tube(chrome, lip_pts, 0.018, 8)

    # Iconic arrow-shaped silver chrome headlamp bezels + 3 circular LED projectors (m8_headlamp.jpg!)
    for side in (-1, 1):
        ya = side * 0.62
        yb = side * 1.04
        # Outer sculpted chrome chevron arrow trim
        ax = nose_x(ya, 0.46) + 0.046
        bx = nose_x(yb, 0.46) + 0.042
        if not far:
            body.tube(chrome, [(bx, yb, 0.56), (ax, ya, 0.46), (bx, yb, 0.36), (bx, yb, 0.56)], 0.018, 8)
            body.quad_box(
                piano_black,
                (bx - 0.015, yb, 0.36),
                (ax - 0.015, ya + side * 0.05, 0.46),
                (bx - 0.015, yb, 0.56),
                (bx - 0.015, yb, 0.56),
                (-0.04, 0, 0),
            )
            # Triple circular LED projector lenses inside black pod
            for dy_o, dz_o, rad in [(0.95, 0.505, 0.044), (0.95, 0.405, 0.044), (0.78, 0.46, 0.048)]:
                py = side * dy_o
                px = nose_x(py, dz_o) + 0.034
                body.cyl(chrome, (px - 0.008, py, dz_o), rad + 0.010, 0.025, axis='X', segs=16)
                body.cyl(head_lamp, (px + 0.003, py, dz_o), rad - 0.004, 0.018, axis='X', segs=16)
            # Subtle round ultrasonic parking radar sensor discs on bumper
            body.cyl(trim_dark, (nose_x(side * 0.38, 0.58) + 0.025, side * 0.38, 0.58), 0.016, 0.012, axis='X', segs=10)
        else:
            # Far-LOD merges into single Head & DRL meshes below!
            pass

    # Curved panoramic raked windshield (Z: 1.04 -> 2.50)
    ws_grid = []
    for iz in range(5):
        z = 1.04 + (2.50 - 1.04) * (iz / 4)
        row = []
        for iy in range(ny + 1):
            y = -1.08 + 2.16 * (iy / ny)
            row.append((nose_x(y, z) + 0.004, y, z))
        ws_grid.append(row)
    body.grid_shell(gm, ws_grid, flip=False)

    # Flush curved black upper destination header + sculpted sky-blue aero brow (Z: 2.48 -> 2.98)
    hdr_grid = []
    for iz, z in enumerate((2.48, 2.66, 2.82)):
        row = []
        for iy in range(ny + 1):
            y = -1.09 + 2.18 * (iy / ny)
            row.append((nose_x(y, z) + 0.008, y, z))
        hdr_grid.append(row)
    body.grid_shell(blk_m, hdr_grid, flip=False, thicken=0.05 if not far else 0.0)
    # Recessed LED marquee frame on black header
    body.box(led_board, (nose_x(0, 2.65) + 0.018, 0, 2.65), (0.028, 1.62, 0.24))

    brow_grid = []
    for iz, (z, dx) in enumerate([(2.80, 0.01), (2.92, -0.02), (3.00, -0.14), (3.04, -0.32)]):
        row = []
        for iy in range(ny + 1):
            y = -(HY_ROOF) + 2 * HY_ROOF * (iy / ny)
            row.append((nose_x(y, z) + dx, y, roof_z_at(y, z)))
        brow_grid.append(row)
    body.grid_shell(sky_m, brow_grid, flip=False, thicken=0.06 if not far else 0.0)

    if not far:
        # Realistic resting twin pantograph windshield wipers sweeping horizontally across lower glass!
        for wy0, wy1, wz0, wz1 in [(-0.88, -0.02, 1.07, 1.15), (0.86, 0.06, 1.07, 1.24)]:
            body.tube(trim_dark, [
                (nose_x(wy0, wz0) + 0.024, wy0, wz0),
                (nose_x((wy0 + wy1) * 0.5, wz0 + 0.05) + 0.032, (wy0 + wy1) * 0.5, wz0 + 0.05),
                (nose_x(wy1, wz1) + 0.030, wy1, wz1),
            ], 0.011, 6)
            # Horizontal resting wiper blade parallel to lower glass curve
            b_pts = [(nose_x(y, wz1) + 0.034, y, wz1 + 0.015) for y in (wy1 - 0.36 * (1 if wy0 < 0 else -1), wy1 + 0.36 * (1 if wy0 < 0 else -1))]
            body.tube(trim_dark, b_pts, 0.014, 6)
        # Asymmetric King Long M8 rabbit-ear mirrors tucked tight to the A-pillar corners!
        l_arm = [(HX - 0.12, HY_ROOF - 0.02, 2.66), (HX + 0.06, HY_BELT + 0.12, 2.69), (HX + 0.12, HY_BELT + 0.16, 2.46)]
        body.tube(piano_black, l_arm, 0.020, 8)
        body.tube(piano_black, [(HX - 0.08, HY_ROOF - 0.01, 2.42), (HX + 0.10, HY_BELT + 0.13, 2.42)], 0.014, 8)
        body.box(piano_black, (HX + 0.13, HY_BELT + 0.16, 2.24), (0.10, 0.15, 0.40), bevel=0.03)
        body.box(chrome, (HX + 0.075, HY_BELT + 0.16, 2.24), (0.012, 0.12, 0.34))
        # Right (door side): wraps slightly forward with kerb blind-spot round disc
        r_arm1 = [(HX - 0.10, -HY_ROOF + 0.02, 2.68), (HX + 0.22, -HY_BELT - 0.05, 2.72), (HX + 0.26, -HY_BELT - 0.09, 2.45)]
        r_arm2 = [(HX - 0.06, -HY_ROOF + 0.02, 2.44), (HX + 0.20, -HY_BELT - 0.04, 2.46)]
        body.tube(piano_black, r_arm1, 0.020, 8)
        body.tube(piano_black, r_arm2, 0.015, 8)
        body.box(piano_black, (HX + 0.27, -HY_BELT - 0.09, 2.24), (0.10, 0.15, 0.40), bevel=0.03)
        body.box(chrome, (HX + 0.215, -HY_BELT - 0.09, 2.24), (0.012, 0.12, 0.34))
        body.cyl(piano_black, (HX + 0.15, -HY_BELT + 0.02, 2.64), 0.082, 0.046, axis='X', segs=16)

    # --- 5. SIGNATURE CROWNED ROOF + M8 STEPPED AERODYNAMIC PODS ---
    # Main slightly crowned roof shell with curved side cant-rail bevel skirt (eliminates brick corner!)
    roof_grid = []
    for ix in range(9):
        x = (-HX + CORNER_R) + (L - 2 * CORNER_R) * (ix / 8)
        row = []
        for iy in range(11):
            t = iy / 10
            y = -HY_ROOF + 2 * HY_ROOF * t
            yn = abs(y) / HY_ROOF
            drop = 0.09 * max(0.0, (yn - 0.80) / 0.20) ** 1.6
            row.append((x, y, roof_z_at(y, Z_ROOF) - drop))
        roof_grid.append(row)
    body.grid_shell(sky_m, roof_grid, flip=False, thicken=0.08 if not far else 0.0)

    # Elevated front roof brow fairing sweeping smoothly down around X=1.2->0.2 (m8_side_left.jpg!)
    brow_fair = []
    for ix, (x, h_add, wy) in enumerate([
        (3.96, 0.03, 1.06), (3.62, 0.16, 1.12), (2.20, 0.19, 1.14),
        (1.05, 0.18, 1.13), (0.28, 0.05, 1.06),
    ]):
        row = []
        for iy in range(9):
            t = iy / 8
            y = -wy + 2 * wy * t
            yn = abs(y) / wy
            row.append((x, y, roof_z_at(y, Z_ROOF) + h_add - 0.05 * (yn ** 2)))
        brow_fair.append(row)
    body.grid_shell(sky_m, brow_fair, flip=False, thicken=0.06 if not far else 0.0)
    # Sleek mid AC pod (low profile)
    body.box(sky_deep_m if far else paint_sky, (-0.30, 0, Z_ROOF + 0.11), (2.15, 1.88, 0.18), bevel=0.08)
    # Tall sleek rounded rear battery pack fairing (m8_side_left.jpg!)
    body.box(sky_m, (-2.85, 0, Z_ROOF + 0.17), (2.42, 2.04, 0.28), bevel=0.125)
    if not far:
        for sy in (-1, 1):
            body.box(trim_dark, (-0.30, sy * 0.945, Z_ROOF + 0.12), (1.35, 0.022, 0.080))
            body.box(trim_dark, (-2.85, sy * 1.022, Z_ROOF + 0.15), (0.20, 0.024, 0.075))
            body.box(trim_dark, (-2.16, sy * 1.022, Z_ROOF + 0.15), (0.20, 0.024, 0.075))

    # --- 6. SCULPTED CROWNED REAR FASCIA (m8_rear_ortho.jpg!) ---
    # Rear sky-blue bumper & engine hatch panel (Z: 0.27 -> 1.72)
    r_bumper = []
    for iz, z in enumerate((0.27, 0.56, 0.62)):
        row = []
        for iy in range(ny + 1):
            y = -(HY_BELT - CORNER_R) + 2 * (HY_BELT - CORNER_R) * (iy / ny)
            row.append((rear_x(y, z) - 0.035, y, z))
        r_bumper.append(row)
    body.grid_shell(sky_m, r_bumper, flip=True, thicken=0.08 if not far else 0.0)
    # Rear license plate recess + reflectors
    body.box(blk_m, (rear_x(0, 0.42) - 0.040, 0, 0.42), (0.03, 0.54, 0.15), bevel=0.01)
    body.box(ev_plate, (rear_x(0, 0.42) - 0.056, 0, 0.42), (0.014, 0.45, 0.125))
    # Rear mudflaps behind twin rear tires
    for sy in (-1, 1):
        body.box(rubber, (-HX + 0.06, sy * 0.96, 0.22), (0.03, 0.46, 0.28))

    # Textured sky-blue rear service hatch panel (Z: 0.62 -> 1.80, left-to-right viewed from -X!)
    r_panel, r_uv = [], []
    for iz in range(5):
        tz = iz / 4
        z = 0.62 + 1.18 * tz
        row, urow = [], []
        for iy in range(ny + 1):
            ty = iy / ny
            y = -(HY_BELT - CORNER_R) + 2 * (HY_BELT - CORNER_R) * ty
            row.append((rear_x(y, z) - 0.012, y, z))
            urow.append((1.0 - ty, tz))
        r_panel.append(row)
        r_uv.append(urow)
    body.grid_shell(sky_m if far else rear_panel_mat, r_panel, r_uv, flip=True, thicken=0.05 if not far else 0.0)

    # Flush smoked rear glass / branding board (Z: 1.80 -> 2.74, left-to-right viewed from -X!)
    r_gl, r_gl_uv = [], []
    for iz in range(4):
        tz = iz / 3
        z = 1.80 + 0.94 * tz
        row, urow = [], []
        for iy in range(ny + 1):
            ty = iy / ny
            y = -0.96 + 1.92 * ty
            row.append((rear_x(y, z) - 0.015, y, z))
            urow.append((1.0 - ty, tz))
        r_gl.append(row)
        r_gl_uv.append(urow)
    body.grid_shell(blk_m if far else rear_glass_mat, r_gl, r_gl_uv, flip=True)
    # Upper rear sky-blue brow + hooded reverse camera pod!
    r_brow = []
    for iz, z in enumerate((2.72, 2.86, 2.96)):
        row = []
        for iy in range(ny + 1):
            y = -(HY_ROOF - 0.04) + 2 * (HY_ROOF - 0.04) * (iy / ny)
            row.append((rear_x(y, z) - 0.012, y, roof_z_at(y, z) if iz == 2 else z))
        r_brow.append(row)
    body.grid_shell(sky_m, r_brow, flip=True, thicken=0.06 if not far else 0.0)
    if not far:
        body.box(piano_black, (rear_x(0, 2.86) - 0.045, 0, 2.86), (0.09, 0.24, 0.095), bevel=0.02)

    # Tall vertical King Long M8 red LED taillight blades running cleanly up to the roof!
    if not far:
        for sy in (-1, 1):
            y_tl = sy * 1.04
            x_tl = rear_x(y_tl, 1.06) - 0.024
            body.box(piano_black, (x_tl + 0.008, y_tl, 1.06), (0.045, 0.16, 0.72), bevel=0.024)
            body.box(tail_lamp, (x_tl - 0.012, y_tl, 1.06), (0.022, 0.105, 0.60), bevel=0.012)
            # Razor-thin signature upward red light blade along outer pillar to roof!
            body.box(tail_lamp, (x_tl - 0.010, sy * 1.11, 2.12), (0.020, 0.032, 1.56), bevel=0.006)
            body.box(marker_amber, (x_tl - 0.015, y_tl, 0.88), (0.02, 0.075, 0.12))
            # Lower circular bumper reflector
            body.cyl(tail_lamp, (rear_x(sy * 0.98, 0.42) - 0.045, sy * 0.98, 0.42), 0.042, 0.022, axis='X', segs=14)
        # Front DRL eyebrows & roof clearance markers (Near only; Far batches exactly 4 lamp meshes!)
        for sy in (-1, 1):
            body.tube(drl_white, [
                (nose_x(sy * 0.62, 0.46) + 0.048, sy * 0.62, 0.46),
                (nose_x(sy * 1.04, 0.56) + 0.048, sy * 1.04, 0.56),
            ], 0.014, 6)
            body.box(marker_amber, (nose_x(sy * 0.96, 2.89) + 0.02, sy * 0.96, 2.89), (0.03, 0.09, 0.038))
            body.box(marker_amber, (nose_x(sy * 1.04, 0.69) + 0.032, sy * 1.04, 0.69), (0.025, 0.08, 0.05))
    else:
        # EXACT 4 single-material emissive lamp objects inside CampusBus_Far!
        p_head = Part(low_detail=True)
        for sy in (-1, 1):
            p_head.box(head_lamp, (nose_x(sy * 0.86, 0.46) + 0.038, sy * 0.86, 0.46), (0.04, 0.28, 0.14))
        p_head.build('Head_Far', root)

        p_drl = Part(low_detail=True)
        p_drl.box(drl_white, (nose_x(0, 0.62) + 0.042, 0, 0.62), (0.035, 1.56, 0.04))
        p_drl.build('DRL_Far', root)

        p_tail = Part(low_detail=True)
        for sy in (-1, 1):
            p_tail.box(tail_lamp, (rear_x(sy * 1.04, 1.06) - 0.030, sy * 1.04, 1.06), (0.04, 0.14, 0.68))
        p_tail.build('Tail_Far', root)

        p_amb = Part(low_detail=True)
        for sy in (-1, 1):
            p_amb.box(marker_amber, (nose_x(sy * 0.96, 2.89) + 0.025, sy * 0.96, 2.89), (0.035, 0.10, 0.04))
        p_amb.build('Amber_Far', root)

    # --- 7. AUTHENTIC M8 FULL-FLAT LOW-FLOOR INTERIOR (m8_interior.jpg!) ---
    if not far:
        # Driver dashboard & cockpit steering wheel
        body.box(trim_dark, (3.82, 0.56, 0.98), (0.62, 1.02, 0.36), bevel=0.05)
        body.tube(trim_dark, [(3.62, 0.56, 1.02), (3.40, 0.56, 1.18)], 0.028, 10)
        sw = [(3.38 - 0.08 * cos(2 * pi * k / 12), 0.56 + 0.20 * sin(2 * pi * k / 12), 1.19 + 0.16 * cos(2 * pi * k / 12)) for k in range(13)]
        body.tube(rubber, sw, 0.018, 8)
        build_seat(body, 2.98, 0.56, 0.38, seat_cyan, facing_front=True)
        # Glass driver safety partition + smart farebox
        body.box(trim_dark, (2.56, 0.64, 1.00), (0.05, 0.90, 1.24))
        body.box(glass, (2.56, 0.64, 1.88), (0.025, 0.80, 0.50))
        body.box(paint_sky_deep, (3.60, -0.34, 0.78), (0.28, 0.24, 0.82), bevel=0.02)
        body.box(rail_yellow, (3.54, -0.34, 1.20), (0.20, 0.20, 0.06))

        # 16 exact seat coordinates matched in campusBus.ts (orange on driver side, cyan on curb/rear!)
        for sx in (1.92, 1.14, 0.36, -0.42, -1.20):
            build_seat(body, sx, 0.76, 0.40, seat_orange, facing_front=True)
        for sx in (1.92, 1.14):
            build_seat(body, sx, -0.76, 0.40, seat_cyan, facing_front=True)
        for sx in (-2.42, -3.12):
            build_seat(body, sx, 0.76, 0.66, seat_cyan, facing_front=True)
            build_seat(body, sx, -0.76, 0.66, seat_cyan, facing_front=True)
        for sy in (-0.86, -0.43, 0.0, 0.43, 0.86):
            build_seat(body, -3.82, sy, 0.66, seat_cyan, facing_front=True)

        # Brushed silver stanchion poles + overhead rails + yellow grab straps (m8_interior.jpg!)
        for px, py in [
            (2.54, -0.36), (1.35, -0.36), (0.12, -0.36), (-1.28, -0.36), (-2.15, -0.36),
            (1.35, 0.36), (-0.15, 0.36), (-2.15, 0.36),
        ]:
            body.tube(steel, [(px, py, 0.38), (px, py, 2.40)], 0.018, 8)
        for py in (-0.36, 0.36):
            body.tube(steel, [(2.50, py, 2.30), (-3.10, py, 2.30)], 0.018, 8)
            for sx in (1.90, 1.05, 0.25, -0.60, -1.45):
                body.tube(trim_dark, [(sx, py, 2.30), (sx, py, 2.02)], 0.008, 6)
                body.box(rail_yellow, (sx, py, 1.98), (0.02, 0.08, 0.08), bevel=0.01)

    body.build('CampusBus_Body_Far' if far else 'CampusBus_Body_Near', root)

    # Articulated opening curb doors (right side = Blender -Y = glTF +Z)
    if not far:
        build_door_leaf(root, 'Hinge_1', 'Door_FL', (DOOR_F1, -HY_BELT + 0.03, 0.33), -(DOOR_F1 - DOOR_F0) * 0.5, far=False)
        build_door_leaf(root, 'Hinge_2', 'Door_FR', (DOOR_F0, -HY_BELT + 0.03, 0.33), (DOOR_F1 - DOOR_F0) * 0.5, far=False)
        build_door_leaf(root, 'Hinge_3', 'Door_RL', (DOOR_M1, -HY_BELT + 0.03, 0.33), -(DOOR_M1 - DOOR_M0) * 0.5, far=False)
        build_door_leaf(root, 'Hinge_4', 'Door_RR', (DOOR_M0, -HY_BELT + 0.03, 0.33), (DOOR_M1 - DOOR_M0) * 0.5, far=False)
    else:
        doors_far = Part(low_detail=True)
        fcx = (DOOR_F0 + DOOR_F1) * 0.5
        mcx = (DOOR_M0 + DOOR_M1) * 0.5
        doors_far.box(blk_m, (fcx, -HY_BELT + 0.03, 1.36), (DOOR_F1 - DOOR_F0, 0.06, 2.06))
        doors_far.box(glass_far, (fcx, -HY_BELT + 0.018, 1.62), (DOOR_F1 - DOOR_F0 - 0.14, 0.03, 1.32))
        doors_far.box(blk_m, (mcx, -HY_BELT + 0.03, 1.36), (DOOR_M1 - DOOR_M0, 0.06, 2.06))
        doors_far.box(glass_far, (mcx, -HY_BELT + 0.018, 1.62), (DOOR_M1 - DOOR_M0 - 0.16, 0.03, 1.32))
        doors_far.build('Doors_Far', root)

    # Wheels: single wide front steer tires at XF=+2.28, twin dual rear tires at XR=-3.32!
    fl_steer = link('Steer_FL', None, root, (XF, 1.05, WHEEL_R)) if not far else root
    fr_steer = link('Steer_FR', None, root, (XF, -1.05, WHEEL_R)) if not far else root
    build_wheel(fl_steer, 'Wheel_FL' + ('_Far' if far else ''), (0, 0, 0) if not far else (XF, 1.05, WHEEL_R), side=1, dual=False, far=far)
    build_wheel(fr_steer, 'Wheel_FR' + ('_Far' if far else ''), (0, 0, 0) if not far else (XF, -1.05, WHEEL_R), side=-1, dual=False, far=far)
    build_wheel(root, 'Wheel_RL' + ('_Far' if far else ''), (XR, 0.96, WHEEL_R), side=1, dual=True, far=far)
    build_wheel(root, 'Wheel_RR' + ('_Far' if far else ''), (XR, -0.96, WHEEL_R), side=-1, dual=True, far=far)

    return root


build_bus(far=False)
build_bus(far=True)

render_dir = None
if '--' in sys.argv:
    args = sys.argv[sys.argv.index('--') + 1:]
    if '--render-dir' in args:
        render_dir = Path(args[args.index('--render-dir') + 1])

blend_path = ART / 'Veh_CampusBus.blend'
bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))

glb_path = ROOT / 'public/veh/CampusBus.glb'
glb_path.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=str(glb_path),
    export_format='GLB',
    export_apply=False,
    export_yup=True,
    export_materials='EXPORT',
    export_image_format='AUTO',
    export_cameras=False,
    export_lights=False,
)
print(f'SAVED {blend_path} and {glb_path} ({glb_path.stat().st_size // 1024} KB)')

if render_dir is not None:
    render_dir.mkdir(parents=True, exist_ok=True)
    bpy.data.objects['CampusBus_Far'].hide_render = True
    for o in bpy.data.objects['CampusBus_Far'].children_recursive:
        o.hide_render = True
    bpy.ops.mesh.primitive_plane_add(size=44, location=(0, 0, 0))
    ground = bpy.context.active_object
    gm = bpy.data.materials.new('Ground')
    gm.use_nodes = True
    gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.68, .70, .74, 1.)
    gm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.86
    ground.data.materials.append(gm)

    world = bpy.data.worlds.new('World')
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (.82, .88, .96, 1.)
    bg.inputs['Strength'].default_value = 1.05

    sun = bpy.data.lights.new('Sun', type='SUN')
    sun.energy = 3.0
    sun_obj = bpy.data.objects.new('Sun', sun)
    scene.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = (0.72, 0.25, -0.88)

    cam_data = bpy.data.cameras.new('Cam')
    cam_data.lens = 42
    cam = bpy.data.objects.new('Cam', cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam

    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 3
    scene.cycles.samples = 16
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 960
    scene.render.resolution_y = 600
    scene.render.resolution_percentage = 100

    def aim(pos, target, name, open_doors=False):
        ang = 1.25 if open_doors else 0.0
        for hname, s in (('Hinge_1', 1), ('Hinge_2', -1), ('Hinge_3', 1), ('Hinge_4', -1)):
            bpy.data.objects[hname].rotation_euler = (0, 0, s * ang)
        cam.location = Vector(pos)
        direction = Vector(target) - cam.location
        cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = str(render_dir / name)
        bpy.ops.render.render(write_still=True)

    aim((10.8, -7.8, 2.35), (0.4, 0.0, 1.48), 'm8_front_right_34.png', open_doors=True)
    aim((0.0, 13.5, 1.75), (-0.2, 0.0, 1.52), 'm8_side_left.png', open_doors=False)
    aim((-10.4, 6.2, 2.40), (-0.6, 0.0, 1.48), 'm8_rear_left_34.png', open_doors=False)
    aim((10.6, 0.0, 1.75), (4.0, 0.0, 1.45), 'm8_front_ortho.png', open_doors=False)
