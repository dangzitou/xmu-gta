"""Bamin Garden, hillside labs and the driving range.
Run node tests/terrain/bamin_ground.mjs first so editable Blender meshes
use the same lake height, smoothed pads and tree contacts as the game.
Blender X north, Y west. Local building facades face south (-X).
"""
import json
from math import atan2, cos, hypot, pi, sin, tan
from pathlib import Path
from random import Random
from shutil import copy2
import sys
from time import time_ns
from types import SimpleNamespace

import bpy as B
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fabricate as f
from campus import MATERIALS, STONE, PLASTER, BRICK, CUT, GLASS, METAL, ROOF, LIGHT, MASON, room

VENT, WOOD, BARK = 'CampusVent', 'Cedar', 'GardenBark'
LEAF, TIP, BLOOM, REED = 'CanopyGreen', 'CanopyTip', 'Scarlet', 'Reed'
PLUME, BILL, FOAM = 'Plumage', 'Vermilion', 'Wake'
TURF = 'RangeMat'
PANE, FRAME, FILM = 'GardenGlass', 'GardenAlloy', 'GardenFilm'
rng = Random(7512)
links, walls = {},[]
terrain = json.loads((f.ROOT/'.work/bamin-ground.json').read_text())
pads = terrain['pads']
south = -pi/2

# Keep the entrance on the original south line. The upper floors step
# back from the single-storey glazed podium seen in the completion photos.
front, tower_back, podium_back = 725, 765, 790
tower_center = (front+tower_back)/2
half = (tower_back-front)/2
extension = podium_back-tower_back
# Keep the north eave on the survey line but set the columns back a
# metre so the footpath beside the ramp rail stays over two metres wide.
setback = 1

# The fifth bay stops at the brick return, not at a full module.
# Share these openings with the distance-filtered shades in bamin.ts.
brick_edge = 47.78 - 4.47/2
piers = [8.485 + i*8.27 for i in range(5)] + [brick_edge]
bays = [dict(center=round((a+b)/2, 3), width=round(b-a-.89, 3),
             panes=4 if b-a>5 else 2)
        for a,b in zip(piers,piers[1:])]


def place(group,name,make,x,w,y,angle=south):
    if name not in links:
        o = make().finish(name,group)
        links[name] = o.data
    else:
        o = B.data.objects.new(name,links[name])
        f.coll(group).objects.link(o)
    o.location = (x,w,y)
    o.rotation_euler.z = angle
    return o


def wall(x,w,dx,dw,h):
    walls.append([round(v,4) for v in (x-dx/2,x+dx/2,-w-dw/2,-w+dw/2,h)])


def window(b,x,y,z,width,h,n=3):
    room(b,x,y-.025,z,width,h,rng.uniform(.33,.94))
    for j in range(n+1):
        b.box(METAL,x+width*(j/n-.5),y-.075,z+h/2,.069,.117,h+.04)
    b.box(CUT,x,y-.17,z,width+.16,.42,.136)
    b.box(METAL,x,y-.075,z+h*.76,width,.105,.079)


def engineering_floor(top):
    b=f.Batch()
    b.box(STONE,0,0,2.19,109.8,2*half,4.38)
    for side in (-1,1):
        b.tr=f.local((0,half*side,0),0 if side<0 else pi)
        for j in (-1,1):
            for pier,bay in zip(piers,bays):
                x=j*bay['center']
                window(b,x,0,.79,bay['width'],3.23,bay['panes'])
                b.box(PLASTER,x,-.41,.43,bay['width']+.89,.91,.83)
                b.box(PLASTER,j*pier,-.53,2.19,.74,1.22,4.38)
            if not top:
                b.box(BRICK,52.91*j,-.37,2.19,4.19,.99,4.38)
                b.box(BRICK,47.78*j,-.37,2.19,4.47,.99,4.38)
                window(b,j*50.42,0,.1,.85,4.18,1)
        # Stacked central screens continue through the entire atrium.
        for x in (-6.46,0,6.46):
            width=7.45 if not x else 3.6
            b.box(VENT,x,-.061,2.15,width,.21,3.77)
            for k in range(12):
                b.box(WOOD,x,-.32,.52+k*.303,width,.35,.125,(-.31,0,0))
        for x in (-4.11,4.11,-1.46,1.46):
            b.box(PLASTER,x,-.53,2.19,.34,1.19,4.38)
        b.box(PLASTER,0,-.48,.29,16.63,1.23,.68)
        if top:
            for j in (-1,1):
                window(b,j*(brick_edge+54.9)/2,0,.91,54.9-brick_edge-.89,2.86,5)
        b.tr=f.local((54.9*side,0,0),side*pi/2)
        for k in range(8):
            x=(k-3.5)*half/4
            if k in (3,4):
                # Pale central return between the narrow red end walls.
                b.box(PLASTER,x,-.05,2.19,5,.26,4.38)
                window(b,x,-.19,.81,2.75,3.12,2)
                b.box(PLASTER,x,-.33,.4,5,.62,.77)
            else:
                sign=1 if x>0 else -1
                b.box(BRICK,x+.8*sign,-.17,2.19,3.33,.72,4.38)
                window(b,x-1.65*sign,0,.28,1.34,3.78,2)
                b.box(CUT,x-1.65*sign,-.32,.08,1.62,.79,.23)
    return b


def podium_bays(b,width,count,entry=None):
    # Local -Y faces out. Stone plinth, red pilasters, glazed doors and
    # overlapping white louvres under the continuous roof edge.
    pitch=width/count
    for k in range(count):
        x=(k-(count-1)/2)*pitch
        door=k==entry
        sill=.09 if door else .91
        window(b,x,-.12,sill,pitch-.97,4.7-sill,4)
        if door:
            b.box(CUT,x,-1.06,4.51,pitch-.48,2.16,.2)
            b.box(LIGHT,x,-1.76,4.385,pitch-.97,.135,.06)
            for s in (-1,1):
                b.box(METAL,x+s*.17,-.26,1.24,.062,.21,1.05)
        else:
            b.box(MASON,x,-.17,.4,pitch-.74,.59,1)
        b.box(VENT,x,-.16,5.46,pitch-.83,.21,1.53)
        for j in range(6):
            b.box(PLASTER,x,-.4,4.85+j*.236,pitch-.81,.38,.109,(-.24,0,0))
        b.box(CUT,x,-.27,6.27,pitch-.72,.67,.17)
    for k in range(count+1):
        x=(k-count/2)*pitch
        b.box(STONE,x,-.32,.34,1.04,.86,1.03)
        b.box(BRICK,x,-.31,3.57,.92,.77,5.58)
        b.box(CUT,x,-.34,6.47,1.06,.87,.29)
        for z in (1.21,5.98):
            b.box(PLASTER,x,-.71,z,.24,.06,.31)
        b.box(METAL,x,-.69,3.54,.056,.032,4.08)


