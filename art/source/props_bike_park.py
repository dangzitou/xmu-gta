"""Roadside static two-wheeler parking bay built from the CC0 GLB vehicles.

The bay is a review master only: bikes and mopeds are placed at the same
pitch, yaw and lean the runtime will use, so the approval renders show the
real footprint and the real ground contact.

Liveries: the CC0 bodywork map is white where the frame is and dark where the
tyre is, so a multiply tint on Material_0 recolours only the frame and keeps
the tyre rubber, spokes and lamps intact. The rank carries blue, black and
white bodies; the texture itself is never replaced.

Commands:
  python3 tools/slot blender -b --factory-startup -t 3 --disable-autoexec \
    --python-exit-code 1 -P art/source/props_bike_park.py
  python3 tools/slot blender -b --factory-startup -t 3 --disable-autoexec \
    --python-exit-code 1 -P art/source/props_bike_park.py -- render
"""

from pathlib import Path
import struct
import sys
import math
import zlib

import bpy as B
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fabricate import ROOT, Batch, clean, register, rgb

NAME = 'PropsBikePark'

# Bodywork tints (sRGB hex, converted to linear by fabricate.rgb). Each vehicle
# gets its own material copy, so no livery leaks into another instance.
LIVERY = {
    'blue': '0091da',  # HelloBike brand blue
    'black': '34363b',
    'white': 'f2f1ec',
}
BODY_MATERIAL = 'Material_0'  # frame + tyre diffuse map, shared by both CC0 stems

# Kerbside kerb line sits at -Y; every vehicle noses into it.
BAY = [
    # (glb stem, x, lean in degrees, livery)
    ('commuter_bike', -2.00, 4.0, 'blue'),
    ('commuter_bike', -1.00, 4.0, 'black'),
    ('commuter_bike', 0.00, 4.0, 'white'),
    ('black_moped', 1.15, 5.0, 'blue'),
    ('black_moped', 2.25, 5.0, 'black'),
]
HEAD_IN = math.pi  # applied only when the imported front wheel faces +Y


def front_faces_plus_y(objects):
    for o in objects:
        if 'Wheel_F' in o.name or o.name.endswith('Wheel_F'):
            return (o.matrix_world.translation.y > 0)
    return False


def tint_body(objects, livery):
    """Multiply the bodywork map so the white frame reads blue/black/white.

    The diffuse texture is kept: only its white frame pixels are scaled, so the
    dark tyre rubber, the steel spokes and the lamp materials stay untouched.
    """
    r, g, b = rgb(LIVERY[livery])
    for o in objects:
        for slot in o.material_slots:
            m = slot.material
            if m is None or not m.name.startswith(BODY_MATERIAL):
                continue
            if m.users > 1:
                m = m.copy()  # never repaint a material another instance still uses
                slot.material = m
            nt = m.node_tree
            bsdf = next((n for n in nt.nodes if n.bl_idname == 'ShaderNodeBsdfPrincipled'), None)
            if bsdf is None or not bsdf.inputs['Base Color'].links:
                continue
            src = bsdf.inputs['Base Color'].links[0].from_socket
            mix = nt.nodes.new('ShaderNodeMixRGB')
            mix.name = 'Livery'
            mix.label = 'Livery ' + livery
            mix.blend_type = 'MULTIPLY'
            mix.location = (bsdf.location.x - 240, bsdf.location.y + 140)
            mix.inputs['Factor'].default_value = 1.0
            mix.inputs['Color2'].default_value = (r, g, b, 1.0)
            nt.links.new(src, mix.inputs['Color1'])
            nt.links.new(mix.outputs['Color'], bsdf.inputs['Base Color'])
            m['livery'] = livery
            m['liveryHex'] = LIVERY[livery]
            print('Livery', livery, LIVERY[livery], 'on', o.name, flush=True)


def place(stem, x, lean_deg, livery):
    before = set(B.data.objects)
    B.ops.import_scene.gltf(filepath=str(ROOT / 'public' / 'veh' / (stem + '.glb')))
    added = [o for o in B.data.objects if o not in before]
    yaw = HEAD_IN if front_faces_plus_y(added) else 0.0
    M = (Matrix.Translation((x, 0, 0))
         @ Matrix.Rotation(yaw, 4, 'Z')
         @ Matrix.Rotation(math.radians(lean_deg), 4, 'Y'))
    for o in added:
        if o.parent is None:
            o.matrix_world = M @ o.matrix_world
    tint_body(added, livery)
    return added


def bay_meshes():
    coll = B.data.collections.get(NAME)
    if coll is None:
        return []
    return [o for o in coll.all_objects if o.type == 'MESH']


