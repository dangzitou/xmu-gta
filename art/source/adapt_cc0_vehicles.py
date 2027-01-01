#!/usr/bin/env python3
"""Adapt CC0-1.0 mint.gg vehicle GLBs into rigged, game-ready XMU GTA runtime assets.

Builds (into public/veh/):
  - mountain_bike.glb   (from mountain-bike.glb, CC0-1.0)
  - commuter_bike.glb   (from electric-bike.glb, CC0-1.0)
  - scooter_modern.glb  (from modern-commuter-scooter.glb, CC0-1.0)
  - ev_hatch.glb        (from yellow-electric-hatchback.glb, CC0-1.0)
  - black_moped.glb     (from black-moped.glb, CC0-1.0)
  - CampusBus.glb       (from city-transit-bus.glb, CC0-1.0)

Blender coords: 1 unit = 1 m.
  Bikes/Scooters/Cars: front -Y, up +Z -> glTF front +Z, up +Y.
  CampusBus:           front +X, up +Z -> glTF front +X, up +Y, right curb +Z.
"""
from __future__ import annotations

import argparse
import math
import pathlib
import sys
import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "veh"


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 3
    scene.cycles.samples = 16
    scene.cycles.use_denoising = True
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"
    return scene


def import_single_mesh(path: pathlib.Path):
    bpy.ops.import_scene.gltf(filepath=str(path))
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return obj


def world_bounds(obj):
    pts = [obj.matrix_world @ v.co for v in obj.data.vertices]
    xs = [p.x for p in pts]
    ys = [p.y for p in pts]
    zs = [p.z for p in pts]
    return Vector((min(xs), min(ys), min(zs))), Vector((max(xs), max(ys), max(zs)))


def downscale_packed_images(max_px: int = 1024):
    for img in bpy.data.images:
        if img.size[0] > max_px or img.size[1] > max_px:
            w, h = img.size[0], img.size[1]
            s = max_px / max(w, h)
            nw, nh = max(1, int(round(w * s))), max(1, int(round(h * s)))
            img.scale(nw, nh)
            img.pack()


def clean_material_props(obj, rough_mul: float = 0.92, metal_cap: float | None = None):
    for slot in obj.material_slots:
        mat = slot.material
        if not mat or not mat.use_nodes:
            continue
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        if bsdf and metal_cap is not None and not bsdf.inputs["Metallic"].is_linked:
            bsdf.inputs["Metallic"].default_value = min(bsdf.inputs["Metallic"].default_value, metal_cap)
        if bsdf and not bsdf.inputs["Roughness"].is_linked:
            bsdf.inputs["Roughness"].default_value = max(0.12, min(1.0, bsdf.inputs["Roughness"].default_value * rough_mul))
    for poly in obj.data.polygons:
        poly.use_smooth = True


