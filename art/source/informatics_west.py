"""XA West, Informatics 1–6, gate and hillside terraces.
python3 tools/slot --budget 2400,900,420 blender -b -t 3 --python-exit-code 1 -P art/source/informatics_west.py

References consulted 2026-12-26, no photography in the model:
 xaxq.xmu.edu.cn/xqgk/xqdt.htm  2024-09 plan, 698 px/300 m. East gate
 (5044,2788), west-facing threshold about (550,3580), +/-10 m, yaw +/-3 deg.
 jjc.xmu.edu.cn/info/1021/1495.htm  2022-10-06, aerial views 1,3,4.
 xaxq.xmu.edu.cn/xqgk/xqfg.htm  undated west elevation, portal and ramps.
 Outline cross-check © OpenStreetMap contributors, ODbL, openstreetmap.org/copyright.
Front proportions estimated to ~10% from the 80 m frontage. Back bays, roof
pitch, cut and fill are provisional. The 30 m grid does not survey individual steps.
"""
import json
import math
import shutil
import sys
from datetime import datetime
from pathlib import Path
from random import Random

sys.path.insert(0, str(Path(__file__).resolve().parent))
from campus import (B, ROOT, Batch, base, register, parent, local, room, STONE,
                    PLASTER, CUT, METAL, GLASS, ROOF, MASON, BRICK, LIGHT)
from mathutils import Vector
from fabricate import export

SITE = 'IW03'
HALL = '01 · 嘉信楼 / 益海嘉里楼'
ENTRY = '02 · West portico'
ROOFS = '03 · Roofs'
COURT = '04 · Entrance terrace'
VENT = 'CampusVent'
GOLD = 'IW_Brass'
FIN = 'IW_Terracotta'
PAVING = 'IW_Paving'
BASE = 'IW_Footing'
RAIL = 'IW_Steel'
TURF = 'IW_Grass'
ANCHOR = (-340, 1932)
YAW = math.radians(167)
RISE, RUN, COUNT = .15, .36, 8
LANDING = COUNT * RISE
FILE = ROOT / 'art/InformaticsWest.blend'
PADS = {p['id']: p for p in json.loads((ROOT/'src/scene/informatics-west.json').read_text(encoding='utf-8-sig'))}
QUARTER = math.pi/2
TREE = 'IW_Bark'
POOL = 'IW_Water'


def plot(code, name, x, y, pad):
    # Coordinates on the west plaza grid. The foundation is 6 cm below paving.
    global SITE
    SITE = code
    pos = local((*ANCHOR,PADS[pad]['height']+.06),YAW) @ Vector((x,y,0))
    ob = parent(code+'_'+name, name, pos)
    ob.rotation_euler.z = YAW
    ob['campus'] = 'campus-xiangan'
    ob['pad'] = pad
    return ob


def contact(root, key, x, y, w, d, angle, *values):
    # Store world-space rectangles in the GLB. Keep angles in Blender XY.
    n,west,h = root.matrix_basis @ Vector((x,y,0))
    row = [n,-west,w,d,YAW+angle,h+values[0],*values[1:]]
    root[key] = [*root.get(key,[]),*map(float,row)]


def wall(root, x, y, w, d, height, angle=0):
    contact(root,'iwWalls',x,y,w,d,angle,height)


def floor(root, x, y, w, d, z=0, angle=0, slope=0):
    contact(root,'iwFloors',x,y,w,d,angle,z,slope)


def relief(grid, x, z):
    # terrain.ts: west > 461 m, so elevation() reduces to relief(x, -west).
    u = (x - grid['ox']) / grid['spacing']
    v = (z - grid['oz']) / grid['spacing']
    i, j = math.floor(u), math.floor(v)
    n = grid['nx']
    assert 0 <= i < n-1 and 0 <= j < grid['nz']-1
    a, b = u-i, v-j
    k = i + j*n
    g = grid['grid']
    return .1*((1-b)*((1-a)*g[k]+a*g[k+1]) + b*((1-a)*g[k+n]+a*g[k+n+1]))


def repeats(root, batch, label, placements, group=HALL, bevel=0):
    ob = batch.finish(SITE+'_'+label, group, bevel, parent=root)
    for i, (x, y, z, yaw) in enumerate(placements):
        part = ob if i == 0 else ob.copy()
        if i:
            B.data.collections[group].objects.link(part)
        part.location = x, y, z
        part.rotation_euler.z = yaw


def glazing(b, width, height, columns, rows, doors=False):
    # One 0..1 window per shader room, with separate solid frames and reveals.
    for i in range(columns):
        x = width*((i+.5)/columns-.5)
        room(b, x, 0, 0, width/columns, height, .34+.13*(i*3 % 5))
        if doors:
            for side in (-1, 1):
                dx = x+side*.13
                b.tube(RAIL, (dx,-.16,.84), (dx,-.16,1.73), .023)
                for h in (.91, 1.66):
                    b.tube(RAIL, (dx,-.16,h), (dx,-.03,h), .018)
            b.box(METAL, x,-.042,1.33,.058,.085,2.66)
            b.box(RAIL, x,-.055,.092,width/columns,.08,.18)
            b.box(CUT, x,-.055,1.08,width/columns,.016,.038)
            for side in (-1,1):
                b.box(RAIL,x+side*.129,-.063,1.21,.064,.04,.147)
                b.box(CUT,x+side*.49,-.046,1.15,.32,.012,.022)
    for i in range(columns+1):
        b.box(METAL, width*(i/columns-.5),-.03,height/2,.082,.145,height)
    for z in (0, *rows, height):
        b.box(METAL, 0,-.028,z,width+.08,.122,.087)
    b.box(CUT, 0,-.128,-.048,width+.23,.43,.096)


def screen(b, x, y, z, w, h):
    b.box(VENT, x,y,z,w,.19,h)
    count = math.ceil(h/.17)
    for i in range(count):
        b.box(METAL, x,y-.11,z+h*((i+.5)/count-.5),w,.126,.048, (.42,0,0))
    for side in (-1,1):
        b.box(METAL, x+side*w*.5,y-.06,z,.084,.22,h+.06)


