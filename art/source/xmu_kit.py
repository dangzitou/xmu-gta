"""XmuKit metres, each master is a separate collection at its own origin.

Build: python3 tools/slot blender -b -t 3 --disable-autoexec --python-exit-code 1
       -P art/source/xmu_kit.py
Preview the saved scene: append -- preview. Switch collections to isolate a master.
The engine binds the same external maps as the .blend, by material name.
"""
from math import sin, cos, tau, pi, sqrt
from pathlib import Path
from random import Random
import sys
import json
import os

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fabricate import Batch, ROOT, parent, clean, export, register, local

KIT = ROOT / 'art/XmuKit.blend'
LEAVES = ['kit-foliage-delonix', 'kit-delonix-bloom', 'kit-foliage-camphor',
          'kit-foliage-shrub', 'kit-palm-frond']
BARK, PALM = 'KitBark', 'KitPalm'
STEEL, BRASS, LIGHT = 'KitBronze', 'Brass', 'SpotGlass'
STONE, DARK = 'PearlGranite', 'SeaBasalt'
Z = Vector((0, 0, 1))


def unit(a):
    return Vector((cos(a), sin(a), 0))


def master(label):
    name = 'Kit_'+label
    return parent(name, name)


def finish(root, batch, label):
    return batch.finish(root.name+'_'+label, root.name, parent=root)


def spray(b, mat, start, axis, side, droop, tone):
    """Double-sided, gently folded cards; UV origin at lower left in Blender."""
    grid, uv, faces, coords = [], [], [], []
    for j in range(3):
        v = j*.5
        centre = start+axis*v-Z*(droop*v*v)
        for i in range(3):
            grid.append(centre+side*(i-1)-Z*(.16*side.length*abs(i-1)))
            uv.append((i*.5, v))
            if i and j:
                k = len(grid)-1
                f = (k-4, k-3, k, k-1)
                faces.append(f)
                coords.append([uv[h] for h in f])
    b.add(mat, grid, faces, color=tone, smooth=True, uv=coords)


def crown(camphor):
    root = master('Tree_Camphor' if camphor else 'Tree_Delonix')
    stem, canopy = Batch(), Batch()
    roll = Random(92 if camphor else 88).uniform
    stem.lathe(BARK, 0, 0, [(0, .29), (.31, .215), (1.7, .167), (2.45, .138)], 12)
    for i in range(6):
        # Root flares die into the soil without going through the grate.
        stem.tube(BARK, unit(i*1.047)*.30+Z*.035, Z*.69, .035, .112, n=6)
    for i in range(9):
        a = i*2.4
        t = i/8
        p = Z*(2.1+.22*t)
        q = unit(a)*roll(.47, .74)+Z*(2.9+t*.86)
        r = unit(a+.18)*(1.25-.43*t if camphor else 1.85-.93*t)
        r += Z*(3.37+t*(2.41 if camphor else 1.36))
        stem.tube(BARK, p, q, .117, .091, 8)
        stem.tube(BARK, q, r, .093, .058, 7)
        for k in [-1, 0, 1]:
            angle = a+.66*k+roll(-.17, .17)
            l = (.89 if camphor else 1.36)*(1-.66*t)
            end = r+unit(angle)*l+Z*roll(.29, .83)
            stem.tube(BARK, r, end, .049, .023, 6)
            for s in (-1, 1):
                ax = angle+s*.63
                tip = end+unit(ax)*.58+Z*roll(.13, .57)
                stem.tube(BARK, end, tip, .027, .009, 5)
                for j in range(4):
                    # A fan around each branch tip, with inner shoots turned back
                    # into the canopy so the crown also reads from underneath.
                    h = ax+j*1.57+roll(-.44, .44)
                    u = unit(h)*roll(.68, 1.42)+Z*roll(.43, 1.47)
                    side = unit(h-pi/2)*roll(.44, .82)+Z*roll(-.49, .49)
                    spray(canopy, LEAVES[2 if camphor else 0], tip, u, side,
                          roll(.15, .83), roll(.53, 1))
    wood = finish(root, stem, 'Wood')
    leaves = finish(root, canopy, 'Crown')
    if not camphor:
        # Keep branch and leaf geometry linked. Bloom changes only the atlas.
        flowering = master('Tree_Delonix_Bloom')
        for old in [wood, leaves]:
            ob = old.copy()
            ob.name = flowering.name+('_Wood' if old == wood else '_Crown')
            ob.parent = flowering
            bpy.data.collections[flowering.name].objects.link(ob)
            if old == leaves:
                ob.material_slots[0].link = 'OBJECT'
                ob.material_slots[0].material = bpy.data.materials[LEAVES[1]]


