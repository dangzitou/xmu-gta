"""Inspect the monument after reopening its editable copy. Views are local to A3."""
from pathlib import Path
import sys
import json
from mathutils import Vector
import bpy as b

root = Path(__file__).resolve().parents[2]
target = root / '.work/KahKee'
target.mkdir(exist_ok=True, parents=True)
site = json.loads((root / 'src/scene/MY_KahKee.json').read_text())
b.ops.wm.open_mainfile(filepath=str(root / 'art/MY_KahKee.blend'), load_ui=False, use_scripts=False)
scene = b.context.scene
assert scene.unit_settings.scale_length == 1 and scene.unit_settings.system == 'METRIC'
assert not scene.animation_data
for ob in scene.objects:
    assert ob.type == 'MESH' and ob.data.vertices and not ob.animation_data
    assert all(abs(s-1) < 1e-6 for s in ob.scale)
    assert ob.material_slots and all(slot.material for slot in ob.material_slots)
    assert all(p.area > 0 and p.material_index < len(ob.material_slots) for p in ob.data.polygons), ob.name
    assert all(all(abs(x) < 1000 for x in ob.matrix_world @ v.co) for v in ob.data.vertices)
    print('Casting', ob.name, len(ob.data.vertices), len(ob.data.polygons), flush=True)

def point(x, y, h):
    return Vector((site['x']+y, -site['z']-x, site['ground']+h))

b.ops.mesh.primitive_plane_add(size=1800, location=point(0, 0, -.002))
ground = b.context.object
floor = b.data.materials.new('Studio')
floor.diffuse_color = (.37, .366, .355, 1)
ground.data.materials.append(floor)
world = scene.world = b.data.worlds.new('Coastal daylight')
world.use_nodes = True
nodes, links = world.node_tree.nodes, world.node_tree.links
bg = nodes['Background']
bg.inputs['Strength'].default_value = .85
coords = nodes.new('ShaderNodeTexCoord')
sep = nodes.new('ShaderNodeSeparateXYZ')
ramp = nodes.new('ShaderNodeValToRGB')
ramp.color_ramp.elements[0].color = (.79, .885, .99, 1)
ramp.color_ramp.elements[1].color = (.20, .44, .81, 1)
ramp.color_ramp.elements[1].position = .48
links.new(coords.outputs['Generated'], sep.inputs[0])
links.new(sep.outputs['Z'], ramp.inputs[0])
links.new(ramp.outputs[0], bg.inputs['Color'])
b.ops.object.light_add(type='SUN')
sun = b.context.object
sun.data.angle = .13
sun.data.energy = 3.9
sun.data.color = (1, .89, .74)
sun.rotation_euler = Vector((.71, -.69, -1)).to_track_quat('-Z', 'Y').to_euler()
b.ops.object.camera_add()
cam = scene.camera = b.context.object
cam.data.clip_start = .012
cam.data.clip_end = 1250
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 16
scene.cycles.max_bounces = 3
scene.cycles.use_denoising = True
scene.render.threads_mode = 'FIXED'
scene.render.threads = 3
scene.render.resolution_x = 960
scene.render.resolution_y = 600
scene.render.resolution_percentage = 100
scene.render.dither_intensity = 0
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
scene.render.use_stamp = False
scene.view_settings.look = 'AgX - Medium High Contrast'
head = site['height'] + .055 + 1.83
foot = site['height'] + .055
views = [
    ('front', (0, -10.4, 1.6), (0, -.055, 2.18), 42),
    ('detail', (0, -2.28, 1.89), (0, -.52, 2.21), 46),
    ('oblique', (6.8, -6.8, 3.94), (0, 0, 2.12), 36),
    ('rear', (-3.82, 8.13, 2.13), (0, 0, 2.10), 34),
    ('garden', (-1.34, -3.2, 1.41), (-.31, -.88, .69), 36),
    ('founder', (-1.1, -3.88, 1.52), (0, -.04, foot+1.11), 43),
    ('figure', (0, -4.8, foot+1.19), (0, 0, foot+.994), 48),
    ('suit', (.55, -2, foot+1.3), (0, -.04, foot+1.36), 44),
    ('hands', (-.86, -1.85, foot+.93), (0, -.2, foot+1.28), 44),
    ('shoe', (-.53, -1.58, foot+.42), (0, -.08, foot+.215), 51),
    ('coat', (-1.97, 3.46, foot+1.3), (0, 0, foot+.998), 40),
    ('arm', (3.55, -1.17, foot+1.23), (0, -.04, foot+.994), 37),
    ('portrait', (0, -1.15, head+.006), (0, 0, head), 67),
    ('profile', (1, -.27, head+.055), (0, 0, head), 62),
    ('brow', (-.6, -1, head-.37), (0, -.03, head), 68),
    ('crown', (.37, .98, head+.4), (0, 0, head), 59),
]
select = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
for name, eye, at, lens in views:
    if select and name not in select:
        continue
    cam.location = point(*eye)
    cam.rotation_euler = (point(*at)-cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = lens
    scene.render.filepath = str(target / f'blender-{name}.png')
    b.ops.render.render(write_still=True)
    print('Rendered', name, flush=True)
