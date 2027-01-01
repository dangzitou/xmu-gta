"""Outdoor pitches south of B1. X is north and Z east, in campus metres."""
from math import asin, ceil, cos, pi, sin

import bpy
import fabricate as f
from fabricate import Batch, rgb
from sepang import LIGHT, SOUTH, blocks, put


BASE, TOP = -.90, .085
DECK = round(BASE+TOP, 3)
PAINT, STEEL, CORD = 'CourtAcrylic', 'CourtSteel', 'CourtCord'
BLUE, WHITE, GREEN = map(rgb, ('37668d', 'f4f3df', '377963'))
POST, WIRE, ENAMEL = map(rgb, ('204c46', '304f48', 'dde5df'))
ORANGE, TAPE, PAD = map(rgb, ('e45528', 'f7f6ec', '286595'))


def rectangle(m, u, v, w, d, color=WHITE, height=TOP+.004):
    m.panel(PAINT, [(u+a*w/2, v+b*d/2, height)
                    for a,b in ((-1,-1),(1,-1),(1,1),(-1,1))], color=color)


def arc(m, u, v, r, a=0, b=2*pi, n=32):
    pts = [(u+(r+t)*cos(q), v+(r+t)*sin(q), TOP+.004)
           for i in range(n+1) for q in [a+(b-a)*i/n] for t in (-.03, .03)]
    m.add(PAINT, pts, [(i,i+1,i+3,i+2) for i in range(0,2*n,2)], WHITE)


def markings(m, sport, u, w, d):
    # Match the white paint to the acrylic, including the end baselines.
    for s in (-1, 1):
        rectangle(m, u+s*w, 0, .06, 2*d)
        rectangle(m, u, s*d, 2*w+.06, .06)
    if sport != 'Tennis':
        rectangle(m, u, 0, 2*w, .06)
    if sport == 'Basketball':
        arc(m, u, 0, 1.8)
    if sport == 'Futsal':
        arc(m, u, 0, 3)
    for s in (-1, 1):
        if sport == 'Tennis':
            rectangle(m, u+s*4.115, 0, .05, 23.77)
            rectangle(m, u, s*6.4, 8.23, .05)
            rectangle(m, u, s*(d-.05), .05, .1)
        elif sport == 'Volleyball':
            rectangle(m, u, s*3, 9, .05)
        elif sport == 'Futsal':
            rectangle(m, u, s*8, 3, .07)
            for t in (-1, 1):
                a = (pi if t < 0 else 0) - (pi/2 if t == s else 0)
                arc(m, u+t*1.5, s*14, 6, a, a+pi/2, 12)
            for v in (s*4, s*8):
                rectangle(m, u, v, .16, .16)
        else:
            # FIBA end line to ring centre 1.575 m, straight corner threes.
            angle = asin(6.6/6.75)
            a = -s*pi/2
            arc(m, u, s*12.425, 6.75, a-angle, a+angle, 32)
            arc(m, u, s*12.425, 1.3, a-pi/2, a+pi/2, 16)
            arc(m, u, s*8.2, 1.8)
            rectangle(m, u, s*8.2, 4.9, .06)
            run = 1.575+6.75*cos(angle)
            for t in (-1, 1):
                rectangle(m, u+t*6.6, s*(14-run/2), .06, run)
                rectangle(m, u+t*2.45, s*11.1, .06, 5.8)
                for v in (9.1, 10, 10.9, 12.25):
                    rectangle(m, u+t*2.54, s*v, .18, .05)
    if sport == 'Tennis':
        rectangle(m, u, 0, .05, 12.8)


# A single layer of two-sided opaque ribbons. Each crossing is open geometry
# with no texture or blended sheet. The four corners can follow a sloping net.
def mesh_net(m, point, columns, rows, thickness, color, last=True):
    for i in range(columns + int(last)):
        a, b = (i-thickness)/columns, (i+thickness)/columns
        m.panel(CORD, [point(a,0), point(b,0), point(b,1), point(a,1)], color=color)
    for j in range(rows+1):
        a, b = (j-thickness)/rows, (j+thickness)/rows
        m.panel(CORD, [point(0,a), point(1,a), point(1,b), point(0,b)], color=color)


