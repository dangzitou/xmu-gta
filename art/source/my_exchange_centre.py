"""XMUM International Academic Exchange Centre, in metres.

Four linked hip-roof wings follow OSM ways 1500957365–68. The entrance
volume and rear bridges are estimates from the campus plan. See the
projection and reference notes in docs/previews/my-exchange/survey.md.
"""
from math import cos, hypot, pi, sin
from pathlib import Path
import json
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from sepang import (Batch, BRICK, GLASS, LIGHT, METAL, PLASTER, ROOF,
                    f, finish, put)


# Vertex tints keep the limestone trims and darker plinth on one draw.
TRIM, BASE = (.74,.68,.55), (.56,.59,.61)


def tile_roll(m, a, b):
    # A raised crease across each pan, open on the hidden underside.
    dx, dy = b[0]-a[0], b[1]-a[1]
    k = .044/hypot(dx, dy)
    vertices = [(x-dy*i*k, y+dx*i*k, z+(.063 if not i else -.013))
                for x,y,z in (a,b) for i in (1,0,-1)]
    m.add(ROOF, vertices, [(0,1,4,3), (1,2,5,4)])


def pane(m, material, x, y, z, w, h, side):
    # Flush window or transom facing the exterior, with the same metre UVs.
    r = side*w/2
    m.panel(material, [(x+r,y,z-h/2), (x-r,y,z-h/2), (x-r,y,z+h/2), (x+r,y,z+h/2)])


def hip(m, y, w, d, eave, rise):
    # Four continuous pans share vertices. Stop each roll on the sloping hip.
    a, b = w/2, d/2
    r = a-b
    z = eave+rise
    m.box(PLASTER, 0, y, eave-.15, w, d, .28, color=TRIM)
    m.box(PLASTER, 0, y, eave-.33, w-.28, d-.28, .13)
    m.add(ROOF, [(-a,y-b,eave), (a,y-b,eave), (a,y+b,eave), (-a,y+b,eave),
                 (-r,y,z), (r,y,z)], [(0,1,5,4), (1,2,5), (2,3,4,5), (3,0,4)])
    m.box(ROOF, 0, y, eave-.03, w+.08, d+.08, .09)
    m.tube(ROOF, (-r-.23,y,z+.1), (r+.23,y,z+.1), .18, n=8)
    for s in [-1,1]:
        for k in [-1,1]:
            m.tube(ROOF, (s*a,y+k*b,eave+.04), (s*r,y,z+.08), .12, n=6)
        for i in range(1, int(w/.37)):
            u = -a+i*.37
            t = min(1, (a-abs(u))/b)
            tile_roll(m, (u,y+s*b,eave), (u,y+s*b*(1-t),eave+rise*t))
        for i in range(1, int(d/.37)):
            v = -b+i*.37
            t = 1-abs(v)/b
            tile_roll(m, (s*a,y+v,eave), (s*(a-b*t),y+v,eave+rise*t))


def ground(m, w, d, core, columns, post, lobby=False):
    m.box(PLASTER, 0, 0, -.52, w, d, 1.04, color=BASE)
    m.box(PLASTER, 0, -d/2-.36, -.47, w, .72, .64, color=TRIM)
    m.box(BRICK, 0, 0, 2.05, w-.48, core*2, 4.1)
    for s in [-1,1]:
        for u in columns:
            v = s*post
            m.box(BRICK, u, v, 1.99, .62, .62, 3.7)
            m.box(PLASTER, u, v, .31, .74, .74, .62, color=BASE)
            m.box(PLASTER, u, v, .69, .7, .7, .16, color=TRIM)
            m.box(PLASTER, u, v, 3.61, .74, .74, .22)
            m.box(PLASTER, u, v, 3.85, .94, .94, .26, color=TRIM)
        for left, right in zip(columns, columns[1:]):
            x, v = (left+right)/2, s*core
            # Recessed glass lobby, transom, stone sill and ceiling fixture.
            door = lobby and x == 0
            sill = .025 if door else .21
            top = 3.28
            pane(m, GLASS, x, v+s*.04, (top+sill)/2, 2.8, top-sill, s)
            if door:
                for u in (-.15,.15):
                    m.box(LIGHT, u, v+s*.106, 1.14, .034, .035, .56)
                m.box(METAL, 0, v+s*.05, .06, 2.8, .09, .12)
            else:
                m.box(PLASTER, x, v, .16, 3.12, .22, .18, color=TRIM)
            for u in [-1.4,0,1.4]:
                m.box(METAL, x+u, v+s*.05, (top+sill)/2, .076, .09, top-sill)
            pane(m, METAL, x, v+s*.11, 2.61, 2.87, .086, s)
            m.box(LIGHT, x, s*(core+post)/2, 3.793, .84, .22, .066)
    m.box(PLASTER, 0, 0, 3.99, w+.1, d+.06, .34)
    m.box(PLASTER, 0, 0, 4.16, w+.24, d+.22, .14, color=TRIM)