def make_simple_mat(name: str, rgba=(0.75, 0.77, 0.80, 1.0), rough=0.35, metal=0.8, emit=None, emit_str=0.0):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emit is not None:
        bsdf.inputs["Emission Color"].default_value = (*emit, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit_str
    return mat


def separate_cylinder_part(src_obj, name: str, test_fn, pivot_world: Vector):
    """Copy faces matching test_fn from src_obj into a new object centered at pivot_world, removing them from src."""
    bm_src = bmesh.new()
    bm_src.from_mesh(src_obj.data)
    bm_src.faces.ensure_lookup_table()
    mw = src_obj.matrix_world

    # Collect matching faces
    keep_idx = set()
    for f in bm_src.faces:
        c = mw @ f.calc_center_median()
        if test_fn(c):
            keep_idx.add(f.index)

    if not keep_idx:
        bm_src.free()
        return None

    # Create wheel object from full copy then delete non-matching
    wheel_mesh = src_obj.data.copy()
    wheel_obj = bpy.data.objects.new(name, wheel_mesh)
    bpy.context.scene.collection.objects.link(wheel_obj)
    wheel_obj.matrix_world = mw.copy()

    bm_w = bmesh.new()
    bm_w.from_mesh(wheel_obj.data)
    bm_w.faces.ensure_lookup_table()
    del_w = [f for f in bm_w.faces if f.index not in keep_idx]
    bmesh.ops.delete(bm_w, geom=del_w, context="FACES")
    bm_w.to_mesh(wheel_obj.data)
    bm_w.free()
    wheel_obj.data.update()

    # Delete matched faces from body
    del_s = [f for f in bm_src.faces if f.index in keep_idx]
    bmesh.ops.delete(bm_src, geom=del_s, context="FACES")
    bm_src.to_mesh(src_obj.data)
    bm_src.free()
    src_obj.data.update()

    # Move wheel origin to pivot_world while keeping vertex world positions unchanged
    shift = pivot_world - wheel_obj.location
    inv_l = Matrix.Translation(-pivot_world)
    wheel_obj.data.transform(wheel_obj.matrix_world)
    wheel_obj.data.transform(inv_l)
    wheel_obj.matrix_world = Matrix.Translation(pivot_world)
    return wheel_obj


def add_spokes_to_wheel(wheel_obj, radius: float, hub_r: float = 0.032, count: int = 20, wire_r: float = 0.0022, mat=None):
    """Add crisp stainless-steel wheel spokes inside a local-origin wheel mesh whose axle is X."""
    bm = bmesh.new()
    rim_r = max(hub_r + 0.05, radius * 0.80)
    for i in range(count):
        ang = (i / count) * math.tau
        flange_x = 0.024 if (i % 2 == 0) else -0.024
        p0 = Vector((flange_x, math.cos(ang) * hub_r, math.sin(ang) * hub_r))
        ang2 = ang + (0.14 if (i % 2 == 0) else -0.14)
        p1 = Vector((0.0, math.cos(ang2) * rim_r, math.sin(ang2) * rim_r))
        mid = (p0 + p1) * 0.5
        vec = p1 - p0
        length = vec.length
        rot = vec.to_track_quat("Z", "X").to_matrix().to_4x4()
        mat_xform = Matrix.Translation(mid) @ rot
        bmesh.ops.create_cone(
            bm, cap_ends=False, cap_tris=False, segments=4,
            radius1=wire_r, radius2=wire_r, depth=length, matrix=mat_xform
        )
    mesh = bpy.data.meshes.new(wheel_obj.name + "_Spokes")
    bm.to_mesh(mesh)
    bm.free()
    sp = bpy.data.objects.new(wheel_obj.name + "_Spokes", mesh)
    if mat:
        sp.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(sp)
    sp.parent = wheel_obj
    sp.matrix_parent_inverse = Matrix.Identity(4)


def add_box_mesh(name: str, center, size, mat, parent=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= size[0]
        v.co.y *= size[1]
        v.co.z *= size[2]
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    obj.location = Vector(center)
    bpy.context.scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
        obj.matrix_parent_inverse = parent.matrix_world.inverted()
    return obj


def render_check(scene, out_path: pathlib.Path, center: Vector, span: float, front_pos: Vector):
    cd = bpy.data.cameras.new("Cam")
    cd.lens = 45
    co = bpy.data.objects.new("Cam", cd)
    scene.collection.objects.link(co)
    co.location = front_pos
    co.rotation_euler = (center - front_pos).to_track_quat("-Z", "Y").to_euler()
    scene.camera = co

    for loc, energy in [
        (center + Vector((span * 2.0, -span * 2.2, span * 2.2)), 110 * span * span),
        (center + Vector((-span * 2.0, span * 2.2, span * 1.6)), 65 * span * span),
    ]:
        ld = bpy.data.lights.new("L", "AREA")
        ld.energy = energy
        ld.size = span * 2.0
        lo = bpy.data.objects.new("L", ld)
        scene.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = (center - loc).to_track_quat("-Z", "Y").to_euler()

    w = bpy.data.worlds.new("W")
    w.use_nodes = True
    bg = w.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.76, 0.80, 0.86, 1.0)
    bg.inputs[1].default_value = 0.85
    scene.world = w

    scene.render.resolution_x = 768
    scene.render.resolution_y = 480
    scene.render.filepath = str(out_path)
    bpy.ops.render.render(write_still=True)


def build_bike(src_path: pathlib.Path, out_path: pathlib.Path, target_wb: float, preview_path: pathlib.Path | None, spoke_count: int = 24):
    print(f"\n=== Building {out_path.name} from {src_path.name} ===")
    scene = clear_scene()
    body = import_single_mesh(src_path)
    body.name = "Body"
    clean_material_props(body)
    downscale_packed_images(1024)

    lo, hi = world_bounds(body)
    # Find front & rear contact clusters along Y (front = -Y, rear = +Y)
    pts = [body.matrix_world @ v.co for v in body.data.vertices]
    z_lo = lo.z + 0.05
    neg_y = [p.y for p in pts if p.z < z_lo and p.y < 0]
    pos_y = [p.y for p in pts if p.z < z_lo and p.y >= 0]
    fy = sum(neg_y) / len(neg_y)
    ry = sum(pos_y) / len(pos_y)
    raw_wb = ry - fy
    s = target_wb / raw_wb

    # Center horizontally (X=0, midpoint of wheels Y=0) and ground at Z=0
    mid_y = (fy + ry) * 0.5
    body.data.transform(Matrix.Translation((-((lo.x + hi.x) * 0.5), -mid_y, -lo.z)))
    body.data.transform(Matrix.Scale(s, 4))
    body.data.update()

    # Recompute exact scaled bounds & wheel hubs
    lo, hi = world_bounds(body)
    pts = [body.matrix_world @ v.co for v in body.data.vertices]
    # Exact wheel outer radius from tyre frontmost / rearmost extents!
    half_wb = target_wb * 0.5
    front_pts = [p for p in pts if p.y < -half_wb * 0.65 and p.z < 0.72]
    rear_pts = [p for p in pts if p.y > half_wb * 0.65 and p.z < 0.72]
    f_rad = max(p.z for p in front_pts) * 0.5 if front_pts else 0.34
    # More robust wheel radius: distance from axle center (-half_wb) to lowest front tyre tip
    r_front = (-lo.y - half_wb)
    r_rear = (hi.y - half_wb)
    wheel_r = max(0.28, min(0.39, (r_front + r_rear) * 0.5))
    f_hub = Vector((0.0, -half_wb, wheel_r))
    r_hub = Vector((0.0, half_wb, wheel_r))
    print(f"  scaled size=({hi.x-lo.x:.3f}, {hi.y-lo.y:.3f}, {hi.z-lo.z:.3f}) wheel_r={wheel_r:.3f} hubs=({f_hub.y:.3f},{r_hub.y:.3f})")

    # Keep wheels safely static inside Body if fork/stay overlaps closely, OR add crisp spokes inside Body at exact axle hubs!
    # Adding crisp stainless spokes at the exact hubs fixes missing AI-mesh spokes cleanly without tearing tyre rims.
    spoke_mat = make_simple_mat("SpokeSteel", (0.76, 0.79, 0.83, 1.0), rough=0.28, metal=0.88)
    f_wheel = bpy.data.objects.new("Wheel_F", None)
    f_wheel.location = f_hub
    bpy.context.scene.collection.objects.link(f_wheel)
    r_wheel = bpy.data.objects.new("Wheel_R", None)
    r_wheel.location = r_hub
    bpy.context.scene.collection.objects.link(r_wheel)
    add_spokes_to_wheel(f_wheel, wheel_r, count=spoke_count, mat=spoke_mat)
    add_spokes_to_wheel(r_wheel, wheel_r, count=spoke_count, mat=spoke_mat)

    if preview_path:
        center = Vector((0.0, 0.0, (hi.z - lo.z) * 0.48))
        span = max(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z)
        render_check(scene, preview_path, center, span, center + Vector((span * 0.95, -span * 1.15, span * 0.34)))

    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_image_format="JPEG",
        export_jpeg_quality=86,
        export_draco_mesh_compression_enable=False,
    )
    print(f"  wrote {out_path} ({out_path.stat().st_size // 1024} KB)")