def settle():
    """Drop the whole bay until the lowest tyre patch sits exactly on Z=0."""
    meshes = bay_meshes()
    lowest = min((o.matrix_world @ v.co).z for o in meshes for v in o.data.vertices)
    for o in meshes:
        o.location.z -= lowest
    B.context.view_layer.update()
    lowest = min((o.matrix_world @ v.co).z for o in bay_meshes() for v in o.data.vertices)
    print('Ground contact:', round(lowest, 6), flush=True)
    assert abs(lowest) < 1e-5, lowest
    return meshes


def model():
    clean()
    register(dict(Paving='bbb6ab', Joint='7e807e'))
    coll = B.data.collections.new(NAME)
    B.context.scene.collection.children.link(coll)
    layer = B.context.view_layer.layer_collection.children[NAME]
    B.context.view_layer.active_layer_collection = layer

    for stem, x, lean, livery in BAY:
        place(stem, x, lean, livery)
    fleet = {livery for _, _, _, livery in BAY}
    assert fleet == set(LIVERY), fleet
    print('Fleet liveries:', ', '.join(sorted(fleet)), 'of', len(BAY), 'vehicles', flush=True)

    meshes = settle()
    tris = 0
    mats = set()
    for o in meshes:
        o.data.calc_loop_triangles()
        tris += len(o.data.loop_triangles)
        mats.update(m.name for m in o.data.materials if m)
    box = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
    print('Parts:', len(meshes), 'Triangles:', tris, 'Materials:', len(mats), flush=True)
    print('Bay size:',
          round(max(p.x for p in box) - min(p.x for p in box), 2), 'x',
          round(max(p.y for p in box) - min(p.y for p in box), 2), 'x',
          round(max(p.z for p in box) - min(p.z for p in box), 2), flush=True)

    target = ROOT / 'art' / (NAME + '.blend')
    if target.is_file():
        keep = ROOT / '.work' / (NAME + '.previous.blend')
        keep.parent.mkdir(exist_ok=True)
        if keep.is_file():
            keep.unlink()
        target.replace(keep)
    B.ops.wm.save_as_mainfile(filepath=str(target))
    print('Saved', target)


BUDGET = 400 * 1024  # advisory cap for a single approval view


def strip_chunks(path):
    """Keep only the structural PNG chunks so a view carries no metadata block at all."""
    data = path.read_bytes()
    keep = (b'IHDR', b'IDAT', b'IEND')
    out = bytearray(data[:8])
    at = 8
    while at < len(data) - 8:
        size = struct.unpack('>I', data[at:at + 4])[0]
        head = data[at + 4:at + 8]
        if head in keep:
            out += data[at:at + 12 + size]
        at += 12 + size
    path.write_bytes(bytes(out))


def decode_png(path):
    """Return (width, height, channels, rows) for an 8-bit non-interlaced PNG."""
    data = path.read_bytes()
    assert data[:8] == b'\x89PNG\r\n\x1a\n', path.name
    at, ihdr, idat = 8, None, b''
    while at < len(data):
        size = struct.unpack('>I', data[at:at + 4])[0]
        head, body = data[at + 4:at + 8], data[at + 8:at + 8 + size]
        if head == b'IHDR':
            ihdr = body
        elif head == b'IDAT':
            idat += body
        at += 12 + size
    w, h, depth, ctype, _, _, inter = struct.unpack('>IIBBBBB', ihdr)
    assert depth == 8 and inter == 0, (depth, inter)
    bpp = {0: 1, 2: 3, 4: 2, 6: 4}[ctype]
    stride, raw, pos = w * bpp, zlib.decompress(idat), 0
    prev, rows = bytearray(stride), []
    for _ in range(h):
        ft = raw[pos]
        pos += 1
        line = bytearray(raw[pos:pos + stride])
        pos += stride
        if ft == 1:
            for i in range(bpp, stride):
                line[i] = (line[i] + line[i - bpp]) & 0xFF
        elif ft == 2:
            for i in range(stride):
                line[i] = (line[i] + prev[i]) & 0xFF
        elif ft == 3:
            for i in range(stride):
                a = line[i - bpp] if i >= bpp else 0
                line[i] = (line[i] + ((a + prev[i]) >> 1)) & 0xFF
        elif ft == 4:
            for i in range(stride):
                a = line[i - bpp] if i >= bpp else 0
                b = prev[i]
                c = prev[i - bpp] if i >= bpp else 0
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                line[i] = (line[i] + (a if pa <= pb and pa <= pc else (b if pb <= pc else c))) & 0xFF
        rows.append(line)
        prev = line
    return w, h, bpp, rows