def guest_wing(w, d, core, columns, post):
    m = Batch()
    ground(m, w, d, core, columns, post)
    # Three pale upper bands with red bay dividers and tall paired lights.
    m.box(PLASTER, 0, 0, 9.39, w-.52, d-.85, 10.4)
    for j in range(3):
        h = 4.23+j*3.44
        m.box(PLASTER, 0, 0, h+3.29, w-.25, d-.51, .18, color=TRIM)
        for s in [-1,1]:
            v = s*(d/2-.425)
            pane(m, GLASS, 0, v+s*.047, h+1.66, 24.75, 2.31, s)
            pane(m, METAL, 0, v+s*.09, h+2.35, 24.81, .091, s)
            m.box(PLASTER, 0, v+s*.07, h+.5, 25.2, .41, .156, color=TRIM)
            for u in columns:
                m.box(BRICK, u, v+s*.02, h+1.68, .55, .36, 3.07)
            for i in range(7):
                for dx in (-.58,.58):
                    m.box(PLASTER, (i-3)*3.6+dx, v+s*.06, h+1.71, .3, .26, 2.51)
            # Narrow openings on each gable flank, clear of the gallery.
            for v in [-5.28,-3.58,3.58,5.28]:
                m.box(GLASS, s*(w/2-.26), v, h+1.7, .115, 1.09, 2.2)
                m.box(PLASTER, s*(w/2-.27), v, h+.55, .55, 1.35, .15, color=TRIM)
    hip(m, 0, w+.52, d+.64, 14.88, 4.22)
    return m


def entrance(w, d, core, columns, post):
    m = Batch()
    ground(m, w, d, core, columns, post, lobby=True)
    m.box(BRICK, 0, 0, 7.53, w-.62, d-1.12, 6.7)
    for s in [-1,1]:
        v = s*(d/2-.51)
        m.box(GLASS, 0, v, 7.67, 20.88, .19, 5.68)
        for u in columns:
            m.box(PLASTER, u, v, 7.6, .63, .68, 6.72)
        for i in range(-2,3):
            for k in [-1,1]:
                m.box(METAL, 4.24*i+1.3*k, v+s*.13, 7.64, .091, .12, 5.79)
        for j in range(2):
            for u in (-6.6,-4.7,5.1,7):
                m.box(GLASS, s*(w/2-.31), u, 5.96+3.4*j, .105, 1.27, 2.18)
                m.box(PLASTER, s*(w/2-.23), u, 4.81+3.4*j, .45, 1.61, .132, color=TRIM)
        m.box(PLASTER, 0, v, 7.48, 21.66, .75, .19, color=TRIM)
        m.box(PLASTER, 0, v, 4.68, w, 1.19, .28)
        hip(m, s*5.95, w+.7, 11.86, 11.24, 2.62)
    m.box(METAL, 0, 0, 11, w-.06, .5, .1)

    # Original, editable wayfinding letters on a recessed bronze-coloured panel.
    y = -d/2-.21
    m.box(BRICK, 0, y, 4.38, 8.4, .31, 1.09, color=(.49,.59,.63))
    m.box(PLASTER, 0, y, 4.96, 8.68, .56, .13, color=TRIM)
    strokes = [
        [[(0,0),(0,1)]],
        [[(-.45,0),(0,1),(.45,0)], [(-.27,.4),(.27,.4)]],
        [[(.39,0),(-.39,0),(-.39,1),(.39,1)], [(-.39,.5),(.29,.5)]],
        [[(.4,.88),(.23,1),(-.23,1),(-.41,.79),(-.41,.21),(-.23,0),(.23,0),(.4,.12)]],
    ]
    for i, letter in enumerate(strokes):
        for path in letter:
            p = [((i-1.5)*1.36+x*.78, y-.18, 4.02+z*.72) for x,z in path]
            for a,b in zip(p, p[1:]):
                m.bar(LIGHT, a, b, .082, .082)
    return m