def wings(root):
    b = Batch()
    # The light stone returns sit proud of the end bays. The inner pair
    # project into the court, with continuous reveals wrapping the corners.
    for s in (-1,1):
        b.box(STONE, s*30,24.5,6.12,20,47,12.24)
        for x,y,w,depth,opening in ((24.65,-1.05,9.3,2.05,2.75),
                                     (34.65,.04,10.7,.96,5.6)):
            b.box(MASON, s*x,y+depth/2,1.17,w,depth,2.34)
            b.box(STONE, s*x,y+depth/2,11.15,w,depth,2.18)
            for side in (-1,1):
                b.box(STONE, s*x+side*(w+opening)/4,y+depth/2,6.2,
                      (w-opening)/2,depth,7.72)
            b.box(BASE,s*x,y+depth/2,.23,w+.1,depth+.14,.46)
            b.box(CUT,s*x,y+depth/2,2.35,w+.08,depth+.1,.09)
            b.box(PLASTER,s*x,y+depth/2,12.18,w+.34,depth+.35,.22)
            b.tr = local((s*x,y+.32,2.41))
            glazing(b, opening,7.64,2 if opening<3 else 4,[1.3,3.75,5.92])
            if opening>3:
                for dx in (-1.17,1.17):
                    b.box(FIN,dx,-.293,3.82,1.58,.238,7.64)
            b.tr = None
        # Continuous return to the upper gallery.
        b.box(STONE,s*19.55,5.78,10.08,.91,11.4,4.34)
        b.box(STONE,s*19.55,.55,3.4,.91,1.02,6.8)
        b.box(STONE,s*19.55,9.99,3.4,.91,2.98,6.8)
        b.box(MASON,s*19.55,.55,1.17,1,.99,2.34)
        b.box(PLASTER,s*19.55,5.6,12.18,1.18,11.6,.22)
        for y in (2.5,6.35):
            b.tr = local((s*19.063,y,7.4),-s*math.pi/2)
            glazing(b, 2.89,3.33,3,[1.94])
            b.box(FIN,0,-.119,1.66,.89,.2,3.32)
        b.tr = None
        b.box(STONE,s*29.9,47.97,6.08,20.2,.63,12.16)
    b.finish(SITE+'_Wings', HALL, .016, parent=root)

    # Eight narrow punched bays per flank in the south aerial view.
    bay = Batch()
    bay.box(MASON,0,.22,1.17,5.6,.54,2.34)
    bay.box(BASE,0,.19,.185,5.6,.65,.37)
    bay.box(STONE,0,.225,11.14,5.6,.52,2.14)
    for s in (-1,1):
        bay.box(STONE,s*1.79,.225,6.2,2.02,.52,7.74)
    bay.tr = local((0,.32,2.39))
    glazing(bay, 1.56,7.68,2,[1.6,3.7,5.71])
    repeats(root,bay,'Flank',[(s*40.38,2.35+5.6*(j+.5),0,s*math.pi/2)
                              for s in (-1,1) for j in range(8)])
    ends = Batch()
    for s in (-1,1):
        ends.box(STONE,s*40.18,1.18,6.12,.43,2.36,12.24)
        ends.box(STONE,s*40.18,47.73,6.12,.43,1.16,12.24)
        ends.box(CUT,s*40.19,24,12.16,.84,48.42,.24)
    ends.finish(SITE+'_Corners', HALL, parent=root)

def gallery(root):
    b = Batch()
    # Recessed main doors and clerestory behind the projecting entrance deck.
    b.box(STONE,0,28.5,6.31,40,39,12.62)
    b.box(STONE,0,28.4,14.17,55,38,3.1)
    b.box(STONE,0,8.46,13.95,20,1.98,2.24)
    for s in (-1,1):
        b.box(STONE,s*18.77,8,13.92,17.54,3.42,2.4)
        b.box(STONE,s*10.51,7.46,11.97,.98,2.36,5.12)
        b.box(STONE,s*23.83,8.4,12.89,7.54,4.17,1.59)
        screen(b,s*15.06,7.12,10.2,8.05,6.83)
        b.box(PLASTER,s*15.1,6.45,13.57,10.04,.83,.24)
    b.box(STONE,0,8.68,10.82,31.85,2.76,1.98)
    b.box(PLASTER,0,7.27,11.84,32.05,.34,.18)
    b.box(STONE,0,8.52,7.09,31.85,2.66,.84)
    for s in (-1,1):
        b.box(STONE,s*14.41,8.17,8.57,3.03,1.74,2.72)
    b.box(PLASTER,0,7.44,12.87,20.1,.39,.15)
    b.tr = local((0,7.55,7.46))
    glazing(b,25.82,2.37,10,[])
    for j in range(10):
        b.box(FIN,(j-4.5)*2.35,-.165,1.184,1.47,.28,2.368)
    b.tr = local((0,8.18,11.57))
    glazing(b,20,1.26,6,[])
    for j in range(5):
        b.box(BRICK,(j-2)*3.335,-.14,.64,1.4,.35,1.32)
    b.tr = None
    for x in (-18,-10.95,-3.65,3.65,10.95,18):
        b.box(FIN,x,8.37,3.94,1.22,1.36,5.48)
        b.box(MASON,x,8.33,1.71,1.36,1.5,1.02)
        b.box(CUT,x,8.31,2.23,1.4,1.53,.13)
    b.finish(SITE+'_Gallery', ENTRY, .014, parent=root)
    door = Batch()
    glazing(door,6.02,4.31,3,[2.69,3.92],True)
    door.box(METAL,0,.036,4.88,6.13,.18,1.08)
    for x in (-2,0,2):
        door.box(RAIL,x,-.126,2.62,.52,.13,.08)
    repeats(root,door,'Lobby',[(j*7.3,8.84,LANDING,0) for j in range(-2,3)],ENTRY)
    p = Batch()
    p.box(MASON,0,0,LANDING+.54,1.56,1.75,1.08)
    p.box(BASE,0,0,LANDING+.105,1.68,1.88,.21)
    p.box(CUT,0,0,LANDING+1.11,1.62,1.81,.14)
    p.box(STONE,0,0,4.18,1.38,1.56,3.66)
    p.box(PLASTER,0,0,5.69,1.46,1.66,.17)
    repeats(root,p,'Pier',[(x,1.02,0,0) for x in (-16.1,-8.05,8.05,16.1)], ENTRY,.023)
    c = Batch()
    c.box(STONE,0,4.58,6.41,40.1,8.94,1.25)
    c.box(STONE,0,.2,7.08,40.26,.45,.55)
    c.box(PLASTER,0,.184,7.34,40.45,.62,.12)
    c.box(METAL,0,.064,5.81,40.03,.1,.09)
    c.box(BRICK,0,4.74,7.05,39,8.33,.062)
    for x in (-16.1,-8.05,8.05,16.1):
        c.box(STONE,x,5.12,5.65,1.12,7.92,.46)
    for x in range(-18,19,3):
        for y in (2.25,6.8):
            c.box(METAL,x,y,5.75,.52,.52,.09)
            c.box(LIGHT,x,y,5.69,.4,.4,.033)
    c.finish(SITE+'_Canopy', ENTRY, .018, parent=root)


def auditorium(root):
    b = Batch()
    # Recessed east service court below the auditorium fly wall.
    b.box(STONE,0,51.15,7.28,43.8,55.7,14.56)
    b.box(STONE,0,51.64,16,44,54.72,2.92)
    b.box(STONE,0,45.11,18.56,31.6,51.4,2.46)
    for s in (-1,1):
        b.box(MASON,s*22.06,63,1.14,.56,32.14,2.28)
        b.box(CUT,s*22.07,63,2.3,.67,32.14,.14)
        b.box(CUT,s*21.97,63,13.6,.56,32.14,.26)
        b.box(MASON,s*30,48.44,1.14,20,.56,2.28)
        b.box(CUT,s*30,48.45,2.31,20,.65,.14)
        for y in (52,57,62,67,72,77):
            b.tr = local((s*22.06,y,5.25),s*math.pi/2)
            screen(b,0,.12,5.22,1.37,2.55)
            b.box(CUT,0,.046,3.92,1.6,.59,.13)
        for x in (26,31,36):
            b.tr = local((s*x,48.35,2.46),math.pi)
            glazing(b,2.2,7.24,2,[1.8,3.94,5.68])
            b.box(FIN,0,-.153,3.63,.91,.18,7.26)
        b.tr = None
    b.box(MASON,0,79.18,1.16,44.2,.43,2.32)
    b.box(STONE,0,79.34,4.36,43.82,.74,.53)
    b.box(PLASTER,0,79.59,4.68,44.38,.81,.18)
    b.box(CUT,0,79.06,13.51,44.51,.68,.25)
    for s in (-1,1):
        b.box(STONE,s*15,80.28,3.99,7.54,3.15,.54)
        b.box(CUT,s*15,80.28,4.32,7.72,3.32,.12)
        b.box(MASON,s*15,80.15,.15,7.5,2.54,.3)
        b.box(BASE,s*15,81.72,.075,7.5,.62,.15)
        b.box(STONE,s*15,79.49,1.98,5.89,.71,3.96)
        b.tr = local((s*15,79.87,.3),math.pi)
        glazing(b,4.8,3.32,2,[2.69],True)
        b.tr = None
    for x in range(-8,9,4):
        b.tr = local((x,79.45,0),math.pi)
        screen(b,0,0,1.31,2.33,1.11)
    b.tr = None
    b.finish(SITE+'_East', HALL, .016, parent=root)
    back = Batch()
    glazing(back,3.21,6.46,3,[2.07,4.44])
    back.box(FIN,0,-.25,3.23,1.36,.32,6.46)
    for s in (-1,1):
        back.box(STONE,s*1.83,.092,3.23,.43,.85,6.77)
    repeats(root,back,'EastBay',[(j*4.2,79.05,5.63,math.pi) for j in range(-4,5)])