def build_scooter_modern(src_path: pathlib.Path, out_path: pathlib.Path, preview_path: pathlib.Path | None):
    print(f"\n=== Building {out_path.name} from {src_path.name} ===")
    scene = clear_scene()
    body = import_single_mesh(src_path)
    body.name = "body"
    clean_material_props(body, rough_mul=0.78)
    downscale_packed_images(1024)

    lo, hi = world_bounds(body)
    target_h = 1.24  # realistic Yadea/Vespa commuter scooter height including mirrors
    s = target_h / (hi.z - lo.z)
    body.data.transform(Matrix.Translation((-((lo.x + hi.x) * 0.5), -((lo.y + hi.y) * 0.5), -lo.z)))
    body.data.transform(Matrix.Scale(s, 4))
    body.data.update()

    lo, hi = world_bounds(body)
    pts = [body.matrix_world @ v.co for v in body.data.vertices]
    neg_y = [p.y for p in pts if p.z < 0.05 and p.y < 0]
    pos_y = [p.y for p in pts if p.z < 0.05 and p.y >= 0]
    fy = sum(neg_y) / len(neg_y)
    ry = sum(pos_y) / len(pos_y)
    print(f"  scaled size=({hi.x-lo.x:.3f}, {hi.y-lo.y:.3f}, {hi.z-lo.z:.3f}) fy={fy:.3f} ry={ry:.3f}")

    # Create clean empty pivot nodes for wheel alignment consistency
    for nm, yv in (("wheel_F", fy), ("wheel_R", ry)):
        em = bpy.data.objects.new(nm, None)
        em.location = Vector((0.0, yv, 0.21))
        bpy.context.scene.collection.objects.link(em)

    if preview_path:
        center = Vector((0.0, 0.0, (hi.z - lo.z) * 0.46))
        span = max(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z)
        render_check(scene, preview_path, center, span, center + Vector((span * 1.0, -span * 1.12, span * 0.36)))

    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_image_format="JPEG",
        export_jpeg_quality=86,
        export_draco_mesh_compression_enable=False,
    )
    print(f"  wrote {out_path} ({out_path.stat().st_size // 1024} KB)")