def bridge(m, origin, west, east):
    # Only the upper storeys cross the tapering gaps. Bolt each end into
    # its own wall plane, keeping the lobby level open from front to back.
    def corner(q, sign, v, h):
        a = q['yaw']
        u = sign*(q['width']/2-.4)
        return (q['z']-origin['z']+cos(a)*u-sin(a)*v,
                q['x']-origin['x']+sin(a)*u+cos(a)*v,
                q['deck']-origin['deck']+h)

    def shell(material, front, rear, low, high):
        pts = []
        for h in (low, high):
            pts.extend([corner(west,1,front,h), corner(east,-1,front,h),
                        corner(east,-1,rear,h), corner(west,1,rear,h)])
        m.add(material, pts, [(3,2,1,0), (4,5,6,7), (0,1,5,4), (2,3,7,6)])

    shell(GLASS, -.8, 2.8, 4.08, 10.88)
    for h in (4.04,7.48,10.92):
        shell(PLASTER, -1.04, 3.04, h-.17, h+.17)
    shell(PLASTER, -1.17, 3.17, 11.06, 11.19)
    for v in (-.8,2.8):
        p, q = corner(west,1,v,4.04), corner(east,-1,v,4.04)
        count = max(2, round(hypot(p[0]-q[0],p[1]-q[1])/1.55))
        for i in range(1,count):
            u, y, z = [a+(b-a)*i/count for a,b in zip(p,q)]
            m.box(METAL, u, y, z+3.44, .105, .18, 6.84)


# Plan coordinates are north and east. The local +u axis is the long facade.
rows = [
    ('NE', 160.71, -281.35, -.8019105, 2.00),
    ('E', 142.73, -306.20, -1.0756846, 1.73),
    ('Centre', 131.72, -334.73, -1.3390505, 1.41),
    ('Lobby', 128, -369, -pi/2, 1.24),
    ('W', 132.76, -401.56, -1.8538653, 1.25),
]
wings = []
for name, x, z, angle, deck in rows:
    is_lobby = name == 'Lobby'
    if is_lobby:
        w, d, core, post = 24, 22.8, 7.77, 10.58
        columns = [-10.6,-6.36,-2.12,2.12,6.36,10.6]
    else:
        w, d, core, post = 27.3, 18.44, 6.07, 8.46
        columns = [-12.6,-9,-5.4,-1.8,1.8,5.4,9,12.6]
    if not is_lobby:
        put('Wing', lambda: guest_wing(w,d,core,columns,post),
            'IAEC_'+name, x, z, deck, angle)
    plan = dict(x=x, z=z, width=w, depth=d, yaw=round(pi/2+angle,9),
                deck=deck, core=core, columns=columns, post=post)
    wings.append(plan)

# Batch the four unique links with the pavilion. The four repeated wings
# keep shared mesh data in both the editable file and the game.
lobby = wings[3]
hall = entrance(lobby['width'], lobby['depth'], lobby['core'], lobby['columns'], lobby['post'])
for east, west in zip(wings, wings[1:]):
    bridge(hall, lobby, west, east)
put('Entrance', lambda: hall, 'IAEC_Lobby', lobby['x'], lobby['z'], lobby['deck'])

finish('MY_ExchangeCentre')
data = dict(walls=[], stairs=[], labels=[], wings=wings)
(f.ROOT/'src/scene/MY_ExchangeCentre.json').write_text(
    json.dumps(data, separators=(',',':')).replace('},{', '},\n{')+'\n')
