"""Lingyun 3, Sepang. U runs along the lake front, V into the hall, H up.
The survey fixes the outer slab. Setbacks, heights and bays are estimates
from the campus panorama and the southeast view (see refs/来源.md).
"""
import json
from math import atan2, cos, hypot, pi, sin
from random import Random

import bpy

from fabricate import Batch, ROOT, local
from sepang import (BRICK, CUT, GLASS, LEAF, LIGHT, METAL, PLASTER, ROOF,
                    SLAT, STONE, SOUTH, labels, put)

BAY = 3.2


def footprint():
    sites = json.loads((ROOT / 'tools/terrain/sites.json').read_text(encoding='utf8'))
    hall = next(p for p in sites['26']['features'] if p['osm'] == 'way/1079496598')
    assert hall['name'] == 'LY3' and hall['floors'] == 2
    # The archived order is NW, NE, SE, SW. Average opposite edges to
    # absorb the 10 cm survey rounding, then fit a single orthogonal frame.
    points = hall['points']
    n, e = (sum(row) / 4 for row in zip(*points))
    a, b, c, d = points
    def span(p, q, r, s):
        return [(j - i + l - k) / 2 for i, j, k, l in zip(p, q, r, s)]
    dn, de = span(a, b, d, c)
    vn, ve = span(d, a, c, b)
    yaw = round((atan2(dn, de) + atan2(-ve, vn)) / 2, 8)
    return round(n, 3), round(e, 3), yaw, round(hypot(dn, de), 2), round(hypot(vn, ve), 2)


def panes(height, ground):
    m = Batch()
    for i in range(-6, 7):
        bottom = .02 if ground and abs(i) <= 1 else .58
        left, right = (i - .5) * BAY, (i + .5) * BAY
        m.panel(GLASS, [(left, -.1, bottom), (right, -.1, bottom),
                        (right, -.1, height - .66), (left, -.1, height - .66)])
    return m


def shopfront(height, ground):
    """Four linked glazed elevations per floor. Each frame backs onto brick."""
    m = Batch()
    pitch, cap = BAY, height - .66
    # Continuous transoms and sills avoid paired hidden ends at every bay.
    m.box(METAL, 0, -.14, cap - .82, 13 * pitch, .14, .075)
    if ground:
        for side in [-1, 1]:
            m.box(CUT, side * 4 * pitch, -.11, .58, 5 * pitch, .27, .13)
        m.box(METAL, 0, -.14, .11, 3 * pitch, .14, .19)
    else:
        m.box(CUT, 0, -.11, .58, 13 * pitch, .27, .13)
    for i in range(-6, 7):
        u = i * pitch
        entrance = ground and abs(i) <= 1
        # The mullions have three exposed faces and return into the pane.
        for dx in [u - pitch / 2, u]:
            m.add(METAL, [(dx + a, v, z) for z in [0, cap] for a, v in
                          [(-.046, -.085), (-.046, -.19), (.046, -.19), (.046, -.085)]],
                  [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6)])
        if entrance:
            for side in [-1, 1]:
                m.box(STONE, u + side * .15, -.245, 1.15, .045, .09, .82)
    for j in [-13, -9, -5, -3, 3, 5, 9, 13]:
        m.box(PLASTER, j * pitch/2, -.16, height / 2, .32, .38, height)
    m.box(PLASTER, 0, -.16, height - .39, 13 * pitch, .38, .55)
    return m


def vent():
    m = Batch()
    m.box(METAL, 0, -.09, 0, 1.18, .2, 2.37)
    for i in range(8):
        m.box(SLAT, 0, -.22, (i - 3.5)*.28, 1.26, .16, .13)
    return m


def shell(m, place, u, front, rear, h, height):
    """Recessed lake frontage, brick stair towers and shaded side galleries."""
    mid, depth = (front + rear) / 2, rear - front
    m.box(BRICK, 0, mid, h + height / 2, 2 * u, depth, height)
    def elevation(a, b, angle):
        storey = 'Entry' if h == 0 else 'Windows'
        place(storey, lambda: shopfront(height, h == 0), a, b, h, angle)
        place('Panes' + storey, lambda: panes(height, h == 0), a, b, h, angle)
        m.tr = local((a, b, h), angle)

    for face, turn in [(front, 0), (rear, pi)]:
        elevation(0, face, turn)
        for side in [-1, 1]:
            m.box(PLASTER, side * (u - .16), -.13, height / 2, .34, .36, height)
            place('Vent', vent, side * (u - 1.38), face, h + height/2, turn)
            m.box(STONE, side*u*.70, -.03, .19, u*.6, .18, .36)
    for side in [-1, 1]:
        turn = side * pi/2
        elevation(side * u, mid, turn)
        for end in [-1, 1]:
            m.box(PLASTER, end * (depth / 2 - .18), -.11, height / 2, .35, .32, height)
            if h == 0:
                place('Vent', vent, side * u, mid + end*(depth/2 - 2.42), height/2, turn)
            m.box(STONE, end * depth*.35, -.03, .19, depth*.3, .18, .36)
    m.tr = None
    m.box(CUT, 0, mid, h + height - .13, 2*u + .64, depth + .63, .25)