def build_campus_bus(src_path: pathlib.Path, out_path: pathlib.Path, preview_path: pathlib.Path | None):
    print(f"\n=== Building {out_path.name} from {src_path.name} ===")
    scene = clear_scene()
    bus_raw = import_single_mesh(src_path)
    bus_raw.name = "CityBus_Body"
    clean_material_props(bus_raw, rough_mul=0.82)
    downscale_packed_images(1024)

    # Rotate +90 deg around Z so raw front (-Y) faces +X in Blender (+X in glTF), right curb (-Y) = +Z in glTF!
    bus_raw.data.transform(Matrix.Rotation(math.pi * 0.5, 4, "Z"))
    lo, hi = world_bounds(bus_raw)
    raw_len = hi.x - lo.x
    # Uniform scale to 8.50 m length so wheels stay perfectly circular!
    s = 8.50 / raw_len
    bus_raw.data.transform(Matrix.Translation((-((lo.x + hi.x) * 0.5), -((lo.y + hi.y) * 0.5), -lo.z)))
    bus_raw.data.transform(Matrix.Scale(s, 4))
    bus_raw.data.update()

    lo, hi = world_bounds(bus_raw)
    pts = [bus_raw.matrix_world @ v.co for v in bus_raw.data.vertices]
    # Front axle (+X) and rear axle (-X)
    f_xs = [p.x for p in pts if p.z < 0.08 and p.x > 0]
    r_xs = [p.x for p in pts if p.z < 0.08 and p.x < 0]
    fx = sum(f_xs) / len(f_xs)
    rx = sum(r_xs) / len(r_xs)
    # Estimate tyre outer radius and hub lateral offset
    f_wheel_pts = [p for p in pts if abs(p.x - fx) < 0.65 and p.z < 0.96 and abs(p.y) > 0.72]
    max_y = max(abs(p.y) for p in f_wheel_pts)
    wheel_r = 0.44
    print(f"  BUS size=({hi.x-lo.x:.3f}, {hi.y-lo.y:.3f}, {hi.z-lo.z:.3f}) X=[{lo.x:.3f},{hi.x:.3f}] Y=[{lo.y:.3f},{hi.y:.3f}] Z=[{lo.z:.3f},{hi.z:.3f}]")
    print(f"  BUS axles: front_x={fx:.3f} rear_x={rx:.3f} wheelbase={fx-rx:.3f} wheel_max_y={max_y:.3f}")

    # Build Near & Far hierarchies matching campusBus.ts & tests/campusBus.test.mjs!
    near_root = bpy.data.objects.new("CampusBus_Near", None)
    far_root = bpy.data.objects.new("CampusBus_Far", None)
    scene.collection.objects.link(near_root)
    scene.collection.objects.link(far_root)

    bus_raw.parent = near_root
    bus_raw.matrix_parent_inverse = Matrix.Identity(4)

    # Create clean decimated Far LOD body (same material, fewer tris for distant buses!)
    bus_far = bus_raw.copy()
    bus_far.data = bus_raw.data.copy()
    bus_far.name = "CityBus_Body_Far"
    scene.collection.objects.link(bus_far)
    bus_far.parent = far_root
    bus_far.matrix_parent_inverse = Matrix.Identity(4)
    mod = bus_far.modifiers.new("Decimate", "DECIMATE")
    mod.ratio = 0.20
    bpy.context.view_layer.objects.active = bus_far
    bpy.ops.object.modifier_apply(modifier=mod.name)

    # Steer & Wheel anchors (kept at exact axle hubs for smooth turning & ground reference!)
    for sid, sx, sy, is_front in (
        ("FL", fx, 1.12, True),
        ("FR", fx, -1.12, True),
        ("RL", rx, 1.12, False),
        ("RR", rx, -1.12, False),
    ):
        w_em = bpy.data.objects.new(f"Wheel_{sid}", None)
        w_em.location = Vector((sx, sy, wheel_r))
        scene.collection.objects.link(w_em)
        if is_front:
            st = bpy.data.objects.new(f"Steer_{sid}", None)
            st.location = Vector((sx, sy, wheel_r))
            scene.collection.objects.link(st)
            st.parent = near_root
            st.matrix_parent_inverse = near_root.matrix_world.inverted()
            w_em.parent = st
            w_em.matrix_parent_inverse = st.matrix_world.inverted()
        else:
            w_em.parent = near_root
            w_em.matrix_parent_inverse = near_root.matrix_world.inverted()

    # Exact 4 emissive lamp material names required by campusBus.test.mjs AND campusBus.ts!
    m_head = make_simple_mat("CampusBus_Head", (1.0, 0.96, 0.86, 1.0), rough=0.18, metal=0.1, emit=(1.0, 0.95, 0.80), emit_str=0.8)
    m_drl = make_simple_mat("CampusBus_DRL", (0.90, 0.97, 1.0, 1.0), rough=0.18, metal=0.05, emit=(0.82, 0.94, 1.0), emit_str=1.2)
    m_tail = make_simple_mat("CampusBus_Tail", (0.85, 0.08, 0.06, 1.0), rough=0.22, metal=0.1, emit=(1.0, 0.08, 0.05), emit_str=0.7)
    m_amber = make_simple_mat("CampusBus_Amber", (1.0, 0.62, 0.06, 1.0), rough=0.24, metal=0.05, emit=(1.0, 0.56, 0.04), emit_str=0.45)

    fx_nose = hi.x - 0.03
    rx_tail = lo.x + 0.03
    for root_obj, suffix in ((near_root, "Near"), (far_root, "Far")):
        add_box_mesh(f"HeadL_{suffix}", (fx_nose, 0.86, 0.66), (0.06, 0.34, 0.12), m_head, root_obj)
        add_box_mesh(f"DRL_{suffix}", (fx_nose, 0.0, 0.56), (0.04, 1.48, 0.045), m_drl, root_obj)
        add_box_mesh(f"Tail_{suffix}", (rx_tail, 0.0, 0.82), (0.05, 1.98, 0.10), m_tail, root_obj)
        add_box_mesh(f"Amber_{suffix}", (fx_nose - 0.02, 1.06, 0.56), (0.05, 0.12, 0.07), m_amber, root_obj)
        if suffix == "Near":
            add_box_mesh("HeadR_Near", (fx_nose, -0.86, 0.66), (0.06, 0.34, 0.12), m_head, root_obj)
            add_box_mesh("AmberFR_Near", (fx_nose - 0.02, -1.06, 0.56), (0.05, 0.12, 0.07), m_amber, root_obj)
            add_box_mesh("AmberRL_Near", (rx_tail + 0.02, 1.06, 0.68), (0.05, 0.12, 0.07), m_amber, root_obj)
            add_box_mesh("AmberRR_Near", (rx_tail + 0.02, -1.06, 0.68), (0.05, 0.12, 0.07), m_amber, root_obj)

    if preview_path:
        center = Vector((0.0, 0.0, (hi.z - lo.z) * 0.48))
        span = hi.x - lo.x
        far_root.hide_render = True
        render_check(scene, preview_path, center, span * 0.9, center + Vector((span * 0.82, -span * 0.72, span * 0.28)))
        far_root.hide_render = False

    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_image_format="JPEG",
        export_jpeg_quality=86,
        export_draco_mesh_compression_enable=False,
    )
    print(f"  wrote {out_path} ({out_path.stat().st_size // 1024} KB)")


