"""Rebuild the XMUM founder's monument. Run with Blender through tools/slot."""
import json
import sys
from math import pi
from pathlib import Path
from shutil import copy2
from time import time_ns
import bpy
sys.path.insert(0, str(Path(__file__).resolve().parent))
import fabricate as f
from kah_kee_cast import BRONZE
from kah_kee_portrait import head
from kah_kee_suit import dress
from kah_kee_garden import garden, distant, LEAF, EDGE
from kah_kee_lettering import inscription, GOLD

site = json.loads((f.ROOT / 'src/scene/MY_KahKee.json').read_text())
base = (site['x'], -site['z'], site['ground'])
feet = (*base[:2], base[2] + site['height'] + .055)
f.clean()
STONE = 'KahKeeGranite'
f.register({BRONZE: ('ffffff', .58, .53), STONE: ('727b82', .68), GOLD: ('ffcd6a', .38, .48)})
head(feet)
dress(feet)

# One unstepped slab, with a separate bronze plate under shoes and cane.
stone = f.Batch()
stone.box(STONE, 0, 0, site['height']/2, site['width'], site['depth'], site['height'])
block = stone.finish('Plinth', 'Granite', .011, 2)
block.location = base
block.rotation_euler.z = -pi/2
inscription(base, site)
plate = f.Batch()
plate.box(BRONZE, 0, -.07, -.0275, .748, .67, .055, color=f.rgb('52645a'))
footing = plate.finish('Footing', 'Bronze', .006, 2)
footing.location = feet
footing.rotation_euler.z = -pi/2

garden(base, site['bed'])
for name in (LEAF, EDGE, BRONZE):
    material = bpy.data.materials[name]
    material.use_backface_culling = name != LEAF
    colour = material.node_tree.nodes.new('ShaderNodeVertexColor')
    colour.layer_name = 'Tone'
    material.node_tree.links.new(colour.outputs[0], material.node_tree.nodes['Principled BSDF'].inputs['Base Color'])

# Fine aggregate and bronze pitting. The web material uses local position
# for the same scales, so neither surface needs a baked texture.
for name, scale, relief in ((BRONZE, 89, .00074), (STONE, 210, .00084)):
    graph = bpy.data.materials[name].node_tree
    nodes = graph.nodes
    shader = nodes['Principled BSDF']
    bump = nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = .71
    bump.inputs['Distance'].default_value = relief
    surface = nodes.new('ShaderNodeNewGeometry')
    grit = nodes.new('ShaderNodeTexNoise')
    grit.inputs['Scale'].default_value = scale
    grit.inputs['Detail'].default_value = 2.5
    graph.links.new(surface.outputs['Position'], grit.inputs['Vector'])
    graph.links.new(grit.outputs['Fac'], bump.inputs['Height'])
    graph.links.new(bump.outputs['Normal'], shader.inputs['Normal'])
    if name == STONE:
        mineral = nodes.new('ShaderNodeValToRGB')
        mineral.color_ramp.elements[0].position = .23
        mineral.color_ramp.elements[0].color = (*f.rgb('404d54'), 1)
        mineral.color_ramp.elements[1].position = .77
        mineral.color_ramp.elements[1].color = (*f.rgb('949ba1'), 1)
        graph.links.new(grit.outputs['Fac'], mineral.inputs[0])
        graph.links.new(mineral.outputs[0], shader.inputs['Base Color'])
        mineral.location = (-340, 230)
    surface.location = (-990, -160)
    grit.location = (-735, -160)
    bump.location = (-310, -175)

# Save first and export the reopened source. Retain the previous editable copy.
asset = 'MY_KahKee'
path = f.ROOT / 'art' / (asset + '.blend')
(path.parent / 'exports').mkdir(exist_ok=True)
if path.exists():
    folder = f.ROOT / '.work' / 'my-backups'
    folder.mkdir(exist_ok=True, parents=True)
    copy2(path, folder / (str(time_ns()) + '.blend'))
for screen in bpy.data.screens:
    for area in screen.areas:
        for space in area.spaces:
            if space.type == 'FILE_BROWSER' and space.params:
                space.params.directory = b'//'
            if space.type == 'VIEW_3D':
                space.region_3d.view_location = (*base[:2], base[2] + 2.35)
                space.region_3d.view_distance = 6.4
                space.shading.color_type = 'VERTEX'
bpy.context.scene.render.filepath = '//'
bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)
bpy.ops.wm.open_mainfile(filepath=str(path), load_ui=False, use_scripts=False)
# Work only on the reopened copy. Keep the authored parts distinct in Blender.
for name in (BRONZE, STONE):
    graph = bpy.data.materials[name].node_tree
    sockets = graph.nodes['Principled BSDF'].inputs
    for plug in (['Normal', 'Base Color'] if name == STONE else ['Normal']):
        graph.links.remove(sockets[plug].links[0])
bronze = [ob for ob in bpy.data.collections['Bronze'].objects if ob.name != 'Footing']
bpy.ops.object.select_all(action='DESELECT')
for ob in bronze:
    ob.select_set(True)
bpy.context.view_layer.objects.active = bpy.data.objects['Jacket']
bpy.ops.object.join()
figure = bpy.context.view_layer.objects.active
figure.name = 'Effigy'
proxy = figure.copy()
proxy.data = figure.data.copy()
proxy.name = 'DistantBronze'
bpy.context.scene.collection.objects.link(proxy)
decimate = proxy.modifiers.new('Beyond the forecourt', 'DECIMATE')
decimate.ratio = .085
decimate.use_collapse_triangulate = True
distant(base)
f.export(asset)