def crown(m, w, d, h, mid):
    """Four sloping tile pans around a raised, screened plant well."""
    m.tr = local((0, mid, 0))
    m.box(PLASTER, 0, 0, h - .18, 2*w, 2*d, .36)
    m.box(METAL, 0, 0, h + .04, 2*w - .23, 2*d - .23, .13)
    run, rise = min(w, d) - 7.25, 5.65
    h += 1.28
    top = h + rise
    def ring(x, y, z):
        return [(i*x, j*y, z) for i, j in [(-1, -1), (1, -1), (1, 1), (-1, 1)]]
    outside = ring(w - 2, d - 2, h)
    inside = ring(w - run, d - run, top)
    m.add(ROOF, outside + inside, [(i, (i+1)%4, (i+1)%4 + 4, i+4) for i in range(4)])
    m.box(SLAT, 0, 0, h - .11, 2*w - 4.1, 2*d - 4.1, .22)
    for start, end in zip(outside, inside):
        m.tube(ROOF, start, end, .23, n=8)
        m.tube(ROOF, start, (start[0]*1.025, start[1]*1.025, h + .54), .23, .09, n=8)
    # The narrow, sloping strip below the red roof wraps all four sides.
    for i, (a, b) in enumerate([(w, d), (d, w)] * 2):
        m.tr = local((0, mid, 0), i*pi/2)
        m.panel(GLASS, [(-a, -b, h - 1.2), (a, -b, h - 1.2),
                        (a - 2.35, 2.35 - b, h - .14), (2.35 - a, 2.35 - b, h - .14)])
        for j in range(-11, 12):
            # A standing seam with the two returns set into the glazing.
            seam = [(j*(a - dy)/11 + dx, dy - b, z + dz)
                    for dy, z in [(0, h - 1.2), (2.35, h - .14)]
                    for dx, dz in [(-.08, -.015), (0, .105), (.08, -.015)]]
            m.add(STONE, seam, [(0, 1, 4, 3), (1, 2, 5, 4)])
        m.box(ROOF, 0, 2 - b, h, 2*a - 4, .28, .26)
        # Raised seams follow the pitch and stop at the hips. The paired
        # facets embed in the tile pan so no underside or end caps are needed.
        n = int((a - 2)/.42)
        for j in range(-n+1, n):
            u = (a - 2)*j/n
            extent = min(run - 2, a - 2 - abs(u))
            ridge = [(u + dx, 2 - b + dy, h + dy*rise/(run - 2) + dz)
                     for dy in [0, extent]
                     for dx, dz in [(-.091, -.018), (0, .069), (.091, -.018)]]
            m.add(ROOF, ridge, [(0, 1, 4, 3), (1, 2, 5, 4)], smooth=True)
        # Small roof lights high on the exposed pans.
        for j in range(-5, 6, 2):
            u = (a - 8) * j / 6
            y = 5.4 - b
            z = h + 3.4*rise/(run - 2)
            m.box(METAL, u, y, z, 1.55, 1.92, .23, (atan2(rise, run - 2), 0, 0))
            m.box(GLASS, u, y - .05, z + .12, 1.25, 1.62, .07, (atan2(rise, run - 2), 0, 0))
        a -= run
        b -= run
        m.box(PLASTER, 0, -b, top + .45, 2*a + .28, .31, 1.06)
        m.box(CUT, 0, -b, top + 1, 2*a + .38, .43, .14)
    m.tr = local((0, mid, 0))
    m.box(STONE, 0, 0, top, 2*(w - run), 2*(d - run), .25)
    for i in [-1, 0, 1]:
        m.box(METAL, i*4.3, 0, top + .82, 3.85, 8, 1.46)
        for j in range(4):
            m.box(STONE, i*4.3, j*2 - 3, top + 1.56, 3.88, 1.88, .14)
    m.tr = None


