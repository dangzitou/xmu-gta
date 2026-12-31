'''Reopen each independent Sepang asset. Render four inspection angles.'''
import bpy as b
import json
import sys
from pathlib import Path
from mathutils import Vector
root=Path(__file__).resolve().parents[2]
asset=sys.argv[sys.argv.index('--')+1]
viewsets={
 'CentralAxis':[(101,22,10,198,22,20.8,41),(161,30,5.9,183,21.4,8.3,31),
                (114,104,92,198,22,18,42),(296,-7,29,198,20,18,35)],
 'LifeDorms':[(364,-330,15,405,-330,13,22),(390,-336,3,399,-331,4,27),(110,-372,390,490,-70,0,0),(595,-172,27,562,-184,12,21)],
 'AcademicSports':[(184,146,18,257,143,11,31),(278,162,3.7,278,149,4.1,25),(-205,-157,430,230,-104,0,0),(381,-309,12,328,-309,9,24)]}
target=root/'.work'/asset
target.mkdir(exist_ok=True,parents=True)
ly3 = asset == 'LY3'
if ly3:
    from math import cos, sin
    asset = 'LifeDorms'
    hall = json.loads((root/'src/scene/MY_LifeDorms.json').read_text())['ly3']
    c, s = cos(hall['yaw']), sin(hall['yaw'])
    def point(u, v, h):
        return (hall['x'] + c*v + s*u, -hall['z'] + s*v - c*u, hall['deck'] + h)
    viewsets[asset] = [
        (*point(0, -89, 10.6), *point(0, -4, 8.2), 31),
        (*point(4.35, -41, 1.72), *point(0, -29, 2.65), 31),
        (*point(72, -80, 46), *point(0, 0, 7.6), 38),
        (*point(-22, 91, 24), *point(0, 3, 7.8), 32),
    ]
stand = asset == 'TrackStand'
if stand:
    asset = 'AcademicSports'
    site = json.loads((root/'src/scene/MY_TrackStand.json').read_text())
    def point(u,v,h):
        slope = site['slope']
        k = (1+slope**2)**-.5
        return (site['x']+k*(u-slope*v), -site['z']-k*(v+slope*u), site['base']+h)
    viewsets[asset] = [
        (*point(0,-73,10), *point(0,0,4.4), 27),
        (*point(11,-14,1.7), *point(4,1,3.1), 26),
        (*point(-59,-54,24), *point(-6,0,3.6), 28),
        (*point(11,70,8), *point(2,0,4.7), 26),
    ]
b.ops.wm.open_mainfile(filepath=str(root/'art'/('MY_'+asset+'.blend')),load_ui=False,use_scripts=False)
scene=b.context.scene
viewsets['Furong'] = [
    (417, 105, 3.95, 417, 81, 5.91, 22),
    (436, 92, 2.4, 428, 81, 3.65, 24),
    (451, 111, 19, 417, 80, 4.8, 35),
    (404, 46, 6, 417, 82, 5.18, 32),
]
assert scene.unit_settings.scale_length==1 and all(o.data.vertices for o in scene.objects)
b.ops.mesh.primitive_plane_add(size=3000,location=(0,0,{'CentralAxis':2.095,'LifeDorms':1.24,'AcademicSports':-1.17,'Furong':.65}[asset]))
ground=b.context.object
mat=b.data.materials.new('Studio')
mat.diffuse_color=(.36,.49,.21,1)
if stand:
    mat.use_nodes = True
    mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.19,.31,.115,1)
    scene.render.dither_intensity = 0
ground.data.materials.append(mat)
if ly3:
    assert scene.unit_settings.system == 'METRIC' and not scene.animation_data
    for ob in b.data.collections['LY3'].objects:
        assert ob.type == 'MESH' and ob.data.uv_layers and not ob.animation_data
        assert all(abs(s - 1) < 1e-6 for s in ob.scale)
        assert ob.material_slots and all(slot.material for slot in ob.material_slots)
        assert all(p.area > 0 and p.material_index < len(ob.material_slots) for p in ob.data.polygons)
        # An accidentally repeated beam shares coordinates, not vertex indices.
        faces = {tuple(sorted(tuple(ob.data.vertices[i].co) for i in p.vertices)) for p in ob.data.polygons}
        assert len(faces) == len(ob.data.polygons), ob.name
        assert all(all(abs(x) < 1000 for x in ob.matrix_world @ v.co) for v in ob.data.vertices)