def podium_roof(b):
    b.box(PLASTER,0,half+extension+setback+.96,7.26,112.12,.58,.2)
    for side in (-1,1):
        b.box(PLASTER,55.77*side,half+(extension+setback)/2,7.26,.58,extension+setback+1.34,.2)
    # Two raised banks of framed roof lights behind the tower.
    for x in (-29,29):
        y=half+extension/2
        b.box(CUT,x,y,7.4,32.6,14.6,.46)
        b.box('Rooflight',x,y,7.65,32,14,.16)
        for j in range(-8,9):
            b.box(METAL,x+j*2,y,7.77,.12,14.22,.14)
        for j in range(-2,3):
            b.box(PLASTER,x,y+j*3.5,7.84,32.23,.13,.12)


def engineering_base():
    b=f.Batch()
    depth=podium_back-front
    b.box(STONE,0,extension/2,3.31,110,depth,7.85)
    b.box(CUT,0,(extension+setback)/2,6.94,111.84,depth+setback+2.2,.64)
    b.box(MASON,0,0,.34,110.25,2*half+.24,1.31)
    for side in (-1,1):
        if side<0:
            b.tr=f.local((0,-half,0))
            for k in range(-6,7):
                x=k*8.23
                window(b,x,-.135,.17 if not k else .86,6.71,5.34,4)
                b.box(CUT,x-4.11,-.38,3.38,.94,1,6.85)
        else:
            b.tr=f.local((0,half+extension,0),pi)
            podium_bays(b,109,13)
        b.tr=f.local((55*side,0,0),side*pi/2)
        for k in range(4):
            x=(k-1.5)*half/2
            window(b,x,-.145,1.18,6.71,4.75,4)
            b.box(STONE,x-4.46,-.319,3.38,1.11,.99,6.83)
        b.tr=f.local((55*side,half+extension/2,0),side*pi/2)
        podium_bays(b,extension-.96,3,0 if side>0 else 2)
    b.tr=None
    podium_roof(b)
    # Open central porte-cochere with two perforated red screens.
    b.box(PLASTER,0,-half-4.57,6.97,37.8,10.61,1.14)
    b.box(CUT,0,-half-4.44,6.32,36.28,10.28,.32)
    for side in (-1,1):
        for x in (9.62,17.91):
            b.box(STONE,x*side,-half-8.6,3.12,1.13,1.44,6.72)
        for j in range(15):
            b.box(BRICK,side*(10.27+.51*j),-half-8.49,3.1,.272,.45,6.22)
        for j in range(10):
            b.box(BRICK,side*13.73,-half-8.49,.39+.59*j,7.32,.55,.208)
        b.box(LIGHT,side*5.9,-half-5.17,6.1,.39,6.9,.17)
    return b


def engineering_roof():
    b=f.Batch()
    b.box(PLASTER,0,0,.11,113.9,2*half+3.23,.73)
    b.box(ROOF,0,0,.49,111.52,2*half+1.44,.22)
    for side in (-1,1):
        b.box(PLASTER,side*56.02,0,.62,.79,2*half+2.19,.58)
        b.box(PLASTER,0,side*(half+.97),.64,112.95,.78,.61)
    for x in (-48,0,48):
        b.box(STONE,x,half-5,1.4,8.65,9.3,2.21)
        b.box(CUT,x,half-5,2.61,9.71,10.2,.44)
        for j in range(5):
            b.box(VENT,x,half-9.94,.91+.32*j,5.71,.47,.13)
    return b


def lab_section():
    b=f.Batch()
    b.box(STONE,0,0,2.15,23.43,24,4.38)
    for side in (-1,1):
        for orientation in (0,1):
            b.tr=(f.local((side*11.715,0,0),side*pi/2) if orientation else
                  f.local((0,12*side,0),0 if side<0 else pi))
            for j in range(4):
                x=(j-1.5)*5.77
                window(b,x,0,.85,4.47,2.77)
                b.box(BRICK,x-2.68,-.27,2.19,.71,.73,4.38)
                b.box(VENT,x,-.11,3.94,4.42,.26,.38)
            b.box(CUT,0,-.37,.23,23.48,.88,.38)
    return b


def roof(width,depth,rise,eave=.91):
    b=f.Batch()
    reach=depth/2+eave
    endwall=width/2+eave
    angle=atan2(rise,reach)
    b.box(PLASTER,0,0,.07,2*endwall+.08,2*reach+.10,.42)
    for side in (-1,1):
        b.box(ROOF,0,side*reach/2,.32+rise*.5,2*endwall-.07,hypot(reach,rise),.18,
              (-side*angle,0,0))
        for end in (-1,1):
            x=end*(endwall-.09)
            b.box(CUT,x,side*reach/2,.37+rise*.5,.23,hypot(reach,rise)+.14,.33,
                  (-side*angle,0,0))
        b.tr=f.local((side*(endwall-.39),0,.31),side*pi/2)
        b.prism(PLASTER,[(-reach,0),(reach,0),(0,rise)],0,.45)
        b.prism(VENT,[(-reach*.61,.11),(reach*.61,.11),(0,rise*.8)],-.24,.12)
        b.tr=None
    b.tube(ROOF,(-endwall-.13,0,rise+.39),(endwall+.13,0,rise+.39),.17,n=10)
    return b