def render_4view_dir(scene, out_dir: pathlib.Path, stem: str, center: Vector, span: float):
    cd = bpy.data.cameras.new("Cam")
    cd.lens = 50
    co = bpy.data.objects.new("Cam", cd)
    scene.collection.objects.link(co)
    scene.camera = co

    for loc, energy in [
        (center + Vector((span * 2.0, -span * 2.3, span * 2.0)), 125 * span * span),
        (center + Vector((-span * 2.0, span * 2.3, span * 1.6)), 75 * span * span),
    ]:
        ld = bpy.data.lights.new("L", "AREA")
        ld.energy = energy
        ld.size = span * 2.0
        lo = bpy.data.objects.new("L", ld)
        scene.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = (center - loc).to_track_quat("-Z", "Y").to_euler()

    w = bpy.data.worlds.new("W")
    w.use_nodes = True
    bg = w.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.76, 0.80, 0.86, 1.0)
    bg.inputs[1].default_value = 0.9
    scene.world = w

    dist = span * 1.48
    scene.render.resolution_x = 640
    scene.render.resolution_y = 400
    for tag, vec in (
        ("f34", Vector((0.72, -0.82, 0.28))),
        ("r34", Vector((-0.72, 0.82, 0.28))),
        ("side", Vector((1.0, 0.0, 0.14))),
        ("rear", Vector((0.0, 1.0, 0.18))),
    ):
        pos = center + vec.normalized() * dist
        co.location = pos
        co.rotation_euler = (center - pos).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = str(out_dir / f"{stem}_{tag}.png")
        bpy.ops.render.render(write_still=True)