def palm():
    root = master('Tree_Palm')
    stem, foliage = Batch(), Batch()

    def centre(t):
        return Vector((.54*sin(pi*t*.89), -.18*t, 8.3*t))

    # Tapered ring scar profile perpendicular to Z, with a planar foot.
    profile = [(0, .26), (.04, .211)]
    for i in range(1, 26):
        t = i/27
        radius = .193-.073*t
        profile.extend([(t-.004, radius), (t, radius+.009), (t+.002, radius)])
    profile.append((1, .113))
    stem.lathe(PALM, 0, 0, [(t*8.3, r) for t, r in profile], 10)
    stem.v = [centre(v[2]/8.3)+Vector((v[0], v[1], 0)) for v in stem.v]
    roll = Random(761).uniform
    for i in range(20):
        a = i*2.4
        u, across = unit(a), unit(a-pi/2)
        start = centre(1)-Z*roll(0, .12)
        top = i/19
        length = roll(2.5, 3.34)*(1-.64*top**4)
        height = .76+top*2.14
        curve = 2.69-2.03*top
        nodes = []
        for j in range(9):
            t = j/8
            p = start+u*t*length+Z*(height*t-curve*t*t)
            nodes.append(p)
            if j == 0:
                continue
            section = [nodes[j-1], p]
            radii = [.075+.435*sin(pi*.86*x)**.8 for x in [(j-1)/8, t]]
            for sign in [-1, 1]:
                offset = across*sign-Z*(.62+top*.24)
                # Each leaflet fans out from the central rib; the UV shape
                # supplies the taper so the two ends are not cut to points.
                foliage.panel(LEAVES[4], [section[0], section[0]+offset*radii[0],
                              p+offset*radii[1], p],
                              uv=[(.5, t-.125), (.5+.5*sign, t-.125),
                                  (.5+.5*sign, t), (.5, t)], color=.67+.31*top)
        stem.sweep(PALM, nodes, [.048-.005*j for j in range(9)], n=5)
    finish(root, stem, 'Stem')
    finish(root, foliage, 'Fronds')


def shrub():
    root = master('Shrub')
    stems, leaves = Batch(), Batch()
    roll = Random(96).uniform
    for i in range(16):
        end = unit(i*2.4)*roll(.065, .28)+Z*roll(.26, .44)
        stems.tube(BARK, Z*.015, end, .015, .005, 5)
        for j in range(3):
            a = i*2.4+j*2
            spray(leaves, LEAVES[3], end, unit(a)*.22+Z*.44,
                  unit(a-pi/2)*.21, roll(.02, .24), roll(.5, .92))
    # Planting collar, including flat contact for the shrub.
    stems.lathe(BARK, 0, 0, [(0, .049), (.085, .036)], 8)
    finish(root, stems, 'Wood')
    finish(root, leaves, 'Crown')


def pit():
    root = master('TreePit')
    b, curb = Batch(), Batch()
    for j in range(4):
        b.tr = curb.tr = local(angle=j*pi/2)
        # Interlocking corner joints, 1.5 m outer, 1.24 m inner.
        curb.box(STONE, .065, .685, .063, 1.365, .13, .126)
        for x in (-.576, .576):
            b.box(STEEL, x, .479, .092, .024, .202, .018)
        b.box(STEEL, 0, .606, .094, 1.218, .025, .025)
        for i in range(-12, 13):
            x = i*.048
            start = max(.36, abs(x))+.009
            b.box(STEEL, x, (start+.60)/2, .106, .029, .60-start, .016)
        b.box(STEEL, 0, .361, .096, .719, .024, .023)
    # Chamfer the granite rim only. Beveling a hundred narrow grate bars
    # would add 4k triangles per pit without changing the cutout silhouette.
    b.box(DARK, 0, 0, .039, 1.24, 1.24, .078)
    finish(root, b, 'Grate')
    curb.finish(root.name+'_Rim', root.name, bevel=.004, parent=root)