def encode_png(path, w, h, ctype, rows):
    """Write rows back as a PNG that keeps only IHDR/IDAT/IEND."""
    raw = b''.join(b'\x00' + bytes(r) for r in rows)
    ihdr = struct.pack('>IIBBBBB', w, h, 8, ctype, 0, 0, 0)

    def chunk(tag, body):
        return struct.pack('>I', len(body)) + tag + body + struct.pack('>I', zlib.crc32(tag + body) & 0xFFFFFFFF)

    path.write_bytes(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr)
                     + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))


def fit(path, sc):
    """Pull an over-budget view back under the cap, then drop its metadata chunks.

    Cycles leaves +/-1 level of grain in the smooth paving, which is what makes the
    deflate stream large; dropping the low bit (7 bit per channel) removes that
    grain at preview scale (PSNR ~52 dB) without touching colours or framing. The
    rewrite is done on the PNG byte stream itself: re-entering Blender's image API
    on a headless build proved crash-prone, and this path also leaves the file with
    nothing but IHDR/IDAT/IEND.
    """
    for mask in (0xFE, 0xFC, 0xF8):
        if path.stat().st_size <= BUDGET:
            break
        w, h, bpp, rows = decode_png(path)
        for row in rows:
            for i in range(len(row)):
                row[i] &= mask
        encode_png(path, w, h, 2 if bpp == 3 else 6 if bpp == 4 else 0 if bpp == 1 else 4, rows)
    strip_chunks(path)


def photos():
    B.ops.wm.open_mainfile(filepath=str(ROOT / 'art' / (NAME + '.blend')),
                          load_ui=False, use_scripts=False)
    sc = B.context.scene
    meshes = bay_meshes()
    print('Parts:', len(meshes), flush=True)
    print('Lowest Z:', round(min((o.matrix_world @ v.co).z
                                 for o in meshes for v in o.data.vertices), 6), flush=True)
    assert meshes

    register(dict(Paving='bbb6ab', Joint='7e807e'))
    b = Batch()
    b.box('Joint', 0, 0, -.07, 60, 60, .11)
    for k in range(-14, 15):
        for j in range(-16, 17):
            b.box('Paving', (k + .5 * (j % 2)) * .75, j * .5, -.01, .746, .496, .02)
    # A pale kerb line marks the nose line so the bay reads as a real parking strip.
    b.box('Paving', .1, -.95, .005, 5.0, .12, .02)
    b.finish('Studio', 'Review only')

    sc.world = B.data.worlds.new('Outdoor')
    sc.world.color = (.52, .61, .74)
    for pos, power, size, tint in [((-2.4, -3.2, 4), 520, 3, (1, .89, .74)),
                                   ((3.4, 1.8, 3.2), 380, 2, (.79, .91, 1))]:
        B.ops.object.light_add(type='AREA', location=pos)
        o = B.context.object
        o.rotation_euler = (Vector((0, 0, .45)) - o.location).to_track_quat('-Z', 'Y').to_euler()
        o.data.energy = power
        o.data.size = size
        o.data.color = tint

    B.ops.object.camera_add()
    cam = sc.camera = B.context.object
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 16
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 3
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = 960, 600, 100
    sc.render.use_stamp_filename = sc.render.use_stamp_date = False
    # Approval previews must carry no render metadata: strip every stamp field.
    for field in dir(sc.render):
        if field.startswith('use_stamp'):
            try:
                setattr(sc.render, field, False)
            except (AttributeError, TypeError):
                pass
    sc.render.dither_intensity = 0  # dither only adds noise that inflates the PNG
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGB'
    # Max PNG deflate keeps each approval view inside the 400 KB preview budget.
    sc.render.image_settings.compression = 100

    out = ROOT / 'docs/previews/props-bike-park'
    out.mkdir(exist_ok=True, parents=True)
    for tag, loc, target, lens in [
            ('front', (.1, -6.1, 1.32), (.1, 0, .60), 52),
            ('detail', (1.60, -1.90, .34), (.72, -.30, .24), 48),
            ('oblique', (4.90, -4.40, 2.15), (.1, 0, .62), 50),
            ('rear', (.1, 5.70, 1.36), (.1, 0, .60), 52)]:
        cam.location = loc
        cam.rotation_euler = (Vector(target) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        cam.data.lens = lens
        sc.render.filepath = str(out / ('blender-' + tag + '.png'))
        B.ops.render.render(write_still=True)
        f = out / ('blender-' + tag + '.png')
        fit(f, sc)
        kb = round(f.stat().st_size / 1024, 1)
        print('Wrote', f, kb, 'KB', flush=True)
        assert f.stat().st_size <= BUDGET, (f.name, kb)


if __name__ == '__main__':
    if 'render' in sys.argv:
        photos()
    else:
        model()