def roof(root, label, placements, width, depth, rise):
    # Shallow gables. The eave turns up over the last 3 m at both verges.
    a, d = width/2, depth/2
    b = Batch()
    b.box(STONE,0,0,-.34,width-1.67,depth-1.7,.54)
    b.box(CUT,0,0,-.19,width-.24,depth-.28,.26)
    b.box(PLASTER,0,0,-.34,width-.59,depth-.59,.13)

    def point(x,y):
        edge = max(0,1-(a-abs(x))/3.3)**2
        t = abs(y)/d
        return (x,y,rise*(1-t)+.32*edge*(.67+t*t)-.37*t*(1-t))

    along = [-a,-a+.54,-a+1.4,-a+3.3,a-3.3,a-1.4,a-.54,a]
    across = [-d,-d*.66,-d*.33,0,d*.33,d*.66,d]
    # Trace the actual underside; a straight gable chord cuts through shallow tiles.
    b.tr = local(angle=math.pi/2)
    profile = [(-d+.8,-.52),(d-.8,-.52)]
    for y in (d-.8,*reversed(across[1:-1]),-d+.8):
        profile.append((y,point(0,y)[2]-.19))
    b.prism(STONE,profile,0,width-1.8)
    b.tr = None
    for x0,x1 in zip(along,along[1:]):
        for y0,y1 in zip(across,across[1:]):
            pts = [point(x,y) for x,y in ((x0,y0),(x1,y0),(x1,y1),(x0,y1))]
            uv = [(x,(d-abs(y))*math.hypot(1,rise/d)) for x,y,z in pts]
            b.panel(ROOF,pts,uv)
            b.panel(CUT,[(x,y,z-.21) for x,y,z in reversed(pts)])
        for sign in (-1,1):
            p,q = point(x0,sign*d),point(x1,sign*d)
            b.bar(CUT,p,q,.25,.27)
            # Close the upturned soffit at the two corners.
            b.prism(STONE,[(x0,-.33),(x1,-.33),(x1,q[2]),(x0,p[2])],sign*(d-.24),.16)
            b.bar(PLASTER, (x0,p[1],p[2]-.19),(x1,q[1],q[2]-.19),.18,.15)
        p,q = point(x0,0),point(x1,0)
        b.bar(CUT,p,q,.5,.61)
        b.bar(PLASTER,(x0,0,p[2]+.32),(x1,0,q[2]+.32),.19,.68)
    for s in (-1,1):
        for y0,y1 in zip(across,across[1:]):
            p,q = point(s*a,y0),point(s*a,y1)
            b.bar(CUT,p,q,.36,.51)
            b.bar(PLASTER,(p[0],y0,p[2]+.22),(q[0],y1,q[2]+.22),.14,.55)
            b.bar(MASON,(p[0]-s*.18,y0,p[2]-.25),(q[0]-s*.18,y1,q[2]-.25),.26,.56)
        # Actual curved cap tiles on the drip edge, with a shadow line below.
        count = round(width/.18) if SITE=='IW03' else 0
        for j in range(count):
            x = width*((j+.5)/count-.5)
            p = point(x,s*d)
            q = point(x,s*(d-.61))
            b.tube(ROOF,(x,p[1]+s*.21,p[2]+.075),(x,q[1],q[2]+.061),.081,n=7)
    repeats(root,b,label,placements,ROOFS)


def stairs(root):
    b = Batch()
    b.box(MASON,0,4.5,(LANDING-.08)/2,40,9,LANDING-.08)
    b.box(PAVING,0,4.5,LANDING-.055,40.1,9.02,.11)
    for i in range(COUNT):
        z = (i+1)*RISE
        y = (i-COUNT+.5)*RUN
        b.box(MASON,0,y,(z-.05)/2,15.4,RUN,z-.05)
        b.box(CUT,0,y,z-.036,15.41,RUN+.036,.072)
        for offset in (.043,.079):
            b.box(BASE,0,y-RUN/2+offset,z+.001,15.35,.016,.002)
        for k in range(-4,5):
            b.box(BASE,(k+.5)*1.57,y,z+.001,.009,RUN,.002)
    for s in (-1,1):
        # Side ramps rise inwards at 1:12; each terminates on a flat return.
        b.box(MASON,s*8.65,-1.5,(LANDING-.09)/2,1.9,3,LANDING-.09)
        b.box(CUT,s*8.65,-1.5,LANDING-.055,1.9,3,.11)
        x0, x1 = s*9.6, s*(9.6+12*LANDING)
        b.prism(MASON,[(x0,-.08),(x1,-.08),(x1,0),(x0,LANDING)],-2.08,1.84)
        for y in (-2.90,-1.26):
            for j in range(13):
                x = x0+(x1-x0)*j/12
                z = LANDING*(1-j/12)
                b.tube(RAIL,(x,y,z),(x,y,z+.93),.033)
                b.tube(RAIL,(x,y,z),(x,y,z+.076),.076)
            for h in (.17,.62,.93):
                b.tube(RAIL,(x0,y,LANDING+h),(x1,y,h),.027 if h<.9 else .043)
                if y < -2:
                    b.tube(RAIL,(x0,y,LANDING+h),(s*7.95,y,LANDING+h),.032)
        b.tube(RAIL,(s*7.95,-2.90,LANDING),(s*7.95,-2.90,LANDING+.93),.033)
        b.prism(CUT,[(s*7.37,0),(s*7.37,LANDING+.16),
                     (s*7.73,LANDING+.16),(s*7.73,0)],-1.49,2.98)
    b.finish(SITE+'_Access', ENTRY, .009, parent=root)