def paving():
    root = master('RoadSlab')
    b = Batch()
    w, d = 4.94/6, 3.58/6
    # One staggered repeat: half stones join their neighbours at tile edges.
    for row in range(2):
        widths = [w, w] if not row else [w/2, w, w/2]
        x = -w
        for width in widths:
            b.box('KitPaving', x+width/2, (row-.5)*d, .032,
                  width-.005, d-.005, .064, color=.89+.08*row)
            x += width
    b.finish(root.name+'_Granite', root.name, bevel=.0035, parent=root)


def speed_bump():
    root = master('SpeedBump')
    b = Batch()
    spec = json.loads((ROOT / 'src/scene/bump.json').read_text())
    half, h = .5*spec['depth'], spec['height']
    edge = .5*spec['width']
    assert 0 < h < half and edge > .13
    radius = (half*half+h*h)/(2*h)

    def rise(y):
        return max(0, h-radius+sqrt(radius*radius-y*y))

    # Arched 1 m module. The circular running face matches surface_physics.
    # 10 mm longitudinal chord, maximum sagitta error < 0.04 mm.
    section = [(i*half/20, rise(i*half/20)) for i in range(-20, 21)]
    n = len(section)
    for a, c, mat in [(-edge, .017-edge, STEEL), (.017-edge, 0, 'KitRubber'),
                      (0, edge-.017, 'KitReflector'), (edge-.017, edge, STEEL)]:
        verts = [(x, y, z) for x in [a, c] for y, z in section]
        faces = [tuple(range(n)), tuple(reversed(range(n, 2*n)))]
        for i in range(n):
            j = (i+1) % n
            faces.append((i, n+i, n+j, j))
        b.add(mat, verts, faces)
    # Recessed anchor collars, heads exposed on the sloping face.
    for x in (.091-edge, -.09, .09, edge-.091):
        for y in (-.575*half, .575*half):
            normal = Vector((0, y/radius, sqrt(1-(y/radius)**2)))
            p = Vector((x, y, rise(y)))
            b.tube(STEEL, p-.006*normal, p+.0004*normal, .02, n=10)
            b.tube('KitRubber', p, p+.0006*normal, .013, n=8)
            b.tube(BRASS, p, p+.0008*normal, .009, n=6)
    finish(root, b, 'Arch')


def lamp(kind):
    root = master('Lamp_'+kind)
    b = Batch()
    if kind == 'Lawn':
        b.lathe(STEEL, 0, 0, [(0, .114), (.04, .114), (.052, .09), (.43, .073),
                              (.49, .108), (.504, .108)], 12)
        b.lathe(LIGHT, 0, 0, [(.504, .084), (.72, .084)], 12)
        for i in range(6):
            d = unit(i*pi/3)*.087
            b.tube(STEEL, d+Z*.504, d+Z*.72, .008, n=5)
        b.lathe(STEEL, 0, 0, [(.72, .131), (.75, .131), (.823, .033)], 12)
        b.lathe(BRASS, 0, 0, [(.823, .034), (.84, .022)], 12)
    else:
        b.lathe(STEEL, 0, 0, [(0, .205), (.047, .205), (.053, .137), (.11, .137),
                              (.146, .112), (.84, .097), (.92, .079), (6.22, .052),
                              (6.69, .052), (6.733, .033)], 12)
        for z, r in [(.13, .132), (.83, .103), (5.71, .066), (6.64, .067)]:
            b.lathe(BRASS, 0, 0, [(z, r), (z+.021, r)], 12)
        for i in range(4):
            a = unit(i*pi/2)*.166
            b.tube(BRASS, a+Z*.046, a+Z*.077, .016, n=6)
        for sign in ([1] if kind == 'Single' else [-1, 1]):
            b.tr = local(angle=0 if sign == 1 else pi)
            b.sweep(STEEL, [(0, 0, 5.91), (.31, 0, 6.11), (.81, 0, 6.32),
                            (1.19, 0, 6.36), (1.48, 0, 6.36)], .052, 8)
            b.tube(STEEL, (0, 0, 6.59), (1.25, 0, 6.36), .023, n=7)
            b.lathe(STEEL, 1.55, 0, [(6.064, .305), (6.11, .305), (6.18, .195),
                                     (6.266, .081), (6.391, .081)], 16)
            b.lathe(BRASS, 1.55, 0, [(6.068, .311), (6.086, .311)], 16)
            b.lathe(LIGHT, 1.55, 0, [(5.91, .073), (5.964, .16), (6.064, .208)], 16)
    finish(root, b, 'Lantern')