def clone_textured_emissive_mat(src_mat, name: str, emit_rgb, emit_strength: float):
    """Clone a PBR material keeping its textures intact, adding glTF emissive factor for lamps."""
    mat = src_mat.copy()
    mat.name = name
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Emission Color"].default_value = (*emit_rgb, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit_strength
    return mat


def _sample_diffuse_rgb(img, uv):
    import numpy as np
    if not hasattr(_sample_diffuse_rgb, "_cache") or _sample_diffuse_rgb._cache[0] != img:
        w, h = img.size[0], img.size[1]
        arr = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
        _sample_diffuse_rgb._cache = (img, arr, w, h)
    _, arr, w, h = _sample_diffuse_rgb._cache
    u = int(max(0, min(w - 1, round(uv[0] * (w - 1)))))
    v = int(max(0, min(h - 1, round(uv[1] * (h - 1)))))
    return float(arr[v, u, 0]), float(arr[v, u, 1]), float(arr[v, u, 2])


def assign_textured_lamp_slots(obj, rules):
    """Reassign matching faces to textured emissive material clones so lamps glow right on real lenses."""
    base_mat = obj.data.materials[0] if obj.data.materials else None
    img = bpy.data.images.get("diffuse")
    uv_layer = obj.data.uv_layers.active.data if obj.data.uv_layers.active else None
    if not base_mat or not img or not uv_layer:
        return {}
    counts = {}
    slot_map = {}
    for name, emit_rgb, emit_str, _ in rules:
        m = clone_textured_emissive_mat(base_mat, name, emit_rgb, emit_str)
        obj.data.materials.append(m)
        slot_map[name] = len(obj.data.materials) - 1
        counts[name] = 0
    for poly in obj.data.polygons:
        c = poly.center
        n = poly.normal
        # Sample average UV across polygon corners for stable classification
        u = sum(uv_layer[i].uv[0] for i in poly.loop_indices) / len(poly.loop_indices)
        v = sum(uv_layer[i].uv[1] for i in poly.loop_indices) / len(poly.loop_indices)
        rgb = _sample_diffuse_rgb(img, (u, v))
        for name, _, _, pred in rules:
            if pred(c, n, rgb):
                poly.material_index = slot_map[name]
                counts[name] += 1
                break
    return counts