def court_net(tennis):
    m = Batch()
    post, width = (6.4, 6.4) if tennis else (5.25, 4.75)
    top, bottom = (1.07, .035) if tennis else (2.43, 1.43)
    for s in (-1, 1):
        x = post*s
        m.lathe(STEEL, x, 0, [(TOP,.102),(TOP+.08,.102),(TOP+.08,.047),
                               (TOP+top,.047),(TOP+top+.02,.032)], 8, POST if tennis else ENAMEL)
        m.box(STEEL, x+s*.064, 0, TOP+top-.19, .095, .115, .124, color=ENAMEL)
        if not tennis:
            m.box(STEEL, x, 0, TOP+.87, .225, .22, 1.74, color=PAD)
            for h in (bottom, top):
                m.box(STEEL, s*5, 0, TOP+h-.02, .50, .016, .016, color=POST)
            m.box(STEEL, s*4.5, 0, TOP+top+.4, .022, .022, .8, color=ORANGE)
            for i in range(4):
                m.box(STEEL, s*4.5, 0, TOP+top+.05+i*.2, .026, .026, .1, color=TAPE)
            m.box(STEEL, s*4.5, 0, TOP+top-.5, .048, .022, 1, color=TAPE)
    # Lower the tennis cable from 1.07 m to the white strap at 914 mm.
    m.box(STEEL, 0, 0, TOP+bottom, 2*width, .019, .03, color=TAPE)
    parts = 8 if tennis else 1
    for j in range(parts):
        def point(a, b):
            u = width*(2*(j+a)/parts-1)
            h = .914+.156*(u/width)**2 if tennis else top
            return (u, 0, TOP+bottom+(h-.03-bottom)*b)
        mesh_net(m, point, 14 if tennis else 95, 8 if tennis else 10, .04, POST, j == parts-1)
        m.bar(STEEL, point(0,1), point(1,1), .019, .06, TAPE)
    if tennis:
        m.box(STEEL, 0, 0, TOP+.457, .05, .027, .914, color=TAPE)
    return m


def basket():
    m = Batch()
    # The upright sits outside the paint. The cantilever carries the board
    # 1.20 m into the court with a pair of braced tubular stays at the rear.
    m.box(STEEL, 0, 0, TOP+.055, .38, .4, .11, color=POST)
    m.box(STEEL, 0, 0, TOP+1.8, .16, .18, 3.6, color=ENAMEL)
    m.box(STEEL, 0, 0, TOP+.68, .235, .245, 1.16, color=PAD)
    m.box(STEEL, 0, -1.04, TOP+3.55, .155, 2.2, .14, color=ENAMEL)
    m.bar(STEEL, (0,0,TOP+2.6), (0,-1.41,TOP+3.53), .096, .096, ENAMEL)
    m.box(STEEL, 0, -2.17, TOP+3.425, 1.8, .06, 1.05, color=rgb('93b5b4'))
    for s in (-1, 1):
        m.bar(STEEL, (0,-1.17,TOP+3.55), (s*.68,-2.12,TOP+3.12), .047, .047, ENAMEL)
        m.box(STEEL, s*.68, -2.12, TOP+3.425, .056, .046, 1, color=ENAMEL)
        m.box(STEEL, s*.87, -2.17, TOP+3.425, .06, .074, 1.05, color=TAPE)
        m.box(STEEL, 0, -2.17, TOP+3.425+s*.495, 1.69, .074, .06, color=TAPE)
        m.box(STEEL, s*.27, -2.206, TOP+3.275, .05, .014, .45, color=TAPE)
        m.box(STEEL, 0, -2.206, TOP+3.275+s*.2, .49, .014, .05, color=TAPE)
    m.box(STEEL, 0, -2.29, TOP+3.017, .14, .19, .066, color=ORANGE)

    def ring(a, t):
        r = .23-.095*t
        return (r*cos(a), -2.575+r*sin(a), TOP+3.05-.42*t)

    m.sweep(STEEL, [ring(i*pi/10, 0) for i in range(20)], .012, n=5, closed=True, color=ORANGE)
    for i in range(12):
        a = i*pi/6
        for s in (-1,1):
            b = a+s*pi/6
            m.panel(CORD, [ring(a-.026,0),ring(a+.026,0),ring(b+.037,1),ring(b-.037,1)], color=TAPE)
        m.panel(CORD, [ring(a,.98),ring(a+pi/6,.98),ring(a+pi/6,1),ring(a,1)], color=TAPE)
    return m


