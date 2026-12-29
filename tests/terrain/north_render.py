"""Reopen the north campus. Use -- siyuan for the west dining annex."""
from pathlib import Path
import sys
import json
import bpy as b
from mathutils import Vector

root = Path.cwd()
sys.path.insert(0,str(root/'art/source'))
import fabricate as f

target = root/'.work/north-render'
target.mkdir(exist_ok=True)
b.ops.wm.open_mainfile(filepath=str(root/'art/XA_NorthCore.blend'),
                       load_ui=False, use_scripts=False)
scene = b.context.scene
assert scene.unit_settings.scale_length == 1
assert all(any(obj.name.startswith(prefix) for obj in scene.objects)
           for prefix in ('AQ_', 'SWIM_', 'AIR_', 'CAN_', 'EXP_', 'LA1_', 'LA2_', 'CLUB_'))
f.register(dict(ProofLawn='899e70',ProofRoad='84827e',ProofStone='c7bfaf'))
select=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
annex=select==['siyuan']
profile=json.loads((root/'.work'/('siyuan-proof.json' if annex else 'north-proof.json')).read_text())
for obj in scene.objects:
    obj.location.z+=profile['grades'][obj.name.split('_')[0]]
bch=f.Batch()
verts=profile['vertices']
n=profile['n']
faces=[(i,i+n,i+n+1,i+1) for i in range(len(verts)-n) if i%n!=n-1]
bch.add('ProofLawn',verts,faces)
bch.slots.extend(['ProofRoad','ProofStone'])
bch.mi[:]=[profile['slots'][i] for i,_,_,_ in faces]
bch.finish('Sports park','Studio')

world = scene.world = b.data.worlds.new('Soft coastal daylight')
world.use_nodes = True
nodes, links = world.node_tree.nodes, world.node_tree.links
bg = nodes['Background']
bg.inputs['Strength'].default_value = .90
coords=nodes.new('ShaderNodeTexCoord')
sep=nodes.new('ShaderNodeSeparateXYZ')
gradient=nodes.new('ShaderNodeValToRGB')
gradient.color_ramp.elements[0].color=(.81,.88,.99,1)
gradient.color_ramp.elements[1].color=(.26,.53,.92,1)
gradient.color_ramp.elements[1].position=.5
links.new(coords.outputs['Generated'],sep.inputs[0])
links.new(sep.outputs['Z'],gradient.inputs[0])
links.new(gradient.outputs[0],bg.inputs['Color'])
b.ops.object.light_add(type='SUN', location=(75,150,90))
sun=b.context.object
sun.data.angle=.105
sun.data.energy=3.35
sun.data.color=(1,.89,.75)
sun.rotation_euler=Vector((.78,.47,-1)).to_track_quat('-Z','Y').to_euler()
b.ops.object.camera_add()
cam=scene.camera=b.context.object
cam.data.clip_start=.025
cam.data.clip_end=2200
cam.data.sensor_width=36
scene.render.engine='CYCLES'
scene.cycles.device='CPU'
scene.cycles.samples=2
scene.cycles.max_bounces=3
scene.cycles.use_denoising=True
scene.render.threads_mode='FIXED'
scene.render.threads=3
scene.render.resolution_x=960
scene.render.resolution_y=600
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGB'
scene.render.image_settings.compression=97
scene.render.use_stamp=False
scene.render.use_stamp_filename=False
scene.render.use_stamp_date=False
scene.view_settings.look='AgX - Medium High Contrast'
h=profile['grades']['AQ']
views = [
    ('front',(265,943,h+11),(375,943,h+10),34),
    ('detail',(339,922,h+3.12),(367,937,h+6.66),26),
    ('oblique',(228,698,h+134),(408,869,h-12),24),
    ('rear',(570,950,h+19),(432,940,h+9),33),
]
if annex:
    assert scene.objects.get('CAN_Annex')
    h=profile['grades']['CAN']
    views=[
        ('south',(327,1093,h+9),(390,1110,h+5),44),
        ('oblique',(322,1063,h+76),(414,1100,h+1),36),
        ('gallery',(410,1104,h+2.3),(428,1116,h+2.98),24),
        ('west',(416,1208,h+30),(416,1120,h+4),31),
        ('north',(487,1091,h+13),(440,1122,h+3),36),
    ]
    target=target/'siyuan'
    target.mkdir(exist_ok=True)
    scene.cycles.samples=5
    scene.render.image_settings.file_format='JPEG'
    scene.render.image_settings.quality=91
    select=[]
for name,eye,at,lens in views:
    if select and name not in select:
        continue
    cam.location=eye
    cam.rotation_euler=(Vector(at)-Vector(eye)).to_track_quat('-Z','Y').to_euler()
    cam.data.type='PERSP' if lens else 'ORTHO'
    if lens:
        cam.data.lens=lens
    else:
        cam.data.ortho_scale=193
    scene.render.filepath=str(target / f'blender-{name}{scene.render.file_extension}')
    b.ops.render.render(write_still=True)
    print('Rendered',name,flush=True)