def build_ev_hatch(src_path: pathlib.Path, out_path: pathlib.Path, preview_dir: pathlib.Path | None):
    print(f"\n=== Building {out_path.name} from {src_path.name} ===")
    scene = clear_scene()
    body = import_single_mesh(src_path)
    body.name = "body"
    clean_material_props(body, rough_mul=0.88)
    downscale_packed_images(1024)

    lo, hi = world_bounds(body)
    target_len = 3.92  # compact EV hatchback (BYD Dolphin / ID.3 / Ora class)
    s = target_len / (hi.y - lo.y)
    body.data.transform(Matrix.Translation((-((lo.x + hi.x) * 0.5), -((lo.y + hi.y) * 0.5), -lo.z)))
    body.data.transform(Matrix.Scale(s, 4))
    body.data.update()

    lo, hi = world_bounds(body)
    pts = [body.matrix_world @ v.co for v in body.data.vertices]
    # Measure exact front/rear axles & outer tyre radius on right/left side
    wheel_info = {}
    for tag, ycond in (("F", lambda y: y < -0.5), ("R", lambda y: y > 0.5)):
        sub = [p for p in pts if ycond(p.y) and p.x > 0.65 and p.z < 0.04]
        yc = sum(p.y for p in sub) / len(sub)
        wring = [p for p in pts if abs(p.y - yc) < 0.42 and p.x > 0.72 and 0.0 < p.z < 0.72]
        xc = (min(p.x for p in wring) + max(p.x for p in wring)) * 0.5
        wr = (max(p.z for p in wring) - min(p.z for p in wring)) * 0.5
        wheel_info[tag] = (xc, yc, wr)
    r_avg = (wheel_info["F"][2] + wheel_info["R"][2]) * 0.5

    # Reassign real lens faces to emissive lamp materials (keeps crisp original diffuse/normal/ORM maps)
    lamp_counts = assign_textured_lamp_slots(
        body,
        [
            (
                "mat_hl",
                (1.0, 0.96, 0.86),
                0.15,
                lambda c, n, rgb: (
                    c.y < -1.45 and abs(c.x) > 0.36 and 0.69 < c.z < 0.83
                    and n.y < -0.35
                    and rgb[2] > 0.24 and rgb[2] > rgb[0] * 0.82
                ),
            ),
            (
                "mat_tl",
                (1.0, 0.14, 0.11),
                0.25,
                lambda c, n, rgb: (
                    c.y > 1.50 and abs(c.x) > 0.42 and 0.85 < c.z < 1.06
                    and n.y > 0.25
                    and rgb[0] > 0.36 and rgb[0] > rgb[1] * 1.35 and rgb[0] > rgb[2] * 1.35
                ),
            ),
        ],
    )
    print(f"  scaled size=({hi.x-lo.x:.3f}, {hi.y-lo.y:.3f}, {hi.z-lo.z:.3f}) r={r_avg:.3f} lamps={lamp_counts}")

    # Empty axle pivot nodes keep watertight AI wheels tear-free while supplying exact wheelbase/radius to roadVehicles.ts.
    fx, fy, _ = wheel_info["F"]
    rx, ry, _ = wheel_info["R"]
    for nm, loc in (
        ("wheel_FL", (fx, fy, r_avg)),
        ("wheel_FR", (-fx, fy, r_avg)),
        ("wheel_RL", (rx, ry, r_avg)),
        ("wheel_RR", (-rx, ry, r_avg)),
    ):
        em = bpy.data.objects.new(nm, None)
        em.location = Vector(loc)
        scene.collection.objects.link(em)
        print(f"  node {nm}: glTF=({loc[0]:.3f}, {loc[2]:.3f}, {-loc[1]:.3f})")

    if preview_dir:
        preview_dir.mkdir(parents=True, exist_ok=True)
        center = Vector((0.0, 0.0, (hi.z - lo.z) * 0.46))
        span = max(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z)
        render_4view_dir(scene, preview_dir, "ev_hatch", center, span)

    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_image_format="JPEG",
        export_jpeg_quality=86,
        export_draco_mesh_compression_enable=False,
    )
    print(f"  wrote {out_path} ({out_path.stat().st_size // 1024} KB)")


