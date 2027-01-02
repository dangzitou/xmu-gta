"""Reopen the complete district and check scale before Cycles proofs.

Run in Blender through tools/slot. Sampled relief and water are added to the studio only.
"""
from math import isfinite
from pathlib import Path
import sys

import bpy as b
from mathutils import Vector

root = Path(__file__).resolve().parents[2]
target = root / '.work/bamin-render'
target.mkdir(parents=True, exist_ok=True)
sys.path.insert(0, str(root / 'art/source'))
import fabricate as f

b.ops.wm.open_mainfile(filepath=str(root / 'art/XA_BaminHill.blend'),
                       load_ui=False, use_scripts=False)
scene = b.context.scene
assert scene.unit_settings.scale_length == 1
assert sum(ob.name.startswith('Swan') for ob in scene.objects)==4
assert sum(ob.name.startswith('Tee') for ob in scene.objects)==30
assert sum(ob.name.startswith('Research') for ob in scene.objects)==8
station_frame=scene.objects['SupplyHall'].matrix_world.copy()
windows=[ob for ob in scene.objects if ob.name.startswith('SupplyWindow')]
assert len(windows)==14 and all(ob.data==windows[0].data for ob in windows)
ridge=max((scene.objects['SupplyRoof'].matrix_world @ Vector(corner)).z
          for corner in scene.objects['SupplyRoof'].bound_box)
assert abs(ridge-station_frame.translation.z-6.7)<.001
for prefix,count in [('ClimatePod',11),('GlassRangeBay',5),('GrowTunnelRib',16)]:
    items=[ob for ob in scene.objects if ob.name.startswith(prefix)]
    assert len(items)==count and all(ob.data==items[0].data for ob in items)
for ob in scene.objects:
    assert ob.type == 'MESH'
    assert len(ob.data.vertices) and all(slot.material for slot in ob.material_slots)
    assert all(isfinite(v) for row in ob.matrix_world for v in row)
    assert ob.scale[:] == (1, 1, 1)
print('Reopened', len(scene.objects), 'objects,',len(b.data.meshes),'meshes', flush=True)
# Repeat the game's topography for the studio proof only. No terrain
# or duplicate lake surface is exported in the architecture GLB.
import json
survey=json.loads((root/'.work/bamin-ground.json').read_text())
f.register({'Lawn':'789755','Water':('428895',.23,.25),'Paving':'d6ceb9'})
def studio(name,points,faces,material):
    mesh=b.data.meshes.new(name)
    mesh.from_pydata(points,[],faces)
    mesh.materials.append(b.data.materials[material])
    o=b.data.objects.new(name,mesh)
    f.coll('Survey').objects.link(o)
grid=survey['grid']
n=len(grid[0])
x0,w0=survey['origin']
vertices=[(x0+2*i,w0+2*j,z) for i,row in enumerate(grid) for j,z in enumerate(row)]
faces=[(k,k+n,k+n+1,k+1) for k in range(n*(len(grid)-1)) if k%n!=n-1]
studio('Surface',vertices,faces,'Lawn')
for water in survey['waters']:
    pts=[(x,w,water['level']) for x,w in water['points']]
    if sum(a*d-b*c for (a,b,_),(c,d,_) in zip(pts,pts[1:]+pts[:1]))<0:
        pts.reverse()
    studio('Water',pts,[tuple(range(len(pts)))],'Water')
batches=f.Batch()
for name,x,w,l,d in [('Engineering',755,951,85,120),('CompositeLab',839,975,61,77),
                     ('BaminYuan',1057.5,676,23,36),('Lakeside',911.5,786,9,18)]:
    batches.box('Paving',x,w,survey['pads'][name]-.036,l,d,.09)
# Fit both edges of the studio paving to the sampled hillside.
def paving(x,w):
    i,j=(x-x0)/2,(w-w0)/2
    def height(row):
        return row[int(j)]+(j%1)*(row[int(j)+1]-row[int(j)])
    z=(1-i%1)*height(grid[int(i)])+(i%1)*height(grid[int(i)+1])
    return x,w,z+.035


for i,path in enumerate(survey['paths']):
    for (x,w),(u,v) in zip(path,path[1:]):
        delta=Vector((u-x,v-w))
        n=max(1,round(delta.length))
        # Square ends, like the strokes in drawBaminPaths.
        cap=delta.normalized()*(1.12 if i==1 else .54)
        strip=[]
        for k in range(n+1):
            dx,dw=(delta+2*cap)*(k/n)-cap
            strip.extend([paving(x+dx-s*cap.y,w+dw+s*cap.x) for s in (-1,1)])
        for k in range(0,2*n,2):
            top=[strip[j] for j in (k,k+2,k+3,k+1)]
            batches.add('Paving',[(u,v,h-.14) for u,v,h in top]+top,f.face6)