if asset == 'Furong':
    mat.diffuse_color = (.055, .22, .21, 1)
    assert not scene.animation_data and scene.unit_settings.system == 'METRIC'
    for ob in scene.objects:
        if ob == ground:
            continue
        assert ob.type == 'MESH' and ob.data.uv_layers and not ob.animation_data
        assert all(abs(s - 1) < 1e-6 for s in ob.scale)
        assert all(slot.material for slot in ob.material_slots)
        assert all(p.area > 0 and p.material_index < len(ob.material_slots) for p in ob.data.polygons)
        assert all(all(abs(x) < 1000 for x in ob.matrix_world @ v.co) for v in ob.data.vertices)
    # Bring in the original audience seating for the inspection only.
    # Use the same spin about the stone plinth as faceStage in the game.
    from math import pi
    with b.data.libraries.load(str(root / 'art' / 'MY_AcademicSports.blend')) as (src, dst):
        assert 'Music_MusicalIsland' in src.objects
        dst.objects = ['Music_MusicalIsland']
    island = dst.objects[0]
    scene.collection.objects.link(island)
    island.rotation_euler.z -= pi / 2
    turf = b.data.materials.new('Lawn')
    turf.diffuse_color = (.165, .295, .085, 1)
    b.ops.mesh.primitive_cube_add(size=1, location=(417, 107.5, .12))
    b.context.object.dimensions = (72, 35.5, 2)
    b.context.object.data.materials.append(turf)
if asset=='AcademicSports':
    for x,y,z,w,d in [(277,145,2.095,79,106),(356,152,1.316,41,82),(330,-313,-.455,72,142),(247,-315,-.904,86,149)]:
        b.ops.mesh.primitive_cube_add(size=1,location=(x,y,z-2))
        terrace=b.context.object
        terrace.dimensions=(w,d,4)
        terrace.data.materials.append(mat)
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
scene.cycles.samples=8 if stand else 2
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

if ly3 or asset == 'CentralAxis':
    # GLB uses the Tone vertex colours. Apply the same multiplier in this
    # inspection scene only, without changing the editable source material.
    scene.cycles.samples = 18
    scene.render.image_settings.compression = 100
    scene.render.dither_intensity = 0
    mat.use_nodes = True
    mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.26,.37,.16,1)
    coated = set()
    paints = {}
    for ob in scene.objects:
        if ob.type != 'MESH' or ob.data in coated or 'Tone' not in ob.data.color_attributes:
            continue
        coated.add(ob.data)
        for i, original in enumerate(ob.data.materials):
            if original not in paints:
                shade = paints[original] = original.copy()
                nt = shade.node_tree
                base = nt.nodes['Principled BSDF'].inputs['Base Color']
                attr = nt.nodes.new('ShaderNodeVertexColor')
                attr.layer_name = 'Tone'
                mix = nt.nodes.new('ShaderNodeMixRGB')
                mix.blend_type = 'MULTIPLY'
                mix.inputs[0].default_value = 1
                mix.inputs[1].default_value = base.default_value
                nt.links.new(attr.outputs[0], mix.inputs[2])
                nt.links.new(mix.outputs[0], base)
            ob.data.materials[i] = paints[original]

views=[(key,row[:3],row[3:6],row[6]) for key,row in zip(['front','detail','oblique','rear'],viewsets[asset])]
if asset == 'CentralAxis':
    views.extend([
        ('school', (108, 99, 10), (175, 111, 13), 35),
        ('roofs', (140, 145, 88), (179, 111, 20), 35),
        ('group', (-200, 37, 211), (173, 25, 18), 0),
    ])
if ly3:
    views.extend([
        ('roof', point(2, -24, 101), point(0, 0, 7), 30),
        ('arcade', point(-20, -26.2, 1.64), point(-6, -27.8, 1.96), 25),
    ])
select=sys.argv[sys.argv.index('--')+2:]
if asset == 'Furong':
    views += [('crossing', (423, 28, 9.3), (423, -28, 2.2), 28),
              ('landing', (389, -22, 3.9), (406, -28, 2.2), 27),
              ('aisle', (426, 119, 7.5), (417, 109, 1.65), 31)]
for name,eye,at,lens in views:
    if select and name not in select:
        continue
    cam.location=eye
    cam.rotation_euler=(Vector(at)-Vector(eye)).to_track_quat('-Z','Y').to_euler()
    cam.data.type='PERSP' if lens else 'ORTHO'
    if lens:
        cam.data.lens=lens
    else:
        cam.data.ortho_scale={'CentralAxis':406,'LifeDorms':860,'AcademicSports':950}[asset]
    scene.render.filepath=str(target / f'blender-{name}.png')
    b.ops.render.render(write_still=True)
    print('Rendered',name,flush=True)