def street_furniture():
    root = master('Bollard_Stone')
    b = Batch()
    b.lathe(STONE, 0, 0, [(0, .194), (.064, .194), (.103, .127), (.118, .127)], 16)
    b.lathe(BRASS, 0, 0, [(.09, .151), (.102, .148)], 16)
    b.sphere(STONE, 0, 0, .321, .233, .233, .233, 16, 12)
    finish(root, b, 'Orb')

    root = master('Bench_Stone')
    b = Batch()
    for x in (-.71, .71):
        b.box(STONE, x, 0, .043, .217, .607, .086)
        b.box(STONE, x, 0, .24, .166, .482, .31)
        b.box(STEEL, x, 0, .398, .178, .545, .034)
        b.bar(STEEL, (x, .17, .351), (x, .34, .905), .064, .039)
        b.bar(STEEL, (x, -.22, .426), (x, -.22, .635), .047, .045)
        b.box('KitTeak', x, .02, .636, .082, .545, .041)
    for i in range(6):
        y = (i-2.5)*.09
        b.box('KitTeak', 0, y, .437, 1.96, .083, .044, color=.79+.09*(i % 3))
        for x in (-.71, .71):
            b.tube(BRASS, (x, y, .458), (x, y, .461), .008, n=6)
    for i in range(4):
        b.box('KitTeak', 0, .196+.031*i, .585+.101*i, 1.953, .044, .09,
              e=(-.298, 0, 0), color=.91-.05*(i % 3))
    b.finish(root.name+'_Joinery', root.name, bevel=.005, parent=root)


def bind_for_blender():
    # Runtime uses external WebP. Bind them only in the editable source,
    # keeping the GLB lean and allowing maps to share a single texture cache.
    maps = {BARK: ('bark', 1), PALM: ('palm', 1), STONE: ('cut', 1.27),
            'KitPaving': ('setts', 4.94), **{key: (key, 1) for key in LEAVES}}
    for name, (key, scale) in maps.items():
        m = bpy.data.materials[name]
        nodes = m.node_tree.nodes
        link = m.node_tree.links.new
        shader = nodes.get('Principled BSDF')
        image = nodes.new('ShaderNodeTexImage')
        path = ROOT / 'public/materials' / (key+'.webp')
        # Load through an absolute path because Blender does not resolve the
        # process working directory on Windows, then re-point the datablock at
        # a short relative path so the saved file never stores a workstation
        # specific location, even in fixed-size buffers.
        image.image = bpy.data.images.load(str(path.resolve()))
        image.image.filepath = '//../public/materials/'+path.name
        if scale != 1:
            uv = nodes.new('ShaderNodeTexCoord')
            multiply = nodes.new('ShaderNodeVectorMath')
            multiply.operation = 'MULTIPLY'
            multiply.inputs[1].default_value = (1/scale, 1/(3.58 if key == 'setts' else scale), 1)
            link(uv.outputs['UV'], multiply.inputs[0])
            link(multiply.outputs[0], image.inputs[0])
        if name in LEAVES:
            link(image.outputs['Alpha'], shader.inputs['Alpha'])
            link(image.outputs['Color'], shader.inputs['Base Color'])
        else:
            mix = nodes.new('ShaderNodeMixRGB')
            mix.blend_type = 'MULTIPLY'
            mix.inputs[0].default_value = 1
            mix.inputs[1].default_value = (*[c*1.9 for c in m.diffuse_color[:3]], 1)
            link(image.outputs[0], mix.inputs[2])
            link(mix.outputs[0], shader.inputs['Base Color'])