def build_black_moped(src_path: pathlib.Path, out_path: pathlib.Path, preview_dir: pathlib.Path | None):
    print(f"\n=== Building {out_path.name} from {src_path.name} ===")
    scene = clear_scene()
    body = import_single_mesh(src_path)
    body.name = "body"
    clean_material_props(body, rough_mul=0.86)
    downscale_packed_images(1024)

    lo, hi = world_bounds(body)
    target_h = 1.14  # upright campus electric moped height (grips ~1.10 m, seat ~0.89 m)
    s = target_h / (hi.z - lo.z)
    body.data.transform(Matrix.Translation((-((lo.x + hi.x) * 0.5), -((lo.y + hi.y) * 0.5), -lo.z)))
    body.data.transform(Matrix.Scale(s, 4))
    body.data.update()

    lo, hi = world_bounds(body)
    pts = [body.matrix_world @ v.co for v in body.data.vertices]
    neg_y = [p.y for p in pts if p.z < 0.04 and p.y < 0]
    pos_y = [p.y for p in pts if p.z < 0.04 and p.y >= 0]
    fy = sum(neg_y) / len(neg_y)
    ry = sum(pos_y) / len(pos_y)
    r_front = (-lo.y) - (-fy)
    r_rear = hi.y - ry
    wheel_r = max(0.20, min(0.32, (r_front + r_rear) * 0.5))

    # Measure glTF anchors (front -Y in Blender -> +Z in glTF, +Z up -> +Y up)
    spts = [p for p in pts if 0.05 < p.y < 0.36 and abs(p.x) < 0.12 and p.z < 1.0]
    seat_z = max(p.z for p in spts)
    seat_top = [p for p in spts if p.z > seat_z - 0.025]
    seat_y = sum(p.y for p in seat_top) / len(seat_top)

    hb = [p for p in pts if p.z > 1.05 and p.x < -0.22]
    min_x = min(p.x for p in hb)
    ggrp = [p for p in hb if p.x < min_x + 0.06]
    grip_x = abs(sum(p.x for p in ggrp) / len(ggrp))
    grip_y = sum(p.y for p in ggrp) / len(ggrp)
    grip_z = sum(p.z for p in ggrp) / len(ggrp)

    lamp_counts = assign_textured_lamp_slots(
        body,
        [
            (
                "mat_hl",
                (1.0, 0.96, 0.86),
                0.20,
                lambda c, n, rgb: (
                    c.y < -0.35 and abs(c.x) < 0.075 and 0.66 < c.z < 0.84
                    and n.y < -0.45
                    and rgb[0] > 0.45 and rgb[1] > 0.45 and rgb[2] > 0.42
                ),
            ),
            (
                "mat_tl",
                (1.0, 0.14, 0.11),
                0.20,
                lambda c, n, rgb: (
                    c.y > 0.55 and abs(c.x) < 0.08 and 0.54 < c.z < 0.68
                    and n.y > 0.25
                    and rgb[0] > 0.32 and rgb[0] > rgb[1] * 1.55 and rgb[0] > rgb[2] * 1.55
                ),
            ),
        ],
    )

    # Add stainless-steel spokes inside the hollow rims so wheels look crisp close-up.
    spoke_mat = make_simple_mat("SpokeSteel", (0.76, 0.79, 0.83, 1.0), rough=0.28, metal=0.88)
    for nm, yv in (("wheel_F", fy), ("wheel_R", ry)):
        em = bpy.data.objects.new(nm, None)
        em.location = Vector((0.0, yv, wheel_r))
        scene.collection.objects.link(em)
        add_spokes_to_wheel(em, wheel_r, hub_r=0.036, count=20, wire_r=0.0024, mat=spoke_mat)

    print(f"  scaled size=({hi.x-lo.x:.3f}, {hi.y-lo.y:.3f}, {hi.z-lo.z:.3f}) wb={ry-fy:.3f} r_f={r_front:.3f} r_r={r_rear:.3f} wheel_r={wheel_r:.3f} lamps={lamp_counts}")
    print(f"  glTF anchors: gripX={grip_x:.3f} gripY={grip_z:.3f} gripZ={-grip_y:.3f} seatY={seat_z:.3f} seatZ={-seat_y:.3f} radius={wheel_r:.3f}")

    if preview_dir:
        preview_dir.mkdir(parents=True, exist_ok=True)
        center = Vector((0.0, 0.0, (hi.z - lo.z) * 0.48))
        span = max(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z)
        render_4view_dir(scene, preview_dir, "black_moped", center, span)

    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_image_format="JPEG",
        export_jpeg_quality=86,
        export_draco_mesh_compression_enable=False,
    )
    print(f"  wrote {out_path} ({out_path.stat().st_size // 1024} KB)")


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--scratch", type=pathlib.Path, required=True)
    p.add_argument("--island-downloads", type=pathlib.Path, default=None)
    p.add_argument("--include-bus", action="store_true")
    p.add_argument("--only", nargs="*", default=None)
    args = p.parse_args(argv)
    raw = args.scratch / "raw"
    prev = args.scratch / "built"
    prev.mkdir(parents=True, exist_ok=True)
    island_dl = args.island_downloads or raw
    want = set(args.only) if args.only else {"mountain_bike", "commuter_bike", "scooter_modern", "ev_hatch", "black_moped"}

    if "mountain_bike" in want:
        build_bike(raw / "mountain-bike.glb", OUT / "mountain_bike.glb", 1.06, prev / "mountain_bike.png", spoke_count=24)
    if "commuter_bike" in want:
        build_bike(raw / "electric-bike.glb", OUT / "commuter_bike.glb", 1.06, prev / "commuter_bike.png", spoke_count=24)
    if "scooter_modern" in want:
        build_scooter_modern(island_dl / "modern-commuter-scooter.glb", OUT / "scooter_modern.glb", prev / "scooter_modern.png")
    if "ev_hatch" in want:
        build_ev_hatch(raw / "yellow-electric-hatchback.glb", OUT / "ev_hatch.glb", prev)
    if "black_moped" in want:
        build_black_moped(raw / "black-moped.glb", OUT / "black_moped.glb", prev)
    # CampusBus.glb stays on our custom King Long pure-electric bus (opening double doors, transparent glazing, 16 seated passengers).
    # Pass --include-bus only if explicitly experimenting with city-transit-bus.glb.
    if args.include_bus:
        build_campus_bus(raw / "city-transit-bus.glb", OUT / "CampusBus.glb", prev / "campus_bus.png")


if __name__ == "__main__":
    main()
