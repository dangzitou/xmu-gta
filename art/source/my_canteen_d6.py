"""D6 dining hall on the Sepang campus. One Blender unit is one metre.

Centre and orientation follow OSM way 616495469. The sections, pier
spacing and terrace depths are estimates from the construction photograph
and the campus plan. See docs/previews/my-arcades/survey.md.
"""
from math import cos, sin, hypot, atan2, pi
from pathlib import Path
import json
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from sepang import (Batch, BRICK, CUT, GLASS, LEAF, LIGHT, METAL, PLASTER,
                    SLAT, STONE, f, finish, put)


# Local u runs to the southeast, v to the northeast. The split colonnade
# faces southwest. World X points north and world Z points east in glTF.
X, Z, BASE = 515.05, 266.93, 1.25
AZ = 42*pi/180
C, S = cos(AZ), sin(AZ)
TURN = -pi/2-AZ
A, B = 27.85, 35.75
RIM = (.68,.69,.66)
LIGHT_STONE = (.85,.84,.81)
DARK = (.5,.52,.56)
COPPER = (.64,.49,.34)
N = 80
UPPER_BAY = N + N//2
columns, fins, lamps = [], [], []


def point(u, v):
    return X+v*C-u*S, Z+v*S+u*C


def oval(t, inset=0):
    return (A-inset)*sin(t), -(B-inset)*cos(t)


def segment(m, material, p, q, bottom, top, depth, color=1):
    u, v = p
    du, dv = q[0]-u, q[1]-v
    m.box(material, u+du/2, v+dv/2, (bottom+top)/2,
          hypot(du, dv), depth, top-bottom, (0,0,atan2(dv,du)), color)



def stripes(m, outline, height, pitch, count, color):
    # Split the top face along the grey paving bands. No coplanar decal,
    # raised strip or extra collision step between the arches.
    def clip(poly, edge, side):
        out = []
        for a, b in zip(poly, poly[1:]+poly[:1]):
            if side*(a[0]-edge) >= 0:
                out.append(a)
            if (a[0]-edge)*(b[0]-edge) < 0:
                k = (edge-a[0])/(b[0]-a[0])
                out.append((edge,a[1]+k*(b[1]-a[1])))
        return out

    cuts = [pitch*i+j for i in range(-count,count+1) for j in (-.245,.245)]
    for i, (a,b) in enumerate(zip([-40]+cuts, cuts+[40])):
        part = clip(clip(outline,a,1),b,-1)
        m.add(STONE,[(u,v,height) for u,v in part],
              [(0,j,j+1) for j in range(1,len(part)-1)],
              color=(.49,.5,.47) if i%2 else color)