def build():
    clean()
    register({
        BARK: 'ab907b', PALM: 'cdb193', LIGHT: ('fff1cb', .29, .07),
        STEEL: ('384440', .43, .52), BRASS: ('c39a56', .4, .54),
        STONE: ('c1b7a4', .79), DARK: ('4d3930', .92),
        'KitTeak': ('ad6736', .62), 'KitPaving': ('b6afa5', .82),
        'KitRubber': ('25262a', .84), 'KitReflector': ('ffba0d', .43),
        **{name: ('ffffff', .82) for name in LEAVES}
    })
    for name in LEAVES:
        bpy.data.materials[name].use_backface_culling = False
    crown(False)
    crown(True)
    palm()
    shrub()
    pit()
    paving()
    speed_bump()
    for kind in ['Single', 'Dual', 'Lawn']:
        lamp(kind)
    street_furniture()
    (ROOT/'art/exports').mkdir(exist_ok=True)
    export('XmuKit')
    bind_for_blender()
    for screen in bpy.data.screens:
        for area in screen.areas:
            for space in area.spaces:
                if space.type == 'FILE_BROWSER' and space.params:
                    space.params.directory = b'//'
    bpy.ops.wm.save_as_mainfile(filepath=str(KIT), compress=True, relative_remap=False)


def verify():
    """Reopen the actual saved source. Check transforms, geometry and contact."""
    bpy.ops.wm.open_mainfile(filepath=str(KIT), use_scripts=False, load_ui=False)
    scene = bpy.context.scene
    roots = [ob for ob in scene.objects if not ob.parent]
    assert len(roots) == 13 and scene.unit_settings.system == 'METRIC'
    for image in bpy.data.images:
        if image.source == 'FILE':
            # Blender rewrites separators to the host style when saving, so
            # compare the portable form rather than the raw string.
            assert image.filepath.replace('\\', '/').startswith(
                '//../public/materials/') and image.size[0] > 0
    for root in roots:
        assert root.location.length == 0 and root.children
        for child in root.children:
            assert not child.data.validate() and child.data.uv_layers.active
        points = [child.matrix_world @ v.co for child in root.children for v in child.data.vertices]
        assert abs(min(p.z for p in points)) < 1e-5, root.name
        print(root.name, 'min/max', [(round(min(p[j] for p in points), 4),
              round(max(p[j] for p in points), 4)) for j in range(3)])

    # Probe the arch between the recessed bolt rows, including mid-chord.
    spec = json.loads((ROOT / 'src/scene/bump.json').read_text())
    h, half = spec['height'], .5*spec['depth']
    radius = (half*half+h*h)/(2*h)
    arch = scene.objects['Kit_SpeedBump'].children[0]
    assert abs(arch.dimensions.x-spec['width']) < 1e-5
    assert abs(arch.dimensions.y-2*half) < 1e-5
    assert abs(arch.dimensions.z-h) < 1e-5
    for x in (-.36, -.16, .16, .36):
        for j in range(-199, 200):
            y = half*j/200
            target = h-radius+sqrt(radius**2-y*y)
            ok, pt, *_ = arch.ray_cast((x, y, 1), (0, 0, -1))
            assert ok and abs(pt.z-target) < .00005, (x, y, pt.z, target)
    print('Contact checks passed: 13 masters and 1596 road profile points')