def goal():
    m = Batch()
    for s in (-1, 1):
        u = s*1.54
        m.box(STEEL, u, 0, TOP+1, .08, .08, 2, color=ENAMEL)
        m.bar(STEEL, (u,0,TOP+2), (u,.62,TOP+2), .044, .044, ENAMEL)
        m.bar(STEEL, (u,.62,TOP+2), (u,1.1,TOP+.03), .044, .044, ENAMEL)
        m.box(STEEL, u, .55, TOP+.027, .045, 1.1, .054, color=ENAMEL)
        mesh_net(m, lambda a,b: (u, a*(1.1-.48*b), TOP+2*b), 5, 12, .027, TAPE)
    m.box(STEEL, 0, 0, TOP+2.04, 3.16, .08, .08, color=ENAMEL)
    m.box(STEEL, 0, 1.1, TOP+.03, 3.1, .05, .06, color=ENAMEL)
    mesh_net(m, lambda a,b: (3.08*a-1.54, 1.1-.48*b, TOP+2*b), 20, 12, .027, TAPE)
    mesh_net(m, lambda a,b: (3.08*a-1.54, .62*b, TOP+2), 20, 4, .027, TAPE)
    return m


def equipment(sport, x, z):
    if sport in ('Tennis', 'Volleyball'):
        tennis = sport == 'Tennis'
        reach = 6.4 if tennis else 5.25
        put(sport+'Net', lambda: court_net(tennis), 'Outdoor', x, z, BASE)
        blocks.append([x, z, .05, 2*reach])
        for s in (-1, 1):
            blocks.append([x, z+s*reach, .22, .23])
    for s in (-1, 1):
        if sport == 'Basketball':
            pole = x+s*15
            put('Hoop', basket, 'Outdoor', pole, z, BASE, s*SOUTH)
            blocks.append([pole, z, .40, .38])
        elif sport == 'Futsal':
            end = x+s*14
            put('Goal', goal, 'Outdoor', end, z, BASE, s*SOUTH)
            blocks.append([end+s*1.1, z, .06, 3.12])
            for t in (-1, 1):
                blocks.append([end+s*.55, z+t*1.54, 1.18, .08])


def fence(m, x, z, rx, rz, lights, west_pitch=0, north=(), south=(), east=(), west=()):
    posts = set()

    def run(start, end, fixed, along_x):
        # Convert surveyed north/east to the local axes of put(..., SOUTH).
        def local(p):
            return (fixed-z, p-x) if along_x else (p-z, fixed-x)

        length = end-start
        w, d = (.05, length) if along_x else (length, .05)
        u, v = local((start+end)/2)
        blocks.append([round(x+v,3), round(z+u,3), round(d+.08,3), round(w+.08,3)])
        n = ceil(length/3.7)
        for i in range(n+1):
            a, b = local(start+i*length/n)
            key = (round(a,3), round(b,3))
            if key in posts:
                continue
            posts.add(key)
            m.box(STEEL, a,b, TOP+1.70, .083,.083,3.4, color=POST)
        for h in (.09, 3.33):
            m.box(STEEL, u,v, TOP+h, w,d,.056, color=POST)

        # Clip each diagonal at the lower and upper rails. Long continuous
        # strands keep the open diamond pattern inexpensive in both passes.
        rise = 3.24
        wires = ceil((length+rise)/.36)
        for i in range(1, wires):
            p = (length+rise)*i/wires
            left, right = max(0, p-rise), min(length, p)
            for high in (False, True):
                verts = []
                for t, dy in ((left,-.006),(right,-.006),(right,.006),(left,.006)):
                    h = rise-(p-t) if high else p-t
                    verts.append((*local(start+t), TOP+.09+h+dy))
                m.panel(CORD, verts, color=WIRE)

    # Keep the 2.4 m openings clear even at floor level.
    def side(start, end, fixed, along_x, gates):
        for gate in gates:
            run(start, gate-1.2, fixed, along_x)
            start = gate+1.2
        run(start, end, fixed, along_x)

    left, right = z-rz+.10, z+rz-.10
    if east is None:
        right = z+rz
    if west is None:
        left = z-rz
    near, far = x-rx+.10, x+rx-.10
    side(left, right, near, False, south)
    side(left, right, far, False, north)
    if west is not None:
        side(near, far, left, True, west)
    if east is not None:
        side(near, far, right, True, east)

    # The campus aerial shows slim posts and forked heads along the
    # sidelines. Reuse fence positions and aim the shared row both ways.
    for sign, edge, gates in ((1,left,west), (-1,right,east)):
        if gates is None:
            continue
        row = sorted((u,v) for u,v in posts if abs(z+u-edge) < .001)
        shared = west_pitch if sign == 1 else 0
        for target in (-rx*.72, 0, rx*.72):
            u, v = min(row, key=lambda p: abs(p[1]-target))
            m.box(STEEL, u,v, TOP+5.27, .102,.102,3.86, color=ENAMEL)
            for side in (-1,1):
                aim = -sign if shared and side < 0 else sign
                a = aim*.64
                end = v+side*.37
                m.bar(STEEL, (u,v,TOP+7.13), (u,end,TOP+7.66), .1,.12, color=WIRE)
                m.box(STEEL, u+aim*.09,end, TOP+7.66, .21,.61,.5, (0,a,0), color=WIRE)
                m.box(LIGHT, u+aim*.184,end, TOP+7.59, .048,.518,.395, (0,a,0))
            lights.append([round(x+v,3), round(z+u,3), sign, rz, shared])