def rail(m, length, v):
    """Open rail above a solid, continuous upstand."""
    m.box(METAL, 0, v, 1.11, length, .074, .074)
    n = round(length/3.4)
    for i in range(n + 1):
        m.box(METAL, (length - .1)*(i/n - .5), v, .89, .06, .06, .48)


def roof_garden(m, plants, length, rng):
    """Sweep a continuous irregular crown over the planter rim."""
    m.box(PLASTER, 0, 0, .31, length, .84, .62)
    m.box(CUT, 0, 0, .62, length + .08, .94, .12)
    rail(m, length, .29)
    # Only foliage has vertex tint. Keeping it separate avoids a white
    # colour attribute on every roof, stone and window vertex.
    plants.tr = m.tr
    points, faces, tone = [], [], []
    count = round(length / 1.02)
    for i in range(count + 1):
        u = (length - .25) * (i/count - .5)
        high, drip = rng.uniform(1, 1.47), rng.uniform(.27, .72)
        points.extend([(u, -.55, drip), (u, -.66, high*.79), (u, -.11, high),
                       (u, .44, high*.84), (u, .37, .61)])
        tone.extend([.25, rng.uniform(.41, .8), rng.uniform(.76, 1), .6, .33])
        if i:
            for j in range(4):
                a = 5*(i - 1) + j
                faces.append((a, a+5, a+6, a+1))
    end = 5*count
    faces.extend([tuple(range(5)), tuple(range(end+4, end-1, -1))])
    plants.add(LEAF, points, faces, color=tone, smooth=True)
    # Short sprays feather the silhouette below the lip of the trough.
    for i in range(1, count, 2):
        u = points[5*i][0]
        spread = rng.uniform(.21, .52)
        plants.add(LEAF, [(u - spread, -.58, .75), (u, -.79, .61), (u + spread, -.56, .85),
                     (u, -.66, rng.uniform(.09, .47)), (u - .08, -.51, 1.13)],
              [(0, 3, 1), (1, 3, 2), (0, 1, 4), (1, 2, 4)],
              color=[.52, .76, .85, .28, 1.])