def terrace(root, grid):
    b = Batch()
    # One level forecourt. The auditorium is cut into the hillside to the east.
    b.box(PAVING,0,36,-.16,96,116,.32)
    b.box(MASON,0,-12,-1.47,95.98,19.98,2.3)
    floor(root,0,36,96,116)
    for x in (-36,36):
        wall(root,x,-21.9,24,.2,0)
    for x in (-47.92,47.92):
        wall(root,x,-12,.16,19.9,0)
    for s in (-1,1):
        for x in (6.7,7.4,24.5,42.6):
            b.box(BASE,s*x,-12.7,.003,.26,18.55,.006)
        b.box(CUT,s*41.95,24,.08,1.12,51,.16)
        b.box(BASE,s*24.5,71,.002,.24,46,.004)
        b.box(BASE,s*42.6,44,.002,.24,94.5,.004)
    for y in (51,82.4,88.6,93.4):
        b.box(BASE,0,y,.003,96,.21,.006)
    for y in (-19,-13.3,-7.6,-3.41):
        b.box(BASE,0,y,.004,96,.22,.008)
    for i in range(-24,25):
        b.box(METAL,i*1.88,-3.2,.006,1.84,.16,.012)
    b.finish(SITE+'_Apron', COURT, parent=root)
    # Two low retaining courses and a planted batter out to the actual
    # terrain.ts height. Leave a service lane clear of the auditorium.
    ground = Batch()
    # Bury the top of one continuous bank under the lowest surveyed return.
    # The walk surface and grass meet the landscape along the same contour.
    pad = PADS['iw-3-east']
    end_z = pad['bounds'][3]+pad['transition']
    top = math.ceil((-end_z-ANCHOR[1]-math.sin(YAW)*48)/math.cos(YAW))
    def shoulder(x):
        n,w,_ = root.matrix_basis @ Vector((x,top,0))
        return relief(grid,n,-w)-root.location.z
    crest = min(shoulder(x) for x in range(-48,49,4))-.3
    for i in range(24):
        x = -46+4*i
        for y,z in ((94,0),(101,5)):
            ground.box(MASON,x,y+.35,z+1.24,4,.7,2.48)
            ground.box(CUT,x,y+.34,z+2.51,4,.89,.132)
            h0,h1 = z+2.42,z+2.5
            ground.panel(TURF,[(x-2,y+.7,h0),(x+2,y+.7,h0),
                               (x+2,y+2,h1),(x-2,y+2,h1)])
            length,h = (101,5) if y==94 else (top,crest)
            left,right = (x-2,length,h),(x+2,length,h)
            ground.panel(TURF,[(x-2,y+2,h1),(x+2,y+2,h1),
                               right,left])
            if i in (0,23):
                edge,end,height = left if i==0 else right
                side = [(edge,y+.7,0),(edge,end,0),(edge,end,height),
                        (edge,y+2,h1),(edge,y+.7,h0)]
                ground.panel(MASON,side if i else side[::-1])
        ground.panel(MASON,[(right[0],right[1],0),(left[0],left[1],0),left,right])
    ground.box(MASON,0,101.35,2.5,96,.7,5)
    ground.finish(SITE+'_Cut', COURT, .018, parent=root)
    wall(root,0,98.5,96,9,7.5)
    floor(root,0,(103+top)/2,96,top-103,(crest+7.5)/2,slope=(crest-7.5)/(top-103))
    for x in (-47.9,47.9):
        wall(root,x,(103+top)/2,.2,top-103,crest)


def planters(root):
    # Linked sections of the low clipped hedge flanking the entrance ramps.
    b = Batch()
    b.box(BASE,0,0,.11,2,1.32,.22)
    b.box(CUT,0,0,.235,2,1.41,.10)
    rng = Random(32)
    for i in range(5):
        for j in range(3):
            x,y = (i-2)*.4,(j-1)*.4
            b.sphere('IW_Hedge',x,y,.55,.405,.4,rng.uniform(.47,.59),6,3)
            b.sphere('IW_Leaf',x+rng.uniform(-.12,.12),y+rng.uniform(-.15,.15),
                     rng.uniform(.85,.94),.235,.223,.167,5,2)
    spots = []
    for s in (-1,1):
        spots.extend((s*(26.6+2*i),-1.69,0,0) for i in range(7))
        spots.extend((s*(10.72+2*i),-.58,0,0) for i in range(5))
        spots.extend((s*42,2*i,0,math.pi/2) for i in range(24))
    repeats(root,b,'Hedge',spots,COURT)


def letters(root):
    # Original relief strokes in a 12-unit square. No external font or decal.
    strokes = {
        '益': '31-52 91-73 13-b3 54-26 84-a6 37-a7-ab 37-3b 57-5b 87-8b 1b-bb',
        '海': '11-32 14-35 17-29-1b 61-45 53-b3 55-b5-ab-9b 55-4a-ba 37-c7 75-86 78-89',
        '嘉': '11-b1 60-62 32-92 33-93-95-35-33 46-57 86-77 17-b7 19-59-5b-4b 38-2b 79-b9-bb-7b-79',
        '信': '41-15 34-3b 71-82 53-b3 65-a5 67-a7 59-b9-bb-5b-59',
        '里': '21-a1-a7-27-21 24-a4 61-6b 29-a9 1b-bb',
        '楼': '14-54 31-3b 34-18 35-57 61-72 81-86 b1-a2 53-b3 83-56 93-b6 57-c7 86-69-bb a7-99-6b',
        '3': '12-31-81-a3-a4-85-55 85-a7-a9-8b-3b-1a',
        '#': '41-2b a1-8b 14-b4 18-b8',
    }
    b = Batch()
    def glyph(c,x,y,z,size,material):
        def vec(p):
            return Vector(((int(p[0],16)-6)*size/12,(6-int(p[1],16))*size/12))
        for i,line in enumerate(strokes[c].split()):
            path = list(map(vec,line.split('-')))
            for u,v in zip(path,path[1:]):
                direction = (v-u).normalized()*size*(.078 if c=='3' else .036)
                normal = Vector((-direction.y,direction.x))
                start,end = u-direction*.71,v+direction*.71
                b.prism(material,[(x+t.x,z+t.y) for t in
                        (start-normal,end-normal,end+normal,start+normal)],y-i*.0007,.088)
    for i,c in enumerate('益海嘉里楼'):
        glyph(c,(i-2)*2.68,7.414,13.94,1.76,GOLD)
    glyph('3',-21.93,-1.103,6.48,1.14,METAL)
    glyph('#',-21.14,-1.103,6.38,.48,METAL)
    for i,c in enumerate('嘉信楼'):
        glyph(c,-22.04+i*.41,-1.091,5.62,.356,METAL)
    b.finish(SITE+'_Lettering', ENTRY, .009, parent=root)


def entrance_contacts(root):
    wall(root,0,28.42,40,39.16,15)
    wall(root,0,63.7,44.4,31.8,20)
    floor(root,0,4.5,40,9,LANDING)
    for i in range(COUNT):
        floor(root,0,(i-COUNT+.5)*RUN,14.74,RUN,RISE*(i+1))
    for s in (-1,1):
        wall(root,s*30,23.62,20.74,49.1,12.3)
        wall(root,s*42,23,1.38,48,1.42)
        wall(root,s*32.6,-1.69,14,1.41,1.42)
        wall(root,s*14.72,-.58,10,1.4,1.42)
        wall(root,s*7.55,-1.49,.36,2.98,1.36)
        for x in (8.05,16.1):
            wall(root,s*x,1.02,1.56,1.75,5.8)
        for y in (-2.90,-1.26):
            wall(root,s*16.8,y,14.4,.065,2.13)
        floor(root,s*8.65,-1.5,1.9,3,LANDING)
        floor(root,s*16.8,-2.08,1.84,14.4,.6,s*QUARTER,1/12)
        floor(root,s*15,80.15,7.5,2.54,.3)
        floor(root,s*15,81.72,7.5,.62,.15)