def slab(m, material, outline, bottom, top, color=1, paving=None):
    # A closed, convex floor with a shared edge for each curved bay.
    n = len(outline)
    edges = [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    faces = edges + [(0,i+1,i) for i in range(1,n-1)]
    if paving:
        stripes(m, outline, top, *paving, color)
    else:
        faces += [(n,n+i,n+i+1) for i in range(1,n-1)]
    m.add(material, [(u,v,h) for h in (bottom,top) for u,v in outline], faces, color=color)


def lip(m, material, inset, bottom, top, color=1, first=0, last=N):
    # Outer face only. Horizontal caps are part of the storey slabs.
    points = [(*oval(i*2*pi/N,inset),h) for i in range(first,last+1) for h in (bottom,top)]
    m.add(material, points, [(j,j+2,j+3,j+1) for j in range(0,len(points)-2,2)], color=color)


def deck(m, material, inset, bottom, top, color=1, paving=None):
    slab(m, material, [oval(i*2*pi/N,inset) for i in range(N)], bottom, top, color, paving)


def screen(m, inset, foot, head, floor):
    # One glazed pane and a recessed transom per bay. The u coordinate
    # indexes the window, so the blinds do not break at the oval's ends.
    for i in range(N):
        t, w = i*2*pi/N, 2*pi/N
        p, q = oval(t, inset), oval(t+w, inset)
        frame, rail = oval(t, inset-.052), oval(t+w, inset-.052)
        if floor == 0 and (34 <= i <= 44 or 58 <= i <= 60):
            segment(m, BRICK, p, q, foot-.12, head+.08, .15)
            for j in range(5):
                mid = head-.66+j*.114
                segment(m, METAL, frame, rail, mid, mid+.053, .12)
        else:
            index = (i if i < N/2 else i-N) + N*floor
            verts = [(*p,foot),(*q,foot),(*q,head),(*p,head)]
            m.panel(GLASS, verts, [(index-.47,0),(index+.47,0),
                                   (index+.47,head-foot),(index-.47,head-foot)])
            segment(m, METAL, frame, rail, head-.65, head-.58, .085)
        u, v = frame
        m.box(METAL, u,v,(head+foot)/2,.082,.092,head-foot+.06,(0,0,t))
        if floor == 0 and (i < 3 or i >= N-3 or 8 <= i <= 11):
            for a in (.09,.91):
                m.box(METAL, u+(rail[0]-u)*a, v+(rail[1]-v)*a, 1.21,
                      .045,.15,.61,(0,0,t),color=COPPER)
    lip(m, PLASTER, inset-.1, head-.02, head+.18)
    lip(m, STONE, inset-.09, foot-.20, foot+.01, DARK)


def handrail(m, inset, level, first=0, last=N):
    for i in range(first,last):
        a, b = oval(2*pi*i/N,inset), oval(2*pi*(i+1)/N,inset)
        m.box(METAL,*a,level+.49,.055,.055,1.04)
        for z in (.14,.53,1):
            segment(m, METAL, a,b, level+z-.025,level+z+.025,.052)


def blade():
    # The broad vertical fins have a round nose, not a square footprint.
    m = Batch()
    outline = [(.25*cos(i*pi/6), -.82+.25*sin(i*pi/6)) for i in range(6,13)]
    slab(m, PLASTER, outline+[(.25,1.07),(-.25,1.07)], .016,8.81)
    return m


def linked_fin(t):
    u, v = oval(t, 1.23)
    angle = atan2(B*sin(t),A*cos(t))
    x, z = point(u, v)
    put('Blade', blade, 'CanteenD6', x,z,BASE,TURN+angle)
    fins.append([u,v,angle])


def pier(m, u, v, height, radius=.36):
    m.tube(PLASTER,(u,v,.01),(u,v,height),radius,n=12)
    m.tube(STONE,(u,v,.01),(u,v,.19),radius+.036,n=12,color=RIM)
    m.tube(PLASTER,(u,v,height-.18),(u,v,height),radius+.04,n=12)
    columns.append([u,v,radius+.036])

def landing(m):
    # Near the D3 approach a short, level lintel carries the campus
    # enamel sign. This element follows the south frontage, not the axis.
    def local(x, z):
        return (z-Z)*C-(x-X)*S, (x-X)*C+(z-Z)*S

    def box(material,x,z,y,w,d,h,color=1):
        m.box(material,*local(x,z),y,w,d,h,(0,0,AZ),color)

    for z in (261.72,268.28):
        u,v = local(483.81,z)
        pier(m,u,v,4.14,.265)
        box(PLASTER,484.56,z,4.13,.36,2.24,.27)
    box(PLASTER,483.55,265,3.72,7.16,.56,1.02)
    box(STONE,483.55,265,3.18,7.28,.68,.092,DARK)
    box(LIGHT,483.9,265,3.12,4.7,.075,.075)


def lower(m):
    # The plinth, recessed shop fronts and split colonnade share a frame.
    deck(m, STONE, -1.62,-.24,.04, LIGHT_STONE, (1.86,10))
    deck(m, CUT, 5.02,.04,.19, DARK)
    screen(m, 5.2, .17,4.05,0)
    deck(m, PLASTER, 2.05,4.14,4.62)
    lip(m, STONE, 2,4.15,4.23,RIM)
    screen(m, 2.29,4.78,8.42,1)
    deck(m, PLASTER, 0,8.49,8.96, paving=(1.73,14))
    lip(m, STONE, -.04,8.89,8.985,RIM)
    lip(m, PLASTER, -.03,8.56,8.82)
    handrail(m,.37,8.96)
    landing(m)
    for side in (-1,1):
        for i in range(6):
            linked_fin(side*(14+4.5*i)*pi/180)
        for deg in (9,59,99,114,131,148,168):
            u,v = oval(side*deg*pi/180,1.15)
            pier(m,u,v,8.64,.285)
        # Tall columns continue past both storeys to the roof beams.
        # Keep the west row inside the external stair.
        for i in range(5):
            v = -14+i*3.25
            u = side*(24.68 if side < 0 else 26.25)*(1-(v/B)**2)**.5
            pier(m,u,v,14.065,.295)
            if i:
                segment(m,PLASTER,previous,(u,v),13.6,14.04,.38)
            previous = u,v
    # Lighting positions are exported for the existing two-channel map.
    for i in range(20):
        a = i*2*pi/20
        u,v = oval(a,3.72)
        lamps.append([u,v])
        m.box(METAL,u,v,4.095,.86,.51,.095,(0,0,a))
        m.box(LIGHT,u,v,4.037,.69,.37,.04,(0,0,a))


def roof(m):
    # A smaller semicircular canopy, an open floor and an upper lattice
    # seen during construction. Model the returns under the overhang too.
    arc = [(19*sin(i*pi/44), -4.1-19.1*cos(i*pi/44)) for i in range(-22,23)]
    slab(m, PLASTER, arc,12.76,13.15)
    for i,(a,b) in enumerate(zip(arc,arc[1:])):
        segment(m,STONE,a,b,13.12,13.32,.26,RIM)
        if i%2 == 0:
            segment(m,LIGHT,a,b,12.7,12.78,.132)
    for i in (-5,-3,-1,1,3,5):
        u, v = 18.2*sin(i*pi/12), -4.1-18.4*cos(i*pi/12)
        m.tube(PLASTER,(u,v,8.93),(u,v,12.85),.24,n=12)
    # No painted grille. Each beam has depth and catches its own shadow.
    for i in range(15):
        m.box(PLASTER, (i-7)*3.97, -6.55,13.98,.26,16.2,.55)
    for i in range(4):
        m.box(PLASTER,0,-14.5+i*5.3,14.1,55.96,.28,.46)
    for side in (-1,1):
        m.box(PLASTER,side*27.87,-6.55,14.27,.34,16.5,.41)
        m.box(PLASTER,0,-6.55+side*8.08,14.27,56.04,.34,.41)
    # The warm panels hang below the southwest beam, seen in the
    # morning photograph. Keep the breaks aligned with the cross beams.
    for i in range(-4,4):
        m.box(LIGHT,(i+.5)*3.97,-14.5,13.66,3.69,.16,.44)
    m.box(CUT,0,-6.55,14.06,55.47,15.85,.095,color=DARK)
    for u in (-17,-10,10,17):
        m.box(PLASTER,u,-9.8,13.58,.34,.34,1.07)


def high_window(m, index, u, v, y, width, depth, height):
    # Give the shop fronts and service doors the same one-light-per-pane
    # convention as the curtain wall. Reserve a separate run of indices
    # so the dining-room projection stops below the open terrace.
    first = len(m.f)
    m.box(GLASS,u,v,y,width,depth,height)
    for j in range(first, len(m.f)):
        m.UV[j] = [(UPPER_BAY+index+.94*(m.v[k][0]-u)/width,
                    m.v[k][2]-y+height/2) for k in m.f[j]]


def service_tower():
    m = Batch()
    m.box(BRICK,0,0,13.76,9.32,11.8,9.58)
    for side in (-1,1):
        for foot in (-1,1):
            m.box(PLASTER,side*4.59,foot*5.83,13.76,.57,.57,9.58)
        # Recessed louvres and glazed service doors face the side deck.
        for y in (10.12,14.38):
            m.box(METAL,side*4.69,-2.25,y+.33,.11,2.7,2.35)
            for j in range(12):
                m.box(PLASTER,side*4.8,-2.25,y-.49+.15*j,.18,2.5,.049)
        for j in range(3):
            high_window(m, (8 if side < 0 else 11)+j, 1.31*(j-1),side*5.936,10.29,1.22,.08,2.56)
        m.box(PLASTER,0,side*6,11.74,4.06,.74,.21)
    for h in (13.03,16.88,18.21):
        m.box(PLASTER,0,0,h,9.72,12.16,.34)
    m.box(CUT,0,0,18.57,9.95,12.37,.21,color=RIM)
    return m


def upper(m):
    for u in (-10.55,10.55):
        put('Tower',service_tower,'CanteenD6',*point(u,13.2),BASE,TURN)
    m.box(BRICK,0,9.9,10.89,35,16.6,3.86)
    m.box(PLASTER,0,10.05,12.91,35.95,17.21,.28)
    m.box(CUT,0,1.1,9.64,34,.85,1.37,color=DARK)
    for i in range(8):
        u = (i-3.5)*4.18
        high_window(m, i, u,1.52,10.91,3.97,.22,2.23)
        m.box(LIGHT,u,1.05,12.16,3.75,.32,.23)
        m.box(PLASTER,u+2.04,1.13,10.9,.21,.78,3.86)
    # Low slatted screen between the two stair towers.
    for u in (-5.87,5.87):
        m.box(PLASTER,u,7.1,14.45,.18,.36,2.8)
    for i in range(9):
        m.box(PLASTER,0,7.1,13.2+i*.31,11.62,.32,.18)
    roof(m)

# Estimated northwest access stair. Keep each riser below 17 cm so a
# capped running frame can still advance by two treads at once.
stair = dict(u=-26.42, start=-13.4, end=-3.5, tread=.31, count=27,
             half=.82, top=4.62, bottom=.04)


def west_stair(m):
    u, v, start, tread = stair['u'], stair['start'], stair['bottom'], stair['tread']
    steps, width = stair['count'], 2*stair['half']
    top, end = stair['top'], stair['end']
    h = (top-start)/steps
    last = v+steps*tread
    for i in range(steps):
        y = v+(i+.5)*tread
        z = start+(i+1)*h
        m.box(STONE,u,y,z-(h+.15)/2,width,tread,h+.15,color=RIM)
        m.box(METAL,u,y-tread/2-.006,z-.021,width,.016,.042)
    m.box(STONE,u+.255,(last+end)/2,top-.163,width+.51,end-last,.326,color=RIM)
    for side in (-1,1):
        a = u + side*(width/2-.045)
        m.bar(PLASTER,(a,v,start-.07),(a,last,top-.07),.09,.24)
        for j in range(0,steps+1,3):
            y,z = v+j*tread,start+h*j
            m.box(METAL,a,y,z+.54,.062,.062,1.2)
        for rail in (.55,1.12):
            m.bar(METAL,(a,v,start+rail),(a,last,top+rail),.058,.068)
            m.box(METAL,a,(last+end)/2,top+rail,.058,end-last,.068)
            if side == 1:
                m.box(METAL,u,end,top+rail,width,.058,.068)
        m.box(METAL,a,end,top+.56,.064,.064,1.12)
        m.box(PLASTER,a,(end+last)/2,top/2,.2,.34,top)


def vines(m, line, level, scale):
    # Small folded leaves along the exposed edge. Stagger their ends so
    # the broken silhouette and the alternating sunlit faces read at grade.
    from random import Random
    rng = Random(614)
    for a,b in zip(line,line[1:]):
        dx,dy = b[0]-a[0],b[1]-a[1]
        n = max(2,round(hypot(dx,dy)*3.9))
        ux,uy = dx/hypot(dx,dy),dy/hypot(dx,dy)
        for k in range(n):
            t = (k+rng.random())/n
            x,y = a[0]+t*dx, a[1]+t*dy
            width = rng.uniform(.09,.27)
            drop = (.32+.14*sin(3*x)+rng.random()**2*.61)*scale
            tilt = rng.uniform(-.19,.19)
            def tip(u,v,z):
                return (x+u*ux+v*uy,y+u*uy-v*ux,level+z)
            tint = rng.uniform(.64,1.24)
            edge = width*(.43 if drop > .57*scale else .79)
            m.add(LEAF,[tip(-width,-.06,.01),tip(0,.14,.09),tip(width,-.06,.01),
                        tip(-edge*.82,.16,-drop*.44),tip(tilt*.18,.27,-drop*.38),
                        tip(edge,.14,-drop*.4),tip(tilt,.21,-drop)],
                  [(3,4,1,0),(4,5,2,1),(6,4,3),(6,5,4)],
                  color=(.84*tint,tint,.77*tint))


def table():
    # A linked canteen table with two timber benches and steel trestles.
    m = Batch()
    m.box(STONE,0,0,.772,3.08,.83,.068,color=(.83,.7,.52))
    for side in (-1,1):
        m.box(SLAT,0,side*.78,.452,3,.33,.072)
        m.box(METAL,side*1.13,0,.23,.09,.1,.46)
        m.box(METAL,side*1.13,0,.596,.088,.102,.306)
        m.box(METAL,side*1.13,0,.394,.092,1.63,.085)
        m.box(METAL,side*1.13,0,.05,.092,1.6,.1)
    return m


def terrace(m):
    for v, count in [(-3,8),(-5.8,8),(-8.6,8),(-11.4,7),(-14.2,6),(-17,5)]:
        for k in range(count):
            u = (k-(count-1)/2)*3.67
            if abs(u)<1.5:
                continue
            put('Table',table,'CanteenD6',*point(u,v),BASE+8.96,TURN)
    for u in (-11.9,-6.1,0,6.1,11.9):
        m.box(PLASTER,u,-.25,10.95,.34,.38,4)
    for i in range(-5,6):
        v = -4.1-19.1*(1-(i*3.35/19)**2)**.5
        m.box(PLASTER,i*3.35,(v-4.1)/2,13.31,.15,-4.1-v,.34)
    line = [oval(i*2*pi/N,-.055) for i in range(-21,22)]
    vines(m,line,8.95,1)
    vines(m,[(19.08*sin(i*pi/44),-4.1-19.18*cos(i*pi/44)) for i in range(-22,23)],13.25,.71)

hall = Batch()
lower(hall)
upper(hall)
west_stair(hall)
terrace(hall)
put('Hall',lambda:hall,'CanteenD6',X,Z,BASE,TURN)
finish('MY_CanteenD6')
plan = dict(x=X,z=Z,base=BASE,yaw=round(AZ,9),rx=A,rz=B,
            upperBay=UPPER_BAY, stair=stair, columns=columns, fins=fins, lamps=lamps, label=['D6',483.23,265,4.97])
(f.ROOT/'src/scene/MY_CanteenD6.json').write_text(
    json.dumps(plan,separators=(',',':')).replace('],[','],\n[')+'\n')