def labs():
    group='Engineering'
    y=pads[group]
    place(group,'Portico',engineering_base,tower_center,951,y)
    wall(tower_center,951,2*half+1,111.5,49.25)
    wall(tower_back+extension/2,951,extension+1.5,111.5,7.91)
    for j in (-1,1):
        wall(716.4,951+j*13.73,1.44,9.42,6.6)
    for i in range(9):
        place(group,'Crown' if i==8 else 'Research',lambda:engineering_floor(i==8),
              tower_center,951,y+7+4.38*i)
    place(group,'PlantDeck',engineering_roof,tower_center,951,y+46.42)
    group='CompositeLab'
    y=pads[group]
    for x,w,a in [(823,953,south),(823,976.43,south),(823,999.86,south),(847.45,953,0)]:
        for i in range(3):
            place(group,'Lab',lab_section,x,w,y+4.38*i,a)
        wall(x,w,24.56,24.56,16)
    place(group,'LabRoof',lambda:roof(70.38,24,3.3),823,976.43,y+13.14)
    place(group,'NorthWing',lambda:roof(23.13,24,3),847.45,953,y+13.14,0)


def ramp():
    # A 31 m grade against the lower campus wall, with a right-angle
    # landing across the last 11 m of the slope to the laboratory.
    b=f.Batch()
    delta=pads['CompositeLab']-pads['Engineering']
    b.tr=f.local((793,945,0),pi/2)
    b.prism(CUT,[(0,-.36),(31,-.36),(31,delta),(0,0)],-2,4)
    b.tr=None
    b.box(CUT,800.455,978,delta/2-.22,14.91,4,delta+.44)
    for x in (793,797):
        for i in range(16):
            y=945+31*i/15
            z=delta*i/15
            b.tube(METAL,(x,y,z-.06),(x,y,z+1.01),.061,n=8)
        b.tube(METAL,(x,945,1.01),(x,976,delta+1.01),.073,n=10)
        wall(x,960.5,.14,31,delta+1)
    for x,w,L in ((800.5,980,15),(802.5,976,11)):
        b.box(STONE,x,w,delta+.34,L,.18,.69)
        b.box(CUT,x,w,delta+.73,L,.29,.12)
        wall(x,w,L,.24,delta+.8)
    b.box(STONE,793,978,delta+.34,.18,4,.69)
    wall(793,978,.24,4,delta+.8)
    for y in (953,992):
        length=44 if y==953 else 22
        b.box(MASON,805,y,delta/2-.14,.62,length,delta+.53)
        b.box(CUT,805,y,delta+.24,.89,length,.31)
        for j in range(length//2):
            b.box(STONE,804.63,y+1+2*j,delta*.5,.21,.17,delta+.59)
        wall(805,y,1,length,delta+.39)
    return b


def pavilion():
    b=f.Batch()
    b.box(CUT,0,0,.117,14.61,4.83,.48)
    b.box(STONE,0,0,.394,14.83,5.08,.143)
    for side in (-1,1):
        for x in (-6.5,-2.25,2.25,6.5):
            y=side*2.14
            b.lathe(PLASTER,x,y,[(.46,.29),(.58,.29),(.73,.19),(3.58,.17),
                                 (3.69,.25),(3.89,.31)],n=12)
            for s in (-1,1):
                b.bar(WOOD,(x,y,3.18),(x+s*.68,y,3.95),.105,.135)
            wall(911.5-y,786+x,.53,.53,4.4)
        b.box(WOOD,0,side*2.14,3.91,14.86,.28,.25)
        for x in (-4.39,4.39):
            b.box(WOOD,x,side*2.07,.94,4,.46,.135)
            b.box(WOOD,x,side*2.24,1.48,4,.14,.133)
            for i in range(-6,7):
                b.box(WOOD,x+.298*i,side*2.23,1.16,.053,.067,.61)
            for p in (-1,1):
                b.box(WOOD,x+p*1.2,side*2.06,.71,.16,.32,.48)
            wall(911.5-side*2.11,786+x,.59,4,1.54)
    # Two equal risers to the 0.466 m platform.
    for side in (-1,1):
        for i in range(2):
            b.box(STONE,0,side*(2.77+.46*i),.0775*(2-i),4.01,.46,.155*(2-i))
    for i in range(-12,13):
        b.box(WOOD,i*.58,0,4.07,.086,5.34,.18)
    return b


# OSM way 1466972422, metres north/west from the Xiang'an gate.
# Walk the real returns instead of filling the two outside corners.
court_plan = [
    (1057.4,685.8), (1051.8,686.9), (1050.6,680), (1055.6,679),
    (1052.6,662.9), (1058.1,661.9), (1061.1,678.3), (1062.6,684.5),
    (1064.2,684.1), (1065.5,689.6), (1060.6,690.8), (1059.1,684.9)
]


def court():
    b=f.Batch()
    ox,ow=court_plan[3]
    n=len(court_plan)
    b.add(PLASTER,[(x-ox,w-ow,z) for z in (-.32,3.51) for x,w in court_plan],
          [tuple(reversed(range(n))),tuple(range(n,2*n))]+f.shell(n))
    # Reuse the sixteen lit bays from the old hall. The doors and the
    # short returns do not advance the seed for the rest of the garden.
    for i,count in enumerate([1,2,1,4,1,4,1,0,1,0,1,0]):
        x,w=court_plan[i]
        u,v=court_plan[(i+1)%n]
        length=hypot(u-x,v-w)
        b.tr=f.local(((x+u)/2-ox,(w+v)/2-ow,0),atan2(v-w,u-x))
        door=i in (1,3,5)
        bays=count+int(door)
        divisions=max(1,bays)
        pitch=length/divisions
        if not door:
            b.box(CUT,0,-.038,.112,length-.04,.155,.412)
        else:
            for s in (-1,1):
                b.box(CUT,s*(length/4+.46),-.038,.112,length/2-.96,.155,.412)
        for j in range(divisions+1):
            p=-length/2+pitch*j
            if j==0:p+=.17
            if j==divisions:p-=.17
            b.box(BRICK,p,-.059,1.67,.276,.287,3.68)
            b.box(CUT,p,-.086,.19,.309,.324,.45)
        for j in range(bays):
            p=(j-(bays-1)/2)*pitch
            if door and j==bays//2:
                room(b,0,-.054,.077,1.71,2.78,.57)
                for a in (-.86,0,.86):
                    b.box(METAL,a,-.088,1.44,.066,.131,2.86)
                for z in (.16,2.37,2.84):
                    b.box(METAL,0,-.092,z,1.75,.126,.094)
                for s in (-1,1):
                    b.box(WOOD,s*.107,-.17,1.22,.054,.078,.626)
                b.box(CUT,0,-.286,2.99,2.16,.65,.134)
                b.box(LIGHT,0,-.351,2.914,.81,.143,.047)
            else:
                width=min(2.62,pitch-.83)
                window(b,p,0,.82,width,1.94,2 if width<2 else 3)
                b.box(BRICK,p,-.046,2.87,width+.22,.192,.177)
    return b


def courtyard(y):
    group='BaminYuan'
    place(group,'Courtyard',court,*court_plan[3],y,0)

    # Face the main gable towards the south approach. The long eastern
    # ridge runs under it. The shorter rear wing follows its own axis.
    def mid(i,j):
        return tuple((a+b)*.5 for a,b in zip(court_plan[i],court_plan[j]))

    roofs=[]
    def wing(name,a,b,depth,rise,base,overlap=0):
        dx,dw=b[0]-a[0],b[1]-a[1]
        angle=atan2(dw,dx)
        length=hypot(dx,dw)+overlap
        obj=place(group,name,lambda:roof(length,depth,rise,.53),
                  a[0]+cos(angle)*length/2,a[1]+sin(angle)*length/2,y+base,angle)
        roofs.append(obj)

    wing('CourtyardRoof',mid(1,2),mid(6,7),7.09,1.58,3.57)
    wing('CourtyardEastRoof',mid(4,5),mid(3,6),5.59,1.04,3.46,2.35)
    wing('CourtyardWestRoof',mid(10,11),mid(8,9),5.94,1.09,3.37)
    # Join after projecting each wing's metric UVs along its own ridge.
    # The three roofs then share four material draws, including the vents.
    with B.context.temp_override(active_object=roofs[0],selected_editable_objects=roofs):
        B.ops.object.join()


# Way 1503330499 (© OpenStreetMap contributors, ODbL) fixes the roof
# alignment. XMU's completion note gives ~216 m² on one floor and 6.7 m
# overall height. The bay rhythm and finishes are estimates.
station_half=17,3.175


def station_window():
    # One linked clerestory with a glazed sash and louvred return.
    b=f.Batch()
    room(b,-.48,-.04,3.56,2.42,.94,.59)
    for x in (-1.69,-.48,.73,1.69):
        b.box(METAL,x,-.072,4.03,.07,.138,1.01)
    for z in (3.56,4.5):
        b.box(METAL,0,-.068,z,3.42,.132,.071)
    b.box(CUT,0,-.077,3.47,3.61,.258,.123)
    b.box(VENT,1.21,-.028,4.03,.93,.08,.92)
    for i in range(5):
        b.box(CUT,1.21,-.119,3.68+i*.169,.91,.154,.061,(-.36,0,0))
    return b


def station_door(b,x):
    # Stone hood with a recessed strip light, framed steel leaves and pulls.
    b.box(CUT,x,-.347,3.146,3.82,.764,.154)
    b.box(LIGHT,x,-.492,3.042,1.28,.136,.062)
    b.box(METAL,x,-.066,1.516,3.07,.167,3.092)
    for s in (-1,1):
        p=x+s*.716
        b.box(VENT,p,-.149,1.495,1.381,.042,2.917)
        b.box(METAL,p,-.169,.174,1.377,.035,.212)
        b.box(METAL,x+s*.121,-.2,1.197,.045,.04,.504)
        for z in (.966,1.426):
            b.box(METAL,x+s*.121,-.18,z,.052,.075,.052)
        for z in (.42,2.548):
            b.box(CUT,x+s*1.403,-.18,z,.109,.057,.144)


def station_hall():
    b=f.Batch()
    u,v=station_half
    # The 8 m terrain triangles can fall 73 cm below the level pad
    # at the downhill corner. Extend the skirt without raising the eave.
    b.box(PLASTER,0,0,1.9,2*u,2*v,5.8)
    for side in (-1,1):
        b.tr=f.local((0,side*v,0),0 if side<0 else pi)
        for i in range(7):
            x=(i-3)*5.6
            b.box(BRICK,x,-.058,2.43,.38,.246,4.64)
            b.box(CUT,x,-.068,.186,.442,.277,.523)
            b.box(CUT,x,-.064,4.55,.428,.261,.214)
        for i in range(6):
            x=(i-2.5)*5.6
            if side<0 and i in (0,3,5):
                station_door(b,x)
                for s in (-1,1):
                    b.box(CUT,x+s*2.087,-.04,.109,1.117,.16,.443)
            else:
                b.box(CUT,x,-.04,.109,5.24,.16,.443)
                b.box(BRICK,x,-.021,1.06,5.24,.134,1.523)
                b.box(CUT,x,-.047,1.857,5.26,.191,.142)
        # Two brick returns and a smaller screened opening on each gable.
        b.tr=f.local((side*u,0,0),side*pi/2)
        b.box(CUT,0,-.052,.132,2*v,.215,.489)
        for s in (-1,1):
            b.box(BRICK,s*2.599,-.049,2.48,1.129,.215,4.455)
        b.box(VENT,0,-.018,1.953,2.17,.135,1.684)
        for j in range(9):
            b.box(CUT,0,-.109,1.21+j*.186,2.202,.186,.074,(-.34,0,0))
    return b


def station_roof():
    b=f.Batch()
    b.box(PLASTER,0,0,4.814,35.64,8.1,.254)
    run,rise=3.962,1.55
    angle=atan2(rise,run)
    for s in (-1,1):
        tilt=(-s*angle,0,0)
        b.box(ROOF,0,s*run/2,4.965+rise/2,35.431,hypot(run,rise),.166,tilt)
        for end in (-1,1):
            b.box(CUT,end*17.702,s*run/2,4.981+rise/2,.224,hypot(run,rise),.279,tilt)
        b.tr=f.local((s*17.203,0,4.92),s*pi/2)
        b.prism(PLASTER,[(-run,0),(run,0),(0,rise+.04)],0,.366)
        b.prism(VENT,[(-2,.142),(2,.142),(0,1.007)],-.19,.113)
        b.tr=None
    b.tube(ROOF,(-17.82,0,6.54),(17.82,0,6.54),.16,n=12)
    return b


def supply_station():
    group='SupplyStation'
    y=pads[group]
    x,w=825.475,875.9
    angle=atan2(19.9,29.55)
    u,v=station_half
    def point(a,b):
        return x+a*cos(angle)-b*sin(angle),w+a*sin(angle)+b*cos(angle)

    place(group,'SupplyHall',station_hall,x,w,y,angle)
    place(group,'SupplyRoof',station_roof,x,w,y,angle)
    for s in (-1,1):
        for i in range(6):
            place(group,'SupplyWindow',station_window,*point((i-2.5)*5.6,s*v),
                  y,angle if s<0 else angle+pi)
        place(group,'SupplyWindow',station_window,*point(s*u,0),y,angle+s*pi/2)

    # Collision follows the walls alone, leaving the apron under the eaves open.
    return [[round(a,4),round(-b,4)] for a,b in
            (point(-u,-v),point(u,-v),point(u,v),point(-u,v))]


def climate_pod():
    # Twelve glazed facets. The door replaces the low sill facing the path.
    b=f.Batch()
    b.lathe(STONE,0,0,[(-.85,2.24),(.025,2.24)],n=32)
    u,d=2.02*sin(pi/12),2.02*cos(pi/12)
    for i in range(12):
        b.tr=f.local(angle=i*pi/6)
        b.box(FRAME,-u,-d,1.295,.076,.087,2.55,(0,0,-pi/12),color=.54)
        b.box(FRAME,0,-d,2.56,2*u+.022,.123,.104,color=.53)
        b.bar(FRAME,(-u,-d,2.59),(-u*.073,-d*.073,3.14),.059,.062)
        b.panel(PANE,[(-u,-d,2.59),(u,-d,2.59),
                      (u*.073,-d*.073,3.14),(-u*.073,-d*.073,3.14)])
        low=.55 if i else .07
        b.panel(PANE,[(-u,-d,low),(u,-d,low),(u,-d,2.56),(-u,-d,2.56)])
        if i:
            b.box(STONE,0,-d+.039,.277,2*u,.136,.52,color=.36)
            b.box(FRAME,0,-d,.539,2*u+.015,.135,.067,color=.44)
            if i in (1,5,7,11):
                b.box(VENT,0,-d-.048,.277,.69,.061,.335,color=.45)
                for j in range(4):
                    b.box(FRAME,0,-d-.092,.18+.065*j,.66,.056,.027,(-.39,0,0),color=.51)
        else:
            for x in (-.443,.443):
                b.box(FRAME,x,-d-.015,1.11,.054,.076,2.18)
            for z in (.081,2.167):
                b.box(FRAME,0,-d-.018,z,.85,.083,.085)
            for z in (.93,1.27):
                b.box(VENT,.37,-d-.06,z,.046,.122,.036)
            b.box(FRAME,.37,-d-.12,1.1,.032,.033,.38)
    b.tr=None
    b.box(VENT,0,0,3.258,.324,.324,.327,color=.45)
    for j in range(5):
        b.box(VENT,0,0,3.196+.06*j,.375,.375,.028)

    # Keep the central aisle clear between the two raised beds.
    for side in (-1,1):
        x=.86*side
        for y in (-1,1):
            b.box(VENT,x,y,.306,.53,.072,.58)
        b.box(FRAME,x,0,.655,.78,2.36,.203,color=.58)
        b.box(BARK,x,0,.748,.705,2.28,.052)
        for j in range(4):
            y=.565*(j-1.5)
            h=1.03+.11*((j+side)%3)
            b.box(LEAF,x,y,(h+.76)/2,.03,.03,h-.76)
            for k in range(5):
                a=k*2.4+j*side
                dx,dy=cos(a),sin(a)
                z=h-.21+.05*k
                b.add(LEAF if k<3 else TIP,
                      [(x,y,z),(x+.16*dx+.08*dy,y+.16*dy-.08*dx,z+.14),
                       (x+.31*dx,y+.31*dy,z+.18),
                       (x+.16*dx-.08*dy,y+.16*dy+.08*dx,z+.14),
                       (x+.16*dx,y+.16*dy,z+.077)],
                      [(0,1,2),(0,2,3),(1,0,4),(2,1,4),(3,2,4),(0,3,4)])
    return b


# Five linked 4 m bays. The road-facing end walls and the continuous
# plinth belong to one frame, so the shared bays need no party walls.
bay=3.98
depth=5.075


def glass_bay():
    b=f.Batch()
    half=bay/2
    sill,eave,ridge=.14,5.12,5.94
    d=depth-.24
    for side in (0,pi):
        b.tr=f.local(angle=side)
        b.panel(PANE,[(-half,-d,sill),(half,-d,sill),(half,-d,eave),
                      (0,-d,ridge),(-half,-d,eave)])
        b.panel(PANE,[(-half,-d,eave),(0,-d,ridge),(0,d,ridge),(-half,d,eave)])
        for x in (-1.5,-.5,.5,1.5):
            b.box(FRAME,x,-d,2.63,.048,.088,5.02)
        for h in (1.24,2.58,3.86,eave):
            b.box(FRAME,0,-d,h,bay,.115,.058)
        for i in range(7):
            y=d*(i-3)/3
            b.bar(FRAME,(-half,y,eave),(0,y,ridge),.076,.079)
        # Square white sash, louvres, and low projecting handles.
        for x in (-1.46,-.54):
            b.box(FRAME,x,-d-.06,1.91,.067,.069,1.34)
        for h in (1.28,2.54):
            b.box(FRAME,-1,-d-.065,h,.93,.077,.061)
        b.box(VENT,1,-d-.062,2.27,.79,.12,.57)
        for i in range(5):
            b.box(FRAME,1,-d-.148,2.04+.107*i,.76,.092,.048,(-.35,0,0))
        if side==0:
            # South entrance facing the circular houses.
            for x in (-.49,0,.49):
                b.box(FRAME,x,-d-.094,1.32,.061,.092,2.58)
            for x in (-.095,.095):
                b.box(VENT,x,-d-.164,1.31,.034,.066,.44)
        else:
            b.box(STONE,1,-d-.117,.48,.89,.21,.64)
            b.box(VENT,1,-d-.228,.49,.72,.018,.47)
            for i in range(8):
                b.box(FRAME,.68+i*.092,-d-.24,.49,.022,.025,.48)
    b.tr=None
    b.box(FRAME,0,0,ridge,.098,d*2,.1)
    # Raised ridge vent, with a dark underside and a light aluminium hood.
    for y in (-3.55,0,3.55):
        b.box(VENT,0,y,6.12,.81,.086,.56)
    b.box(VENT,0,0,6.04,.72,7.1,.22)
    b.box(FRAME,0,0,6.375,1.12,7.3,.11)
    for x in (-.36,.36):
        b.box(FRAME,x,0,6.23,.045,7.1,.044)
    for x in (-1.12,1.12):
        for y in (-3.15,0,3.15):
            b.box(VENT,x,y,.64,.79,.11,1.2)
        b.box(FRAME,x,0,1.28,1.04,7.42,.23)
        b.box(BARK,x,0,1.394,.936,7.29,.07)
        for i in range(9):
            b.sphere(LEAF if i%3 else TIP,x,(i-4)*.81,1.48,.45,.49,
                     .28+(i%4)*.087,n=6,k=3,e=(.26,i*.14-.55,0))
        b.box(LIGHT,x,0,4.48,.089,5.9,.069)
        for y in (-d/3,d/3):
            b.box(VENT,x,y,4.99,.024,.024,1.02)
    return b


def glass_frame():
    b=f.Batch()
    u,v=bay*2.5,depth
    b.box(STONE,0,0,-.41,u*2,v*2,1.04)
    b.box(VENT,0,0,.11,2*u-.13,2*v-.13,.064)
    for s in (-1,1):
        b.tr=f.local(angle=0 if s==1 else pi)
        x=u-.042
        d=v-.24
        b.panel(PANE,[(x,-d,.14),(x,d,.14),(x,d,5.12),(x,-d,5.12)])
        for i in range(9):
            b.box(FRAME,x,d*(i-4)/4,2.63,.13,.07,5.05)
        for h in (1.24,2.58,3.86,5.12):
            b.box(FRAME,x,0,h,.159,d*2,.056)
        b.bar(FRAME,(x,-d,.54),(x,0,5.12),.057,.064)
        b.bar(FRAME,(x,0,5.12),(x,d,.54),.057,.064)
    b.tr=None
    for i in range(6):
        x=(i-2.5)*bay
        b.box(FRAME,x,0,5.13,.145,2*d+.18,.112)
        for y in (-d,d):
            b.box(FRAME,x,y,2.63,.102,.181,5.05)
        for y in (-3.55,3.55):
            b.box(FRAME,x,y,5.7,.062,.062,1.16)
            b.box(FRAME,x,y,6.29,.126,.092,.078)
    for y in (-3.55,3.55):
        b.box(FRAME,0,y,6.29,2*u,.075,.055)
    return b


# OSM way 1503330502. Local X points towards the east doors. The
# stretched film and linked galvanised hoops follow the same arc.
span,run,eave=4.975,15,2.05
arch=[(span*sin(i*pi/20),eave+2.6*cos(i*pi/20)) for i in range(-10,11)]


def tunnel_rib():
    b=f.Batch()
    b.sweep(FRAME,[(0,-span,.14)]+[(0,v,h) for v,h in arch]+[(0,span,.14)],.042,n=6)
    b.box(FRAME,0,0,eave+.29,.046,2*span-.18,.046)
    for s in (-1,1):
        b.bar(FRAME,(0,s*span,1.47),(0,s*(span-.83),eave+.29),.042,.042)
        b.box(VENT,0,s*span,.31,.087,.096,.36)
    return b


def tunnel_shell():
    b=f.Batch()
    b.box(STONE,0,0,-.39,2*run,2*span,1.06)
    # Continuous normals over the membrane. The end panels have sharp seams.
    verts=[(x,v,h) for v,h in arch for x in (-run,run)]
    b.add(FILM,verts,[(i,i+1,i+3,i+2) for i in range(0,len(verts)-2,2)],smooth=True)
    for v,h in arch[5:20:5]:
        b.box(FRAME,0,v,h-.02,2*run,.065,.055)
    for s in (-1,1):
        b.tr=f.local(angle=0 if s==1 else pi)
        # Roll-up side screen with a low splash strip and a take-up tube.
        b.panel(PANE,[(-run,-span,.45),(run,-span,.45),(run,-span,eave),(-run,-span,eave)])
        b.box(VENT,0,-span+.02,.315,2*run,.061,.35)
        b.box(PLASTER,0,-span-.018,eave-.096,2*run,.101,.23)
        for h in (.49,1.23,eave):
            b.box(FRAME,0,-span,h,2*run,.085,.066)
        b.bar(FRAME,(-run,-span,.49),(-run+2,-span,eave),.045,.045)
        b.bar(FRAME,(run,-span,.49),(run-2,-span,eave),.045,.045)
        # Each end faces outwards. Leave an opening in the east screen
        # for the two sliding leaves, avoiding overlapping panes.
        b.panel(FILM,[(run,v,h) for v,h in reversed(arch)])
        b.box(FRAME,run,0,eave,.084,2*span,.082)
        for a,c in ([(-span,-1.14),(1.14,span)] if s==1 else [(-span,span)]):
            b.panel(PANE,[(run,a,.14),(run,c,.14),(run,c,eave),(run,a,eave)])
            for h in (.45,1.21):
                b.box(FRAME,run,(a+c)/2,h,.072,c-a,.062)
            b.box(VENT,run-.025,(a+c)/2,.285,.061,c-a,.29)
        for i in (-4,-2,2,4):
            v,h=arch[10+i]
            b.box(FRAME,run,v,(h+.14)/2,.077,.076,h-.14)
        # Vent above the doors and a bank of louvres at the far end.
        width=1.68 if s==1 else 3.12
        b.box(VENT,run+.012,0,3.33,.094,width,1.03)
        for j in range(8):
            b.box(FRAME,run+.096,0,2.9+.124*j,.18,width+.09,.043,(0,.32,0))
        for v in (-width/2,0,width/2):
            b.box(FRAME,run+.11,v,3.33,.16,.051,1.08)
        # Cultivation beds seen through the lower strip of mesh.
        for v in (1.64,3.63):
            b.box(STONE,0,v,.349,26,1.34,.42)
            b.box(LEAF,0,v,.63,25.8,1.23,.19)
            for j in range(13):
                b.sphere(TIP if j%3 else LEAF,2*j-12,v,.71,.98,.55,.18+.06*(j%3),n=6,k=3)
    b.tr=None
    b.box(VENT,run+.07,0,2.16,.15,4.8,.115)
    for s in (-1,1):
        v=.57*s
        b.box(FILM,run+.051,v,1.135,.045,1.14,1.99)
        for h in (.18,1.01,2.075):
            b.box(FRAME,run+.078,v,h,.08,1.14,.064)
        for jamb in (.038,1.105):
            b.box(FRAME,run+.08,s*jamb,1.135,.087,.067,2.02)
        b.box(VENT,run+.19,s*.161,1.19,.036,.048,.36)
        for h in (1.03,1.35):
            b.box(VENT,run+.135,s*.161,h,.11,.044,.04)
    return b


def greenhouse_axis(ring):
    # Fit the centreline between the midpoints of the two gables.
    x=sum(p[0] for p in ring)/4
    w=-sum(p[1] for p in ring)/4
    theta=atan2(ring[0][1]+ring[1][1]-ring[2][1]-ring[3][1],
                ring[2][0]+ring[3][0]-ring[0][0]-ring[1][0])
    return x,w,theta


def greenhouses():
    group='Glasshouse'
    x,w,theta=greenhouse_axis(terrain['tunnelFootprint'])
    y=pads['GrowTunnel']
    place(group,'GrowTunnel',tunnel_shell,x,w,y,theta)
    for i in range(16):
        u=(2*i-15)*(run-.04)/15
        place(group,'GrowTunnelRib',tunnel_rib,x+u*cos(theta),w+u*sin(theta),y,theta)

    ring=terrain['glasshouse']
    x,w,theta=greenhouse_axis(ring)
    y=pads[group]
    place(group,'GlassRange',glass_frame,x,w,y,theta)
    for i in range(-2,3):
        place(group,'GlassRangeBay',glass_bay,x+i*bay*cos(theta),w+i*bay*sin(theta),y,theta)

    outlines=[ring]
    for x,w,y in terrain['pods']:
        # Raise the slab slightly on the slope to keep earth out of the glazing.
        place(group,'ClimatePod',climate_pod,x,w,y+.13,0 if w>875.4 else pi)
        outlines.append([[round(x+2.24*cos(i*pi/8),3),round(-w+2.24*sin(i*pi/8),3)]
                         for i in range(16)])
    return outlines


def swan():
    b=f.Batch()
    b.sphere(PLUME,0,0,.114,.404,.214,.167,n=18,k=10)
    for side in (-1,1):
        b.sphere(PLUME,-.054,side*.132,.204,.315,.104,.132,n=14,k=7,e=(0,.28,0))
        for j in range(5):
            b.tube(PLUME,(-.1,side*.16,.23),(-.41+.024*j,side*(.1+.031*j),.339-.026*j),
                   .054,.007,n=8)
    neck=[(.18,0,.178),(.271,0,.251),(.319,0,.334),(.307,0,.44),
          (.271,0,.514),(.263,0,.604),(.313,0,.677),(.377,0,.703)]
    b.sweep(PLUME,list(map(Vector,neck)),[.104,.079,.063,.049,.047,.048,.053,.061],n=12)
    b.sphere(PLUME,.395,0,.702,.089,.064,.066)
    b.tube(BILL,(.438,0,.694),(.547,0,.657),.036,.019,n=10)
    for s in (-1,1):
        b.sphere(CUT,.423,s*.056,.715,.009,.008,.009,n=7,k=4)
    for r in (.38,.55,.72):
        pts=[(-.082+r*1.36*cos(j*pi/24),r*sin(j*pi/24),.012) for j in range(48)]
        b.sweep(FOAM,list(map(Vector,pts)),[.007]*48,n=4,closed=True)
    return b


def reeds():
    b=f.Batch()
    for i in range(36):
        x,y=rng.uniform(-.32,.32),rng.uniform(-.24,.24)
        h=rng.uniform(.69,1.34)
        b.tube(REED,(x,y,-.36),(1.43*x,y*1.26,h),.034,.006,n=5)
        if i%4==0:
            b.tube(WOOD,(1.43*x,y*1.26,h-.11),(1.48*x,y*1.32,h+.041),.024,n=6)
    return b


def boulder():
    b=f.Batch()
    b.sphere(STONE,0,0,.012,.68,.45,.432,n=9,k=5,e=(.18,-.23,0))
    return b


def tree(k):
    b=f.Batch()
    h=(4.66,5.87,7.91)[k]
    b.tube(BARK,(0,0,-1.62),(.15,0,h*.83),.201,.098,n=8)
    for i in range(8):
        a=i*2.39
        x,y,z=cos(a)*(h*.23),sin(a)*(h*.23),h*(.64+.046*i)
        b.tube(BARK,(.09,0,h*.37),(x,y,z),.116,.039,n=6)
        d=rng.uniform(.206,.286)*h
        b.sphere(LEAF if i<5 else TIP,x,y,z,d,d*.82,d*.72,n=8,k=4,e=(.19,.1,a))
        if k==0:
            b.sphere(BLOOM,x*1.13,y*1.14,z+.47,d*.8,d*.57,d*.38,n=7,k=4,e=(.04,.21,a))
    return b


def garden():
    y=pads['Lakeside']
    place('Lakeside','Pavilion',pavilion,911.5,786,y,pi/2)
    place('Lakeside','PavilionRoof',lambda:roof(14.71,4.75,1.14),911.5,786,y+4.1,pi/2)
    courtyard(pads['BaminYuan'])
    for x,w,a in [(935.4,786.8,.28),(937.5,788.9,-.6),(934.8,790.4,1.1),(939,787.2,2.4)]:
        place('Pond','Swan',swan,x,w,terrain['level'],a)
    shore=terrain['shore']
    for i,(x,w,y) in enumerate(shore):
        u,v,z=shore[i-1]
        length=hypot(u-x,v-w)
        n=max(1,round(length/1.22))
        for j in range(n):
            t=j/n
            a,b=x+(u-x)*t,w+(v-w)*t
            if j==0 and i%3:
                place('Pond','Reeds',reeds,a,b,terrain['level']+.091,rng.uniform(0,pi))
            else:
                place('Pond','ShoreStone',boulder,a,b,terrain['level']+.042,atan2(w-v,x-u))
    # The tunnel replaces the very first tree. Generate each species at
    # its original turn in the random sequence, even if its first site is clear.
    trees={}
    for i,(x,w,y) in enumerate(terrain['planting']):
        k=i%3
        angle=rng.uniform(0,2*pi)
        if k not in trees:
            trees[k]=tree(k)
        if terrain['clear'][i]:
            continue
        place('Hillside','Tree'+str(k),lambda:trees[k],x,w,y,angle)
        wall(x,w,.41,.41,5)


def stall(plan,deep):
    b=f.Batch()
    back=plan.deepBack if deep else plan.back
    # The two radial seams meet exactly at both eaves, even on the deep bays.
    def wedge(material,rear,front,z,h,slope=0):
        corners=[(-1,rear),(1,rear),(1,front),(-1,front)]
        b.add(material,[(side*(plan.radius-y)*tan(plan.step/2),y,z+dz+slope*y)
                        for dz in (0,h) for side,y in corners],f.face6)
    wedge(STONE,-back,plan.front,plan.deckTop-.11,.11)
    b.box(TURF,plan.matX,plan.matY,(plan.matTop+plan.deckTop)/2,
          plan.matWidth,plan.matDepth,plan.matTop-plan.deckTop)
    b.lathe(PLASTER,-1.36,-1.84,[(-.25,.224),(.18,.224),(.31,.164),(3.85,.137)],n=12)
    if deep:
        b.lathe(PLASTER,-1.43,-6.85,[(-.25,.224),(.18,.224),(.31,.164),(3.31,.137)],n=12)
    b.box(VENT,-1.39,1.33,.53,.073,2.18,.97)
    for y in (.24,2.42):
        b.box(METAL,-1.39,y,.57,.09,.097,1.12)
    b.box(METAL,-1.39,1.33,1.12,.081,2.22,.093)
    b.bar(CUT,(-1.36,-1.85,2.86),(-1.36,1.32,3.96),.161,.14)
    wedge(PLASTER,-back,plan.front,3.855,.23,.095)
    b.box(LIGHT,0,1.3,3.94,.25,1.76,.081,(.095,0,0))
    wedge(CUT,plan.front-.14,plan.front+.02,4.16,.37)
    return b


def driving_range():
    group='Golf'
    plan=SimpleNamespace(**terrain['rangePlan'])
    for i in range(plan.count):
        angle=plan.start+(i+.5)*plan.step
        c,s=cos(angle),sin(angle)
        x,w=plan.x-plan.radius*c,-plan.z+plan.radius*s
        a=south-angle
        deep=i<plan.deepCount
        place(group,'TeeDeep' if deep else 'Tee',lambda:stall(plan,deep),x,w,pads[group],a)
        # Preserve each aisle between the screens and rear colonnade.
        tr=f.local((x,w,0),a)
        p=tr @ Vector((-1.36,-1.84,0))
        wall(p.x,p.y,.46,.46,4)
        if deep:
            p=tr @ Vector((-1.43,-6.85,0))
            wall(p.x,p.y,.46,.46,3.3)
        # Short axis-aligned bounds hug the screen as it turns through 46°.
        length=2.28/5
        for j in range(-2,3):
            p=tr @ Vector((-1.39,1.33+j*length,0))
            wall(p.x,p.y,length*c+.1*s,length*s+.1*c,1.16)


def build():
    f.clean()
    f.register({**MATERIALS,VENT:'465361',WOOD:'ad5b32',BARK:'6d4733',
                LEAF:'446834',TIP:'70893d',BLOOM:'df5123',REED:'98a941',
                PLUME:'272935',BILL:'d7381f',FOAM:'b4dfe4',TURF:'21613f',
                PANE:('6eabb7',.2,.21),FRAME:('bbc5cb',.36,.45),
                FILM:('f2f3ee',.51,0),'Rooflight':('476977',.21,.38)})
    for name,alpha in ((PANE,.44),(FILM,.84)):
        pane=B.data.materials[name]
        pane.node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value=alpha
        pane.surface_render_method='BLENDED'
    labs()
    place('Engineering','Ramp',ramp,0,0,pads['Engineering'],0)
    garden()
    driving_range()
    station=supply_station()
    houses=greenhouses()
    root=f.ROOT
    path=root/'art/XA_BaminHill.blend'
    (root/'art/exports').mkdir(exist_ok=True)
    if path.exists():
        backup=root/'.work/bamin-backup'
        backup.mkdir(parents=True,exist_ok=True)
        copy2(path,backup/f'{time_ns()}.blend')
    (root/'src/scene/bamin.json').write_text(
        json.dumps(dict(towerFaces=[front,tower_back],walls=walls,bays=bays,
                        court=[[x,-w] for x,w in court_plan],station=station,
                        greenhouses=houses),
                   separators=(',',':')).replace('],[','],\n[')+'\n',
        encoding='utf-8')
    B.context.scene.render.filepath='//'
    for screen in B.data.screens:
        for area in screen.areas:
            for space in area.spaces:
                if space.type=='FILE_BROWSER' and space.params:
                    # Overwrite the full old value. Shortening a C string
                    # alone can leave the original home path after the NUL.
                    space.params.directory=b' '*1023
                    space.params.directory=b'//'
    B.ops.wm.save_as_mainfile(filepath=str(path),compress=True)
    B.ops.wm.open_mainfile(filepath=str(path),load_ui=False,use_scripts=False)
    f.export('XA_BaminHill')


if __name__=='__main__':
    build()