def dining_hall(base):
    x, z, yaw, width, depth = footprint()
    w, d = width/2, depth/2
    deck, soffit = base + .04, 4.42
    south, north, side = -d + 7.3, d - 3.65, w - 4.55
    walls = [[0, round((south+north)/2, 4), round(2*side + .7, 4), round(north - south + .7, 4)]]
    def place(key, make, u=0, v=0, h=0, turn=0):
        n = x + u*sin(yaw) + v*cos(yaw)
        e = z + u*cos(yaw) - v*sin(yaw)
        # Shared prototype keys also include the dormitories' 4 m 'Gallery'.
        return put('Dining' + key, make, 'LY3', n, e, deck + h, SOUTH + yaw + turn)

    frame = Batch()
    frame.box(STONE, 0, 0, -.55, width, depth, 1.1)
    shell(frame, place, side, south, north, 0, soffit)
    frame.box(PLASTER, 0, 0, soffit + .21, width - .34, depth - .34, .42)
    frame.box(CUT, 0, 0, soffit + .45, width - .25, depth - .25, .09)
    # Face the arrival plaque straight out from the broad front beam.
    frame.box(PLASTER, 0, .42 - d, 3.87, width - .35, .54, 1.12)
    frame.box(CUT, 0, .36 - d, 3.32, width - .32, .56, .12)
    for s in [-1, 1]:
        frame.box(CUT, s*15.44, .16 - d, 4.27, 23.85, .083, .09)
        frame.box(STONE, s*15.44, .16 - d, 3.48, 23.85, .083, .055)
    frame.box(PLASTER, 0, d - .43, 4.21, width - .4, .44, .52)
    plate = .115 - d
    labels.append(['LY3', round(x + plate*cos(yaw), 4), round(z - plate*sin(yaw), 4), deck + 3.68])
    # Flush pale granite inlays across the threshold.
    for v in [south - .64, south - 1.04, -d + .28]:
        frame.box(CUT, 0, v, -.002, width - .27, .18, .007)
    for s in [-1, 1]:
        frame.box(PLASTER, s*(w - .45), 0, 4.23, .5, depth - 1, .47)
        # Frame the row of glass doors with deeper brick returns.
        frame.box(BRICK, s*5.2, south - .04, 2.2, .58, .57, 4.4)
        frame.box(CUT, s*5.2, south - .07, 3.84, .69, .56, .33)
    # Recessed ceiling strips lead from the outer colonnade to the doors.
    for u in [-6.64, 0, 6.64]:
        frame.box(SLAT, u, -d + 3.9, 4.39, .33, 6.7, .13)
        for s in [-1, 1]:
            frame.box(LIGHT, u + s*.106, -d + 3.9, 4.32, .05, 6.56, .036)

    def pier():
        m = Batch()
        m.box(STONE, 0, 0, .19, .86, .86, .4)
        m.box(CUT, 0, 0, .43, .82, .82, .13)
        m.box(PLASTER, 0, 0, 2.35, .65, .65, 3.95)
        m.box(CUT, 0, 0, 4.14, .82, .82, .22)
        m.box(PLASTER, 0, 0, 4.34, 1.03, 1.03, .21)
        return m

    def lamp():
        m = Batch()
        m.box(METAL, 0, 0, -.055, .68, .5, .13)
        m.box(LIGHT, 0, 0, -.14, .59, .41, .09)
        return m

    # Spaced bays leave the four ground-floor galleries connected at the corners.
    def post(u, v):
        place('Pier', pier, u, v)
        walls.append([round(u, 4), round(v, 4), .86, .86])

    for s in [-1, 1]:
        for j in range(-7, 8, 2):
            post(3.32*j, s*(d - .96))
        for j in range(-4, 5):
            post(s*(w - 1.08), 7.48*j)
        for j in range(-3, 4):
            place('Lamp', lamp, 6.64*j, s*(d - (4.64 if s < 0 else 1.94)), soffit)
            place('Lamp', lamp, s*(w - 2.86), 7.48*j, soffit)

    # A second row catches the outer beam and the edge of the forecourt.
    for j in range(-3, 4):
        place('Lamp', lamp, 6.64*j, -d + 1.23, soffit)

    # Static structure shares a single material batch. Keep the repeated
    # glass fronts, piers, vents and ceiling fittings individually linked.
    terrace, eaves = soffit + .495, 10.64
    face = south + 7.4
    shell(frame, place, side, face, north, terrace, eaves - terrace - .36)
    # Set the main roof back from the lake, with a lower garden canopy in front.
    roof_y = (face + north) / 2
    frame.box(PLASTER, 0, face - 4.46, 8.27, width - 4.25, 9.85, .34)
    frame.box(STONE, 0, face - 4.46, 8.48, width - 4.15, 9.88, .095)
    for j in range(-4, 5):
        frame.box(PLASTER, j*6.05, face - 8.44, 6.55, .46, .46, 3.34)
        frame.box(SLAT, j*6.05, face - 4.45, 8.05, .3, 9.68, .22)
        if abs(j) < 4:
            frame.box(PLASTER, j*6.05, face - 2, 9.34, .58, .58, 2.48)
    for s in [-1, 1]:
        for j in range(-3, 4):
            frame.box(PLASTER, s*(w - 2.25), roof_y + j*7.23, 7.6, .48, .48, 5.48)
        frame.box(PLASTER, 0, s*(d - .48), terrace + .35, width - .74, .26, .75)
        frame.tr = local((0, 0, terrace))
        rail(frame, width - .95, s*(d - .48))
        frame.tr = None
    plants = Batch()
    rng = Random(1079496598)
    for s in [-1, 1]:
        frame.tr = local((s*(w - .74), 0, terrace), s*pi/2)
        roof_garden(frame, plants, depth - 1.3, rng)
    frame.tr = local((0, face - 8.82, 8.51))
    roof_garden(frame, plants, width - 4.45, rng)
    crown(frame, w - 1.1, (north - face)/2 + 3.1, eaves, roof_y)
    place('Plants', lambda: plants)
    place('Hall', lambda: frame)
    return dict(x=x, z=z, yaw=yaw, width=width, depth=depth, deck=deck,
                soffit=soffit, bay=BAY, walls=walls)


def group_for_export():
    """Join opaque fittings by material only after reopening the editable file."""
    bpy.ops.object.select_all(action='DESELECT')
    for ob in bpy.data.collections['LY3'].objects:
        # The light map needs each lamp's position. The eight glazed fronts
        # need their own local UVs and storey transforms for the blinds.
        if not ob.name.startswith(('LY3_DiningLamp', 'LY3_DiningPanes', 'LY3_DiningPlants')):
            ob.select_set(True)
    bpy.context.view_layer.objects.active = bpy.data.objects['LY3_DiningHall']
    bpy.ops.object.join()