def paving(root, x, y, w, d, angle=0):
    b = Batch()
    b.tr = local((x,y,0),angle)
    b.box(PAVING,0,0,-.18,w,d,.36)
    for s in (-1,1):
        b.box(BASE,0,s*(d/2-.7),.002,w,.18,.004)
        b.box(BASE,s*(w/2-.7),0,.003,.18,d,.006)
    b.finish(SITE+'_Paving',root.users_collection[0].name,parent=root)
    floor(root,x,y,w,d,0,angle)


def block(root, x, y, w, d, levels, angle=0, entry=None, style='fins', tiled=True):
    # Four elevations. Each face runs left to right when seen from outside.
    group = root.users_collection[0].name
    origin = local((x,y,0),angle)
    storey = 4.25
    h = storey*levels
    b = Batch()
    b.tr = origin
    b.box(STONE,0,0,h/2,w,d,h)
    b.box(MASON,0,0,.45,w+.1,d+.1,.9)
    b.box(BASE,0,0,.16,w+.23,d+.23,.32)
    b.box(CUT,0,0,.9,w+.24,d+.24,.11)
    for j in range(1,levels+1):
        b.box(PLASTER,0,0,j*storey-.15,w+.51,d+.51,.24)
    wall(root,x,y,w+.24,d+.24,h,angle)
    if tiled:
        roof(root,'Ridge',[(x,y,h+.34,angle)],w+2.1,d+1.95,min(3.15,d*.17))
    else:
        b.box(CUT,0,0,h,w+.7,d+.74,.23)
        for s in (-1,1):
            b.box(STONE,s*(w/2-.1),0,h+.31,.21,d,.62)
            b.box(STONE,0,s*(d/2-.1),h+.31,w,.21,.62)
    for side,(span,offset) in enumerate(((w,d),(d,w),(w,d),(d,w))):
        direction = angle+side*QUARTER
        face = origin @ local(angle=side*QUARTER) @ local((0,-offset/2,0))
        count = max(1,round(span/4.5))
        if entry==side and count%2==0:
            count += 1
        bay = span/count
        poses = []
        for i in range(count):
            u = (i+.5)*bay-span/2
            for j in range(levels):
                if entry==side and i==count//2 and not j:
                    continue
                point = face @ Vector((u,-.065,j*storey+1.01))
                poses.append((*point,direction))
        win = Batch()
        opening = bay*.73
        glazing(win,opening,2.59,3,[1.85])
        for s in (-1,1):
            win.box(CUT,s*(opening/2+.13),-.12,1.29,.19,.39,2.81)
        win.box(PLASTER,0,-.19,2.66,opening+.48,.59,.16)
        if style=='fins':
            for i in (-1,0,1):
                win.box(FIN,i*.32,-.26,1.32,.135,.46,2.68)
            win.box(BRICK,0,-.05,-.45,opening,.12,.69)
        elif style=='brick':
            win.box(BRICK,0,-.025,-.43,opening+.41,.16,.68)
            win.box(CUT,0,-.32,2.8,opening+.61,.86,.11)
        else:
            for i in range(3):
                win.box(METAL,0,-.24,2.07+i*.18,opening,.5,.052,(.24,0,0))
        if poses:
            repeats(root,win,'Window',poses,group)
        if side != entry:
            continue
        b.tr = face @ local((0,-.12,.01))
        glazing(b,min(4,bay*.91),3.42,2,[2.66],True)
        b.box(STONE,0,-1.52,3.88,bay*1.93,3.51,.43)
        b.box(CUT,0,-1.52,4.13,bay*1.97,3.64,.11)
        for s in (-1,1):
            px = s*bay*.76
            b.box(MASON,px,-2.63,.49,.74,.74,1)
            b.box(STONE,px,-2.63,2.33,.55,.55,2.69)
            b.box(LIGHT,s*1.25,-1.37,3.65,.35,.35,.05)
            a,c,_ = b.tr @ Vector((px,-2.63,0))
            wall(root,a,c,.74,.74,3.7,direction)
        b.box(BRICK,0,-3.302,3.875,2.84,.088,.35)
        # Raised metal number on the granite return, no font asset.
        b.box(BASE,-bay*.76,-3.0,1.92,.51,.075,.69)
        for key,p,q in [('a',(-1,2),(1,2)),('b',(1,2),(1,0)),('c',(1,0),(1,-2)),
                        ('d',(1,-2),(-1,-2)),('e',(-1,-2),(-1,0)),
                        ('f',(-1,0),(-1,2)),('g',(-1,0),(1,0))]:
            if key in {'1':'bc','2':'abged','4':'fgbc','5':'afgcd','6':'afgcde'}[SITE[-1]]:
                def point(v):
                    return (-bay*.76+.117*v[0],-3.049,1.92+.12*v[1])
                b.bar(GOLD,point(p),point(q),.047,.044)
    b.finish(SITE+'_Shell',group,.012,parent=root)


def arcade(root, x, y, length, angle, *, embed=0):
    b = Batch()
    b.tr = local((x,y,0),angle)
    b.box(STONE,0,0,4.16,length,4.25,.38)
    b.box(PLASTER,0,0,4.39,length,4.57,.12)
    b.box(BRICK,0,0,4.47,length,4.12,.05)
    n = math.ceil(length/4.2)
    for i in range(n):
        u = length*((i+.5)/n-.5)
        b.box(LIGHT,u,0,3.96,.62,.34,.04)
        for s in (-1,1):
            b.box(STONE,u,s*1.64,1.99,.43,.43,3.98)
            b.box(MASON,u,s*1.64,.32-embed/2,.58,.58,.64+embed)
            a,c,_ = b.tr @ Vector((u,s*1.64,0))
            wall(root,a,c,.58,.58,4,angle)
    b.finish(SITE+'_Arcade',root.users_collection[0].name,.012,parent=root)


def schools():
    # Zhengxin. Four low wings around an open court.
    r = plot('IW01','正信楼',130,-3,'iw-1')
    paving(r,0,0,47,53)
    for s in (-1,1):
        block(r,0,s*17,39,11.5,3,entry=0 if s<0 else 2)
        block(r,s*13.9,0,22.45,11.2,3,QUARTER,style='brick')
    arcade(r,0,0,16.6,0)
    # Two unequal courts opening towards the main building.
    for s,code,title,x,y in [(1,'IW02','学信楼',64,-65),(-1,'IW04','启信楼',-59,-65)]:
        r = plot(code,title,x,y,'iw-2-4-gate')
        paving(r,0,0,67,54)
        block(r,-s*20,0,44 if s>0 else 42,15,4,QUARTER,
              2 if s>0 else 0)
        block(r,s*9,-13,34,17.6,3,entry=2,style='brick')
        block(r,s*19.4,6.3,21,18.8 if s>0 else 21.6,3,QUARTER,
              0 if s>0 else 2,style='shade')
        arcade(r,-s*1.6,7.3,22,0)
    # Zhixin. Diagonal double hall, high monitor and a lower square wing.
    r = plot('IW05','智信楼',-108,54,'iw-5')
    turn = math.radians(35)
    paving(r,-6,2,41,60,turn)
    paving(r,20,-9,31,36)
    block(r,-6,2,53,31,2,turn+QUARTER,2)
    block(r,20,-10,27,28,2,entry=0,style='brick',tiled=False)
    b = Batch()
    b.tr = local((-6,2,0),turn)
    b.box(STONE,0,0,11.1,11,27,4.7)
    for s in (-1,1):
        b.tr = local((-6,2,0),turn) @ local((s*5.55,0,11.8),s*QUARTER)
        glazing(b,24,1.38,14,[])
    b.finish(SITE+'_Monitor',r.users_collection[0].name,parent=r)
    roof(r,'MonitorCap',[(-6,2,13.63,turn+QUARTER)],29,13,1.32)
    # Ruixin. Former sports hall, two roof lanterns, east gallery and annexes.
    r = plot('IW06','睿信楼',-192,-72,'iw-6')
    paving(r,0,0,62,85,turn)
    block(r,0,0,72,52,3,turn+QUARTER,0,'shade')
    for y in (-16,16):
        b = Batch()
        b.tr = local(angle=turn) @ local((0,y,0))
        b.box(MASON,0,0,15.7,9,14,1.61)
        b.box(PLASTER,0,0,16.55,9.42,14.4,.22)
        for s in (-1,1):
            b.tr = local(angle=turn) @ local((s*4.54,y,15.83),s*QUARTER)
            glazing(b,13,.59,9,[])
        b.finish(SITE+'_Rooflight',r.users_collection[0].name,parent=r)
    # Ruixin's three galleries cross the paving edge. The adjacent ground
    # is 6 cm lower. Bury the plinths another 4 cm and keep their tops fixed.
    arcade(r,-17,25,48,turn+QUARTER,embed=.1)
    for x,y,a in [(-36,-30,turn),(48,12,0)]:
        paving(r,x,y,22,42,a)
        block(r,x,y,36,16,2,a+QUARTER,0,'brick')
    arcade(r,31,14,18,turn,embed=.1)
    arcade(r,-24,-24,18,turn,embed=.1)