def preview(view):
    """Temporary linked arrangements. Cameras and light sources stay out of the GLB."""
    verify()
    scene = bpy.context.scene
    for ob in scene.objects:
        if ob.type == 'MESH':
            ob.hide_render = True

    def show(name, x, y, z=0, a=0):
        for source in bpy.data.objects['Kit_'+name].children:
            ob = source.copy()
            ob.parent = None
            ob.location = x, y, z
            ob.rotation_euler.z = a
            ob.hide_render = False
            scene.collection.objects.link(ob)

    def tiles(n, m):
        for x in range(-n, n+1):
            for y in range(-m, m+1):
                show('RoadSlab', x*4.94/3, y*3.58/3, -.064)

    def lamp(point, power, size):
        bpy.ops.object.light_add(type='POINT', location=point)
        bulb = bpy.context.object.data
        bulb.energy = power
        bulb.color = (1, .64, .29)
        bulb.shadow_soft_size = size

    night = view == 'rear'
    if view == 'front':
        for name, x in [('Tree_Delonix', -10.6), ('Tree_Palm', -3.45),
                        ('Tree_Delonix_Bloom', 3.9), ('Tree_Camphor', 11.6)]:
            show(name, x, 1)
            show('TreePit', x, 1)
        show('Lamp_Dual', -.21, -3.7)
        show('Lamp_Single', -7.63, -3.7)
        for x in [-4.2, 3.7, 8.2]:
            show('Bench_Stone', x, -2.3)
            show('Lamp_Lawn', x-1.35, -2.3)
            show('Shrub', x+1.42, -2.3)
        for i in range(-6, 6):
            show('SpeedBump', i+.5, -5.1)
        for i in (-1, 1):
            show('Bollard_Stone', i*6.5, -5.1)
        tiles(9, 5)
        eye, target, lens = (2, -42, 10.65), (0, 0, 4.7), 43
    elif view == 'detail':
        show('Tree_Delonix_Bloom', -5.8, 0)
        show('Tree_Palm', 0, 1)
        show('Tree_Camphor', 5.8, .25)
        eye, target, lens = (.4, -10.6, 6.43), (0, 0, 6.85), 31
    elif view == 'oblique':
        for x in range(-3, 4):
            show('SpeedBump', x, 0)
        tiles(2, 2)
        eye, target, lens = (1.31, -1.35, .583), (0, 0, .04), 49
    elif night:
        tiles(6, 6)
        show('Lamp_Dual', -.3, -.51)
        show('Lamp_Lawn', -1.52, 1.1)
        show('Tree_Camphor', 2.74, -.64)
        show('TreePit', 2.74, -.64)
        show('Bench_Stone', 0, .82)
        show('Bollard_Stone', -2.76, .6)
        show('Shrub', -2.18, .53)
        show('Shrub', -2.56, .18)
        for x in [-1.85, 1.25]:
            lamp((x, -.51, 5.86), 460, .36)
        lamp((-1.52, 1.27, .65), 22, .16)
        glow = bpy.data.materials[LIGHT].node_tree.nodes['Principled BSDF']
        glow.inputs['Emission Color'].default_value = (1, .71, .36, 1)
        glow.inputs['Emission Strength'].default_value = 6
        eye, target, lens = (5.34, 8.33, 2.21), (.25, .13, 2.94), 27
    else:
        raise ValueError(view)
    bpy.ops.mesh.primitive_plane_add(size=180, location=(0, 0, -.067))
    register({'StudioGround': ('aaa99c', .85)})
    bpy.context.object.data.materials.append(bpy.data.materials['StudioGround'])
    world = scene.world = bpy.data.worlds.new('Studio')
    world.use_nodes = True
    env = world.node_tree.nodes.new('ShaderNodeTexEnvironment')
    sky = 'sky-night.webp' if night else 'sky-day.webp'
    env.image = bpy.data.images.load(str(ROOT/'public/materials'/sky))
    bg = world.node_tree.nodes['Background']
    world.node_tree.links.new(env.outputs[0], bg.inputs[0])
    bg.inputs['Strength'].default_value = .19 if night else 1.21
    bpy.ops.object.light_add(type='SUN')
    sun = bpy.context.object
    sun.rotation_euler = Vector((-.7, .79, -.92)).to_track_quat('-Z', 'Y').to_euler()
    sun.data.energy = .29 if night else 3.57
    sun.data.angle = .14
    sun.data.color = (.54, .68, 1) if night else (1, .923, .79)
    bpy.ops.object.camera_add(location=eye)
    cam = scene.camera = bpy.context.object
    cam.rotation_euler = (Vector(target)-Vector(eye)).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = lens
    scene.render.engine = 'CYCLES'
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 3
    scene.cycles.samples = 8
    scene.cycles.max_bounces = 3
    scene.cycles.transparent_max_bounces = 18
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 960, 600
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.use_stamp_filename = scene.render.use_stamp_date = False
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.render.filepath = str(ROOT / '.work' / ('blender-'+view+'.png'))
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    if args and args[0] == 'preview':
        for name in args[1:] or ['front', 'detail', 'oblique', 'rear']:
            preview(name)
    elif args == ['verify']:
        verify()
    else:
        build()
        verify()