def outdoor_courts():
    # The same colour attribute feeds Blender and the packed glTF. The
    # open nets are visible from either side without an alpha pass.
    f.register({PAINT: ('ffffff', .83), STEEL: ('ffffff', .46, .19), CORD: ('ffffff', .76)})
    for name in (PAINT, STEEL, CORD):
        material = bpy.data.materials[name]
        material.use_backface_culling = name != CORD
        graph = material.node_tree
        tone = graph.nodes.new('ShaderNodeVertexColor')
        tone.layer_name = 'Tone'
        graph.links.new(tone.outputs[0], graph.nodes['Principled BSDF'].inputs['Base Color'])

    pads, lights = [], []
    fields = {
        'Tennis': (5.485, 11.885, rgb('426e86')),
        'Volleyball': (4.5, 9, rgb('428177')),
        'Futsal': (8, 14, rgb('417c63')),
        'Basketball': (7.5, 14, GREEN),
    }

    # The five groups share the three finishes. Only the hoop, goal and
    # net assemblies need their own origins for linked instances.
    m = Batch()
    def group(sport, x, z, rx, rz, centres, **gates):
        m.tr = f.local((z-321,x-250,0))
        pads.append([x, z, rx, rz, DECK])
        # Build the apron and playing rectangles side by side at one level.
        # Side returns run below grade. The top is divided at the sidelines.
        verts = [(a*rz,b*rx,h) for h in (-.12, TOP)
                 for a,b in ((-1,-1),(1,-1),(1,1),(-1,1))]
        m.add(PAINT, verts, f.face6[:1]+f.face6[2:], rgb('5b6970'))
        w, d, color = fields[sport]
        left = -rz
        for centre in centres:
            u = centre-z
            rectangle(m, (left+u-w)/2, 0, u-w-left, 2*rx, BLUE, TOP)
            rectangle(m, u, 0, 2*w, 2*d, color, TOP)
            for s in (-1, 1):
                rectangle(m, u, s*(rx+d)/2, 2*w, rx-d, BLUE, TOP)
            markings(m, sport, u, w, d)
            equipment(sport, x, centre)
            left = u+w
        rectangle(m, (left+rz)/2, 0, rz-left, 2*rx, BLUE, TOP)
        fence(m, x, z, rx, rz, lights, **gates)

    # Rounded inside OSM ways 616495459–63. The southern pair shares
    # one fence. The cross-aisles face the gates on both sides.
    group('Tennis', 267, 289.7, 18.4, 29.1, (270.3,289.7,309.1),
          south=(280,299.4), east=(260,))
    group('Volleyball', 267.7, 356.8, 18.4, 27.4, (338.6,356.8,375),
          south=(347.7,365.9), west=(260,))
    group('Futsal', 228.55, 277.6, 15.45, 19.8, (267.7,287.5),
          south=(277.6,), north=(277.6,), east=None)
    group('Basketball', 228.55, 308.45, 15.45, 11.05, (308.45,),
          south=(302.5,), north=(302.5,), east=(224.5,), west_pitch=19.8)
    group('Basketball', 228.65, 355.85, 15.65, 27.25, (337.7,355.85,374),
          north=(346.8,364.9), south=(346.8,), west=(224.5,))
    put('Courts', lambda: m, 'Outdoor', 250, 321, BASE)
    return pads, lights