def climb(r):
    # The upper and lower plazas are tied to the same surveyed pads as xiangan.ts.
    rise = PADS['iw-3']['height']-PADS['iw-2-4-gate']['height']
    b = Batch()
    for j in range(16):
        z = (j+1)*rise/16
        y = -47+.45*(j%8+.5)+(15 if j>=8 else 0)
        b.box(MASON,0,y,z/2-.06,22,.45,z)
        b.box(CUT,0,y,z-.04,22,.46,.08)
        floor(r,0,y,22,.45,z)
    for a,end,h in [(-43.4,-32,rise/2),(-28.4,-22,rise)]:
        b.box(MASON,0,(a+end)/2,h/2-.11,22,end-a,h)
        b.box(PAVING,0,(a+end)/2,h-.055,22,end-a,.11)
        floor(r,0,(a+end)/2,22,end-a,h)
    for s in (-1,1):
        # Ramps flank the stairs. Expansion joints at the level landings.
        for x,w in [(s*17.5,11),(s*11.5,1),(s*23.5,1)]:
            curb = 0 if w>1 else .22
            b.tr = local((x,-37,0),QUARTER)
            b.prism(PAVING if not curb else MASON,
                    [(-15,-.23),(15,-.23),(15,rise+curb),(-15,curb)],0,w)
            b.tr = None
            if curb:
                wall(r,x,-37,w,30,rise+.22)
                for i in range(16):
                    y = -52+2*i
                    h = i*rise/15+.22
                    b.tube(RAIL,(x,y,h),(x,y,h+.88),.046,n=7)
                for h in (.76,1.1):
                    b.tube(RAIL,(x,-52,h),(x,-22,h+rise),.043,n=7)
            else:
                floor(r,x,-37,w,30,rise/2,slope=rise/30)
        for i in range(11):
            y = -51+2.8*i
            b.box(LIGHT,s*10.984,y,(y+52)*rise/30+.105,.04,.37,.09)
        for y in (-45.2,-30.2):
            z = 0 if y<-40 else rise/2
            x = 7.25*s
            for j in range(3):
                a = y-1.575+j*1.575
                h = z+rise*(1+3.5*j)/16
                b.tube(RAIL,(x,a,h),(x,a,h+.94),.04)
            b.tube(RAIL,(x,y-1.8,z+1.01),(x,y+1.8,z+rise/2+.995),.041)
            wall(r,x,y,.09,3.6,4)
    b.finish('IW_GrandStair','西门广场',.008,parent=r)


def palms(r):
    # Tapered trunks and folded, drooping pinnae, linked along the pool.
    b = Batch()
    b.lathe(TREE,0,0,[(0,.31),(.56,.24),(4,.16),(6.1,.21),(6.28,.34),(6.7,.23)],10)
    for i in range(12):
        b.tr = local(angle=i*2.4)
        length = 2.23+.54*math.cos(i*4)
        def spine(t):
            return (length*t,0,6.56+(1.47+(i%4)*.5)*t-2.75*t*t)
        for j in range(6):
            a,c = spine(j/6),spine((j+1)/6)
            b.tube('IW_Hedge',a,c,.048,n=5,caps=False)
            for s in (-1,1):
                w = s*(.18+.44*math.sin((j+.4)*math.pi/6))
                pts = [a,(a[0]+.47,w,a[2]-.32),(c[0]+.24,w*.96,c[2]-.46),c]
                mat = 'IW_Hedge' if i%3 else 'IW_Leaf'
                b.panel(mat,pts)
                b.panel(mat,pts[::-1])
    poses = []
    for s in (-1,1):
        for j in range(4):
            y = -77+j*8
            poses.append((s*10,y,0,.91*j+s))
            wall(r,s*10,y,1.8,1.8,.4)
    b.tr = None
    b.box(BASE,0,0,.125,1.9,1.9,.25)
    b.box(TURF,0,0,.26,1.67,1.67,.07)
    repeats(r,b,'Palm',poses,'西门广场')


def parking(r):
    b = Batch()
    # Covered two-wheeler bays. Tyres on the paving and stems to the handlebars.
    for x in (-5.5,0,5.5):
        b.box(METAL,x,.95,1.29,.12,.14,2.58)
        b.bar(METAL,(x,.95,1.7),(x,-.81,2.68),.1,.11)
        b.box(METAL,x,0,2.58,.14,3.1,.12,(-.12,0,0))
    b.box(BASE,0,0,2.69,12.2,3.12,.099,(-.12,0,0))
    for i in range(31):
        b.box(RAIL,(i-15)*.4,0,2.747,.037,3.12,.025,(-.12,0,0))
    for i in range(13):
        b.box(PLASTER,i-6,0,.005,.05,2.48,.01)
    for x in (-3,3):
        b.box(LIGHT,x,-.53,2.61,2,.18,.05)
    racks = [(s*20,-66,0,s*QUARTER) for s in (-1,1)]
    repeats(r,b,'BikePort',racks,'西门停车区')
    for x,y,_,a in racks:
        wall(r,x,y,2.4,12,2.8)
    for i,paint in enumerate((FIN,PLASTER,METAL)):
        bike = Batch()
        for y in (-.63,.64):
            for j in range(12):
                points = [(0,y+.226*math.cos(k*math.pi/6),.281+.226*math.sin(k*math.pi/6))
                          for k in (j,j+1)]
                bike.tube(METAL,*points,.055,n=6,caps=False)
            bike.tube(RAIL,(-.082,y,.281),(.082,y,.281),.128,n=9)
        bike.box(paint,0,.34,.503,.41,.81,.326)
        bike.box(METAL,0,-.151,.309,.42,.61,.11)
        bike.box(METAL,0,.32,.697,.45,.76,.113)
        bike.bar(paint,(0,-.38,.32),(0,-.68,1.04),.34,.18)
        bike.bar(RAIL,(0,-.63,.28),(0,-.54,.52),.095,.112)
        bike.tube(METAL,(-.365,-.67,1.04),(.365,-.67,1.04),.036)
        bike.box(LIGHT,0,-.78,.99,.21,.07,.116)
        repeats(r,bike,'Moped',[(s*20,-71.5+j,0,s*QUARTER+.06*(j%3))
                              for s in (-1,1) for j in range(i,12,3) if j not in (3,7,8)],
                '西门停车区')


