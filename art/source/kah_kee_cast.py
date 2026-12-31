"""Modelling tools for the Sepang bronze. Millimetres, right / back / up."""
from math import sin, cos, pi, exp
from mathutils import Vector
from fabricate import shell, Batch, rgb

BRONZE = 'KahKeeBronze'
OXIDE, METAL, EDGE = map(rgb, ('426453', '746450', 'b19562'))
TAU = pi * 2


def bell(t):
    return exp(-t * t)


def alloy(point, value=1, polish=0):
    # Broad run-off streaks below the shoulders, finer mottling on the high points.
    x, y, h = point
    patch = sin(.057*x + .021*y + sin(h*.026)) + sin(.041*y + .015*h + cos(.021*x))
    pores = sin(.24*x - .38*y + .13*h) * cos(.31*y + .27*h)
    patina = max(0, min(1, .55 + .32*patch + .12*pores - polish))
    wear = max(0, min(.9, polish))
    return tuple(min(1, value * (1 + .065*pores) * ((a*patina + b*(1-patina))*(1-wear) + c*wear))
                 for a, b, c in zip(OXIDE, METAL, EDGE))


def sections(m, rings, shade=1, polish=0, closed=True, panel=False):
    """Stitch matching sections and keep the end faces flat for sharp rims."""
    width = len(rings[0])
    assert len(rings) > 1 and all(len(row) == width for row in rings)
    mesh = [v for row in rings for v in row]
    indices = shell(width)[:width if closed else width-1]
    faces = [tuple(i + k*width for i in f) for k in range(len(rings)-1) for f in indices]
    tones = [alloy(v, shade(v) if callable(shade) else shade, polish(v) if callable(polish) else polish)
             for v in mesh]
    m.add(BRONZE, mesh, faces, tones, smooth=True)
    if closed:
        for row, colors, direction in ((rings[0], tones[:width], -1), (rings[-1], tones[-width:], 1)):
            order = range(width)[::direction]
            # A long polygon at the crown triangulates into thin slivers that
            # can collapse under meshopt quantization. Fan to a central point.
            if panel:
                cap = [(i, i+1, width-i-2, width-i-1)[::direction] for i in range(width//2-1)]
                m.add(BRONZE, row, cap, colors)
            elif width >= 14:
                centre = tuple(sum(c)/width for c in zip(*row))
                colour = tuple(sum(c)/width for c in zip(*colors))
                cap = [(i, (i+direction) % width, width) for i in order]
                m.add(BRONZE, row+[centre], cap, colors+[colour])
            else:
                m.add(BRONZE, row, [tuple(order)], colors)


def power(t, p):
    return abs(t)**p * (1 if t >= 0 else -1)


def form(m, profiles, n=24, shade=1, polish=0, shape=1, mould=None):
    # Each row gives height, centre X/Y and half-width/depth.
    rows = []
    for h, x, y, w, d in profiles:
        row = []
        for i in range(n):
            a = TAU*i/n
            pt = (x + w*power(sin(a), shape), y - d*power(cos(a), shape), h)
            row.append(mould(*pt, a) if mould else pt)
        rows.append(row)
    sections(m, rows, shade, polish)


def stroke(m, points, radii, shade=1, polish=0, sides=7, flat=1):
    """A continuous tapered ridge. Parallel transport avoids seams at a knuckle."""
    path = [Vector(p) for p in points]
    if isinstance(radii, (int, float)):
        radii = [radii] * len(path)
    assert len(radii) == len(path)
    u = Vector((1, 0, 0))
    rows = []
    for i, (p, r) in enumerate(zip(path, radii)):
        t = (path[min(i+1, len(path)-1)] - path[max(0, i-1)]).normalized()
        if abs(t.dot(u)) > .99:
            u = Vector((0, 0, 1)) if abs(t.z) < .9 else Vector((0, 1, 0))
        v = t.cross(u).normalized()
        u = v.cross(t).normalized()
        rows.append([p + u*(r*cos(j*TAU/sides)) + v*(r*flat*sin(j*TAU/sides)) for j in range(sides)])
    sections(m, rows, shade, polish)


def piece(m, name, group, origin):
    """Keep object transforms simple, even for the sub-millimetre relief."""
    m.v = [tuple(c*.001 for c in v) for v in m.v]
    ob = m.finish(name, group, uv=False)
    ob.location = origin
    ob.rotation_euler.z = -pi/2
    return ob