batches.finish('Paving','Survey')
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
sun.rotation_euler=Vector((.58,-.49,-1)).to_track_quat('-Z','Y').to_euler()
b.ops.object.camera_add()
cam=scene.camera=b.context.object
cam.data.clip_start=.025
cam.data.clip_end=2200
cam.data.sensor_width=36
scene.render.engine='CYCLES'
scene.cycles.device='CPU'
scene.cycles.samples=2
scene.cycles.max_bounces=2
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
g=survey['pads']['Golf']
c=survey['pads']['BaminYuan']
def station(u,v,h):
    return station_frame @ Vector((u,v,h))

views = [
    ('tunnel-front',(915.5,882,19.3),(915.55,894,18.8),30),
    ('tunnel-detail',(918.3,888.4,18.54),(915.6,893.25,18.49),32),
    ('tunnel-oblique',(886,881,38),(915.4,908.3,18.4),36),
    ('tunnel-rear',(910,937,20.9),(915.2,923.25,18.9),33),
    ('glass-front',(882.9,875.4,17.45),(911,873.5,18.33),21),
    ('glass-detail',(877.7,875.38,16.55),(881.4,871.4,16.42),26),
    ('glass-oblique',(846,829,52),(884,873,16.3),34),
    ('glass-rear',(926,865.5,25.5),(912,870,18.8),19),
    ('station-front',station(0,-36,12.4),station(0,0,2.55),28),
    ('station-detail',station(-10.8,-8.63,1.61),station(-13.58,-3.16,2.13),24),
    ('station-oblique',station(-31,-20,14.4),station(-6,0,2.2),38),
    ('station-rear',station(6,35,8.7),station(1,1,2.8),28),
    ('court-front',(1040,675.6,c+4.4),(1056,675.3,c+2.25),14.5),
    ('court-oblique',(1038,650,c+19.8),(1057,676,c+2.1),29),
    ('court-rear',(1077.5,678,c+6.8),(1059,678,c+2.1),16),
    ('engineering-front',(601,951,39),(743,951,36),37),
    ('engineering-detail',(794,873,15.1),(777,896,16.2),31),
    ('engineering-oblique',(863,847,100),(754,945,27),28),
    ('engineering-rear',(847,951,69),(763,951,29),20),
    ('front',(607,951,40.4),(754,951,36.9),32),
    ('detail',(944.25,786.95,14.79),(927.58,786.43,13.825),27),
    ('oblique',(554,594,464),(848,889,8),0),
    ('rear',(856,1068,67),(771,949,26),30),
    ('range',(603,1127,g+1.68),(595,1133,g+1.94),24),
    ('range-front',(657,1096,g+12),(598,1129,g+1.9),21),
    ('range-oblique',(612,1050,g+73),(596,1120,g+1.8),30),
    ('range-rear',(538,1161,g+14),(599,1129,g+1.9),22)
]
select=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
for name,eye,at,lens in views:
    if select and name not in select:
        continue
    direction=(-.54,-.36,-1) if name=='rear' else (.58,-.49,-1)
    if name.startswith('tunnel-'):
        direction=(.52,-.65,-1) if name=='tunnel-rear' else (.59,.49,-1)
    elif name.startswith('glass-'):
        direction=(-.71,.46,-1) if name=='glass-rear' else (.42,.52,-1)
    elif name in ('range','range-front','range-oblique'):
        direction=(-.82,.34,-1)
    elif name in ('station-front','station-detail','station-oblique'):
        direction=(-.14,.99,-1)
    elif name=='station-rear':
        direction=(.12,-.92,-1)
    elif name=='court-rear':
        direction=(-.63,.36,-1)
    elif name in ('engineering-detail','engineering-oblique','engineering-rear'):
        direction=(-.54,.61,-1)
    sun.rotation_euler=Vector(direction).to_track_quat('-Z','Y').to_euler()
    cam.location=eye
    cam.rotation_euler=(Vector(at)-Vector(eye)).to_track_quat('-Z','Y').to_euler()
    cam.data.type='PERSP' if lens else 'ORTHO'
    if lens:
        cam.data.lens=lens
    else:
        cam.data.ortho_scale=681
    scene.render.dither_intensity=0 if name.startswith(('station-','glass-','tunnel-')) else 1
    ext='jpg' if name.startswith(('range-','engineering-','court-')) else 'png'
    scene.render.image_settings.file_format='JPEG' if ext=='jpg' else 'PNG'
    scene.render.image_settings.quality=93
    scene.render.filepath=str(target / f'blender-{name}.{ext}')
    b.ops.render.render(write_still=True)
    print('Rendered',name,flush=True)