def west_gate():
    r = plot('IW07','西门',0,0,'iw-2-4-gate')
    paving(r,0,-72,46,40)
    paving(r,0,-101,30,18)
    paving(r,0,-49.5,22,5)
    b = Batch()
    b.box(BASE,0,-65,.17,9,21,.34)
    b.box(POOL,0,-65,.361,8.36,20.36,.065)
    wall(r,0,-65,9,21,.44)
    for s in (-1,1):
        b.box(CUT,4.35*s,-65,.4,.3,21,.2)
        b.box(CUT,0,-65+10.35*s,.4,8.4,.3,.2)
        b.box(MASON,0,-65+s*9.4,.66,5.5,.74,.68)
        b.box(BASE,0,-65+s*9.4,1.03,5.73,.95,.09)
        for x in (6,13,15):
            b.box(CUT,x*s,-70,.003,.25,38,.006)
        x = 10.84*s
        b.box(MASON,x,-87,.35,2.28,2.56,.7)
        b.box(BASE,x,-87,2.55,1.81,2.15,4.05)
        for h in (.77,4.58):
            b.box(CUT,x,-87,h,2.13,2.35,.2)
        for i in range(4):
            b.box(BASE,x,-87,4.77+.17*i,2.19+i*.28,2.47+i*.29,.18)
        b.box(CUT,x,-87,5.41,3.22,3.45,.09)
        b.box(LIGHT,x,-88.09,3.55,.29,.07,1.47)
        wall(r,x,-87,2.28,2.56,5.44)
        # Retracted scissor fence leaves both central lanes open.
        for i in range(9):
            u = s*(6.47+i*.33)
            b.box(METAL,u,-87,.82,.065,.26,1.59)
            b.tube(BASE,(u,-87.2,.114),(u,-86.8,.114),.114,n=8)
            for z in (.14,.79):
                b.bar(RAIL,(u,-87.17,z),(u+.33*s,-87.17,z+.7),.046,.05)
                b.bar(RAIL,(u,-87.22,z+.7),(u+.33*s,-87.22,z),.046,.05)
        wall(r,8*s,-87,3.3,.46,1.65)
    b.finish('IW_GatePosts','西门广场',.019,parent=r)
    booth = Batch()
    booth.box(STONE,0,0,1.66,4.5,5.1,3.32)
    booth.box(MASON,0,0,.43,4.71,5.28,.86)
    booth.box(BRICK,0,0,3.21,4.84,5.46,.37)
    booth.box(CUT,0,0,3.46,5.52,6,.19)
    booth.box(BASE,0,0,3.68,5.33,5.81,.26)
    for side in range(4):
        booth.tr = local(angle=side*QUARTER) @ local((0,-(2.32 if side%2 else 2.62),.98))
        glazing(booth,3.68,1.84,3,[1.43])
        booth.box(LIGHT,0,-.18,2.36,1.34,.19,.056)
    repeats(r,booth,'Lodge',[(16*s,-86,0,0) for s in (-1,1)],'西门广场',.018)
    for s in (-1,1):
        wall(r,s*16,-86,4.7,5.28,3.78)
    climb(r)
    palms(r)
    parking(r)
    paths(r)


def runtime():
    # Only the export copy is flattened. Source bevels, linked meshes and
    # preview textures stay editable in the saved Blender file.
    for mat in B.data.materials:
        if not mat.node_tree:
            continue
        tree = mat.node_tree
        shader = tree.nodes.get('Principled BSDF')
        if shader:
            for key in ('Base Color','Normal'):
                for link in shader.inputs[key].links:
                    tree.links.remove(link)
            shader.inputs['Base Color'].default_value = mat.diffuse_color
    for root in [o for o in B.context.scene.objects if o.type=='EMPTY']:
        B.ops.object.select_all(action='DESELECT')
        parts = list(root.children)
        for part in parts:
            part.modifiers.clear()
            # A missing colour channel would otherwise turn that part black on join.
            if not part.data.color_attributes:
                import numpy as np
                color = part.data.color_attributes.new(name='Tone',type='BYTE_COLOR',domain='POINT')
                color.data.foreach_set('color',np.ones(4*len(color.data),dtype='f'))
                part.data.color_attributes.active_color = color
            part.select_set(True)
        active = parts[0]
        B.context.view_layer.objects.active = active
        active.data = active.data.copy()
        B.ops.object.join()
        active.name = root.name+'_Runtime'
    (ROOT/'art/exports').mkdir(exist_ok=True)
    export('InformaticsWest')


def paths(r):
    # Keep the secondary passages clear of the bike racks.
    paving(r,-24.25,-68,2.5,25)
    paving(r,26.75,-68,7.5,25)
    paving(r,-112.75,-65,40.5,7)
    b = Batch()
    # Recessed lane dividers and reflectors on the gate approach.
    for s in (-1,1):
        for j in range(4):
            b.box(PLASTER,s*5,-94.25-j*4,.004,.12,2.25,.008)
        for j in range(7):
            b.box(PLASTER,s*(.8+1.74*j),-94,.005,.88,2.5,.01)
    b.finish('IW_Approach','西门广场',parent=r)

    # Stone causeway to the higher Zhengxin court. The cut is deepest
    # where the western service lane falls away from its north edge.
    upper = B.data.objects['IW03_YihaiKerry']
    paving(upper,-60.25,36,24.5,6)
    dz = PADS['iw-1']['height']-PADS['iw-3']['height']
    b = Batch()
    b.tr = local((48,1.35,0))
    for start,end,h0,h1 in [(0,34,0,dz),(34,58.5,dz,dz)]:
        b.prism(MASON,[(start,-2.6),(end,-2.6),(end,h1-.13),(start,h0-.13)],0,4.8)
        b.prism(PAVING,[(start,h0-.13),(end,h1-.13),(end,h1),(start,h0)],0,4.9)
        floor(upper,48+(start+end)/2,1.35,4.9,end-start,(h0+h1)/2,
              -QUARTER,(h1-h0)/(end-start))
        for s in (-1,1):
            y = s*2.32
            for i in range(math.ceil((end-start)/2)):
                t = i/math.ceil((end-start)/2)
                x,h = start+t*(end-start),h0+t*(h1-h0)
                b.box(BASE,x,y,h+.49,.104,.104,.98)
            for h in (.27,.68,1.02):
                b.tube(RAIL,(start,y,h0+h),(end,y,h1+h),.043,n=6)
    for s in (-1,1):
        wall(upper,77.25,1.35+s*2.32,58.5,.11,dz+1.02)
    b.finish('IW_Causeway',COURT,parent=upper)

    lamp = Batch()
    lamp.lathe(BASE,0,0,[(0,.27),(.17,.27),(.28,.18),(.88,.18),(1,.11),(4.48,.069)],9)
    lamp.lathe(LIGHT,0,0,[(4.48,.11),(4.61,.29),(5.03,.34)],9)
    lamp.lathe(METAL,0,0,[(5.03,.44),(5.12,.44),(5.36,.09)],9)
    for s in (-1,1):
        lamp.box(METAL,s*.29,0,4.83,.037,.046,.49)
    for owner,spots in [(r,[(s*13.6,y) for s in (-1,1) for y in (-91,-78,-54)]),
                        (upper,[(s*27,y) for s in (-1,1) for y in (-20,-5,85)])]:
        repeats(owner,lamp,'Lamppost',[(x,y,0,0) for x,y in spots],COURT)
        for x,y in spots:
            wall(owner,x,y,.47,.47,5.35)

    # Flanking green strips with stone coping and small shade trees.
    rng = Random(9)
    tree = Batch()
    tree.box(MASON,0,0,.22,3.2,4.8,.44)
    tree.box(CUT,0,0,.43,3.33,4.95,.11)
    tree.box(TURF,0,0,.51,3.04,4.62,.08)
    tree.tube(TREE,(0,0,.5),(.11,.03,3.68),.23,.124,8)
    for i in range(7):
        a = i*2.4
        x,y = 1.34*math.cos(a),1.34*math.sin(a)
        h = rng.uniform(3.44,4.97)
        tree.tube(TREE,(.07,0,2.06),(.81*x,.81*y,h),.09,.045,6)
        for j in range(3):
            tree.sphere('IW_Leaf' if j==2 else 'IW_Hedge',x+.5*math.cos(j*2.1),
                        y+.55*math.sin(j*2.1),h+j*.44,1.03,1.02,1.13,7,4)
    for owner,spots in [(r,[(s*24,y) for s in (-1,1) for y in (-89,-83,-53)]),
                        (upper,[(45,y) for y in (7,21,49,67,79)]+[(-45,67),(-45,79)])]:
        repeats(owner,tree,'ShadeTree',[(x,y,0,i*math.pi) for i,(x,y) in enumerate(spots)],COURT)
        for x,y in spots:
            wall(owner,x,y,3.33,4.95,4.6)


def surfaces():
    # campus.ts uses metres for the maps, engine.ts multiplies albedo by 1.9.
    for name,key,w,h in [(STONE,'campus-granite',4.16,3.57),
                         (ROOF,'campus-roof',2.16,2.33),(BRICK,'campus-brick',1.91,1.49),
                         (MASON,'masonry',3.5,3.5),(CUT,'cut',1.63,1.63),
                         (PAVING,'sidewalk',3.6,3.6),(TURF,'grass',3.8,3.8),
                         ('IW_Hedge','grass',1.4,1.4),('IW_Leaf','grass',1.4,1.4)]:
        mat = B.data.materials[name]
        tree = mat.node_tree
        coords = tree.nodes.new('ShaderNodeTexCoord')
        scale = tree.nodes.new('ShaderNodeVectorMath')
        scale.operation = 'MULTIPLY'
        scale.inputs[1].default_value = (1/w,1/h,1)
        tex = tree.nodes.new('ShaderNodeTexImage')
        tex.image = (B.data.images.get(f'{key}.webp') or
                     B.data.images.load(str(ROOT/f'public/materials/{key}.webp')))
        tex.image.filepath = f'//../public/materials/{key}.webp'
        mult = tree.nodes.new('ShaderNodeVectorMath')
        mult.operation = 'MULTIPLY'
        mult.inputs[1].default_value = [1.9*c for c in mat.diffuse_color[:3]]
        coords.location,scale.location = (-1250,300),(-1050,300)
        tex.location,mult.location = (-830,300),(-500,300)
        tree.links.new(coords.outputs['UV'],scale.inputs[0])
        tree.links.new(scale.outputs[0],tex.inputs[0])
        tree.links.new(tex.outputs[0],mult.inputs[0])
        tree.links.new(mult.outputs[0],tree.nodes['Principled BSDF'].inputs['Base Color'])
        if name==ROOF:
            # Project normals store roughness in B. Restore the blue normal
            # component for the Blender preview instead of treating it as height.
            normal = tree.nodes.new('ShaderNodeTexImage')
            normal.image = B.data.images.load(str(ROOT/'public/materials/campus-roof-n.webp'))
            normal.image.filepath = '//../public/materials/campus-roof-n.webp'
            normal.image.colorspace_settings.name = 'Non-Color'
            restore = tree.nodes.new('ShaderNodeVectorMath')
            restore.operation = 'MAXIMUM'
            restore.inputs[1].default_value = (0,0,1)
            bump = tree.nodes.new('ShaderNodeNormalMap')
            normal.location,restore.location,bump.location = (-970,-120),(-680,-120),(-450,-120)
            tree.links.new(scale.outputs[0],normal.inputs[0])
            tree.links.new(normal.outputs[0],restore.inputs[0])
            tree.links.new(restore.outputs[0],bump.inputs['Color'])
            tree.links.new(bump.outputs[0],tree.nodes['Principled BSDF'].inputs['Normal'])


def build():
    base()
    register({VENT:('303b41',.53,.2),GOLD:('a66a2a',.34,.42),TURF:('94ad62',.86),
              TREE:('70513c',.88),POOL:('346669',.11,.38),
              'IW_Hedge':('657238',.88),'IW_Leaf':('97a14d',.77),
              FIN:('82392f',.55,.1),PAVING:('ada99f',.8),
              BASE:('606264',.76),RAIL:('bec8cb',.26,.78)})
    # Muted fired tile in the west campus photographs.
    B.data.materials[ROOF].diffuse_color = (.28,.179,.129,1)
    glass = B.data.materials[GLASS].node_tree.nodes['Principled BSDF']
    glass.inputs['Coat Weight'].default_value = .42
    glass.inputs['Coat Roughness'].default_value = .084
    grid = json.loads((ROOT/'src/scene/survey.json').read_text())
    root = plot('IW03','YihaiKerry',0,0,'iw-3')
    wings(root)
    gallery(root)
    auditorium(root)
    letters(root)
    roof(root,'Aisles',[(x,24,12.68,0) for x in (-29.5,29.5)],23.8,50.7,2.9)
    roof(root,'GalleryRoof',[(0,26.7,15.33,0)],57.8,42.6,2.9)
    roof(root,'EastRoof',[(0,53.43,17.69,0)],46,53.46,2.12)
    roof(root,'Crown',[(0,45,20.21,0)],34.4,53.6,3.34)
    stairs(root)
    terrace(root,grid)
    planters(root)
    entrance_contacts(root)
    schools()
    west_gate()
    surfaces()
    # The factory Shading workspace stores the desktop's Documents path.
    for screen in B.data.screens:
        for area in screen.areas:
            for space in area.spaces:
                if space.type == 'FILE_BROWSER' and space.params:
                    space.params.directory = b'//'
    for area in B.context.screen.areas:
        if area.type == 'VIEW_3D':
            space = area.spaces.active
            space.clip_end = 5000
            space.region_3d.view_location = root.matrix_basis @ Vector((0,28,9))
            space.region_3d.view_distance = 92
            space.region_3d.view_rotation = (root.matrix_basis.to_3x3() @
                                             Vector((-.4,1,-.4))).to_track_quat('-Z','Y')
    if FILE.exists():
        previous = ROOT/'.work/informatics-west'/datetime.now().strftime('%Y%m%d-%H%M%S-%f')
        previous.mkdir(parents=True)
        shutil.copy2(FILE,previous/FILE.name)
    B.ops.wm.save_as_mainfile(filepath=str(FILE),compress=True,relative_remap=False)
    B.ops.wm.open_mainfile(filepath=str(FILE),load_ui=False,use_scripts=False)
    runtime()


if __name__ == '__main__':
    build()
