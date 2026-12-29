"""Northern sports park, academic and service buildings. Metres from East Gate."""
from math import sin, cos, pi, hypot, atan2
from pathlib import Path
from random import Random
from time import time_ns
from shutil import copy2
import json
import sys
import bpy as B

sys.path.insert(0,str(Path(__file__).resolve().parent))
import fabricate as f
from campus import base, roof, window, STONE, GLASS, PLASTER, BRICK, CUT, METAL, MASON, LIGHT

base()
f.register(dict(CampusVent='818789', NorthRoof=('e2e3de',.46,.23), NorthFin=('b8c0c6',.41,.58),
                NorthGlass=('375660',.26,.22), NorthSlate='304d56', NorthGold=('efc460',.49,.33),
                Bush='45713c', GrassTip='809a46',Parcel='ceab71',Teal='2d6e73'))
root=f.ROOT
names=dict(AQ='爱秋体育馆',SWIM='游泳馆',AIR='航空航天学院',LA1='实验动物中心一期',
           LA2='实验动物中心二期',CLUB='教工俱乐部',CAN='思源餐厅',EXP='快递服务中心')
rand=Random(498)
walls,steps,entries=[],[],[]
letters={
    '爱':'11-71-90 22-33 42-53 82-73 14-13-93-94 15-95 43-36-29 46-86-67-49 46-57-99',
    '秋':'11-30-40 13-43 30-39 34-25-17 34-46 53-55 71-76-59 93-85 76-99',
    '体':'31-13-05 25-29 43-93 61-69 64-45-37 64-86-97 57-87',
    '育':'40-51 12-92 42-24-84 73-94 29-25-85-89-79 26-86 28-88',
    '馆':'11-03 13-42-33 24-28-46 61-72 54-52-92-94 64-84-86-66-69-99-97-67',
    '游':'11-22 14-25 18-37 40-51 32-62 42-45-39 44-54-59-49 71-63 72-92 74-94-86-89-79 66-96',
    '泳':'11-22 14-25 18-37 50-61 43-63-69-59 35-55-48 94-76 64-77-99',
    '思':'11-91-95-15-11 51-55 13-93 17-09 36-38-49-79-88 56-67 87-98',
    '源':'11-22 14-25 18-37 39-43-41-91 71-63 53-93-96-56-53 54-94 76-79-69 57-48 87-98',
    '餐':'31-33 32-52 13-43-34-15 61-91-82-64 62-83-94 15-33-54-76-96 38-35-75-78-38 36-76 38-39-49 57-89 87-78',
    '厅':'11-91 21-26-19 43-93 73-79-69',
    '航':'21-12 19-22-42-49-39 24-34 05-55 26-37 60-71 52-92 59-66-64-84-88-99',
    '空':'40-51 14-12-92-94 43-24 63-84 35-75 55-59 19-99',
    '天':'21-81 51-55-38-19 14-94 55-68-99',
    '学':'10-21 40-51 80-62 14-12-92-94 34-74-55-59-49 16-96',
    '院':'19-11-41-24-46-37 61-72 53-52-92-93 64-84 55-95 65-67-59 85-88-99',
    '教':'12-42 21-24 14-54 51-23-15 25-45-37-39-29 17-46 71-53 63-93 83-67-59 64-77-99',
    '工':'11-91 51-59 19-99',
    '俱':'31-13-05 25-29 51-81-87-57-51 53-83 55-85 47-97 58-49 88-99',
    '乐':'11-91 21-15-95 53-59-49 36-18 76-98',
    '部':'21-32 12-52 23-24 43-44 15-55 16-56-59-19-16 69-61-91-74-96-87',
    '快':'13-05 21-29 33-45 43-83-86 65-61 46-96 66-49 66-99',
    '递':'11-22 14-24-27-18 18-38-59-99 40-51 80-71 42-92-94-44-46-96-98-88 62-69 65-48',
    '服':'19-21-41-49-39 24-44 26-46 59-61-91-93-83 64-94-77-69 64-77-99',
    '务':'31-14 22-82-54-16 24-55-96 26-86-89-79 54-47-29',
    '中':'12-92-96-16-12 51-59',
    '心':'23-15-07 34-37-48-68-78-76 41-53 84-96',
    '实':'40-51 13-11-91-93 33-44 24-35 71-66-48-29 16-96 67-98',
    '验':'11-41-36 22-16-46-49-39 17-37 54-71-94 64-84 55-67 75-77 95-88 59-99',
    '动':'11-41 14-44 34-18-48 36-49 53-93-99-89 71-76-59',
    '物':'21-13 13-43 31-39 15-45 61-43 53-93-99-89 63-55-46 83-76-59',
    '一':'15-95','二':'22-82 18-98','期':'12-52 21-26 41-46 23-43 25-45 16-56 27-19 47-58 59-66-61-91-99-89 63-93 66-96',
}


def sign(b,s,x,y,z,k):
    b.box('NorthSlate',x,y,z,(len(s)*1.25+.61)*k,.192,k*1.35)
    for j,ch in enumerate(s):
        t=x+(j-(len(s)-1)*.5)*1.25*k
        for stroke in letters[ch].split():
            pts=[(t+(int(p[0])-5)*k*.114,y-.144,z+(5-int(p[1]))*k*.114) for p in stroke.split('-')]
            for q,r in zip(pts,pts[1:]):
                b.bar('NorthGold',q,r,.081*k,.081*k)


def marker(store,key,b,x,y,w,d,h):
    u,v,_=b.tr@f.Vector((x,y,0))
    a=atan2(b.tr[1][0],b.tr[0][0])
    store.append([key,*[round(v,6) for v in (u,v,w,d,a,h)]])


def stair(b,key,mid,w,n,landing,rail=3,rise=.14):
    start=-landing-n*.38
    def slab(v,d,h):
        b.box(CUT,mid,v,h/2-.12,w,d,h+.24)
        marker(steps,key,b,mid,v,w,d,h)
    for j in range(n):
        slab(start+.38*(j+.5),.38,rise*(j+1))
    slab(-landing/2,landing,n*rise)
    for i in range(rail+1):
        t=mid+(.5-i/rail)*(w-.27)
        for j in sorted(set([0,n-1,*range(3,n,4)])):
            v=start+.38*(j+.5)
            z=(j+1)*rise
            b.tube('NorthFin',(t,v,z-.042),(t,v,z+.93),.039,n=8)
        for z in (.49,.93):
            b.tube('NorthFin',(t,start+.19,z+rise),(t,-landing-.19,z+rise*n),.047)
        marker(walls,key,b,t,start+n*.19,.112,n*.38,n*rise+1)
    marker(entries,key,b,mid,0,w,n*.38,n*rise)
    if n<10:return
    for side in (-1,1):
        t=mid+(w/2+1.34)*side
        for i in range(9):
            v=start+.57+1.14*i
            h=(i+1)*3*rise
            b.box(STONE,t,v,h/2-.14,2.6,1.14,h+.28)
            for j in range(6):
                b.sphere('Bush' if j%2 else 'GrassTip',t+(j-2.5)*.38,v+rand.uniform(-.145,.145),
                         h+.135,.366,.334,.258,6,4)
        marker(walls,key,b,t,start+n*.19,2.63,n*.38,n*rise+.46)


def vaulted_roof(tag,origin,width,length,base,pool):
    """The gym has a folded ridge. The pool spans its hall with a barrel."""
    b=f.Batch()
    b.tr=f.local(origin,-pi/2)
    def top(x):
        u=(x-width/2)/(width/2+1.4)
        return base+(6.31*(1-u*u) if pool else max(0,1-1.28*abs(u))*9.48)
    runs=36 if pool else 32
    pts=[-1.4+i*(width+2.8)/runs for i in range(runs+1)]
    for i,(x,y) in enumerate(zip(pts,pts[1:])):
        z,h=top(x),top(y)
        b.prism('NorthRoof',[(x,z-.34),(y,h-.34),(y,h),(x,z)],length/2,length+3.25)
        b.bar('NorthFin',(x,-1.6,z+.043),(x,length+1.6,z+.043),.098,.082)
        if pool and i%8==4:
            b.bar('NorthGlass',(x,4,z+.29),(x,length-4,z+.29),1.88,.41)
        for side in (-1,1):
            v=length+.09 if side==1 else -.09
            b.prism('NorthGlass',[(x,base-.91),(y,base-.91),(y,h-.18),(x,z-.18)],v,.14)
            b.box('NorthFin',x,v,(base+z)/2-.5,.091,.31,z-base+1)
            b.bar(PLASTER,(x,v,z),(y,v,h),.77,.78)
    for side in (-1,1):
        v=length+.312 if side==1 else -.312
        for j in range(1,10):
            depth=(1-j/10)**.5 if pool else (1-j/10)/1.28
            b.box('NorthFin',width/2,v,base+(.631 if pool else .948)*j,(width+2.8)*depth,.374,.108)
    for v in [-1.11,*range(6,length,12),length+1.1]:
        b.bar('NorthFin',(0,v,base-.83),(width,v,base-.83),.252,.284)
        for j in range(12):
            x=j*width/12
            y=x+width/12
            b.bar('NorthFin',(x,v,top(x)-.48),(y,v,top(y)-.48),.28,.236)
            b.bar('NorthFin',(x,v,base-.83),(y,v,top(y)-.48),.16,.185)
    b.finish(tag+'_Truss',names[tag])


def sports(pool=False):
    if pool:
        tag,w,d,x,y,h='SWIM',74,134,340,825,13.67
    else:
        tag,w,d,x,y,h='AQ',92,104,367.5,987.6,17.6
    base=(x,y,0)
    tr=f.local(base,-pi/2)
    b=f.Batch()
    b.tr=tr
    b.box(BRICK,w/2,d/2,h/2-.61,w,d,h-.93)
    plinth=.94 if pool else 3.609
    b.box(MASON,w/2,d/2,(plinth-.61)/2,w+.35,d+.35,plinth+.61)
    b.box(PLASTER,w/2,d/2,plinth,w+.59,d+.59,.236)
    b.box(PLASTER,w/2,d/2,h-.75,w+.18,d+.18,.82)
    marker(walls,tag,b,w/2,d/2,w+.78,d+.78,h+8)
    for k,(u,v,L) in enumerate([(0,0,w),(w,0,d),(w,d,w),(0,d,d)]):
        b.tr=tr@f.local((u,v,0),k*pi/2)
        # A continuous ventilation band wraps all four faces.
        b.box('CampusVent',L/2,-.099,h-2.68,L,.22,3.89)
        for t in range(12):
            b.box('NorthFin',L/2,-.32,h-4.17+t*.263,L,.365,.073)
        n=round(L/4.15)
        for j in range(n+1):
            b.box(PLASTER,j*L/n,-.32,h-2.7,.12,.384,3.32)
        for z in (h-4.48,h-.956):
            b.box(PLASTER,L/2,-.269,z,L+.57,.68,.324)
        n=round(L/5.27)
        for j in range(n):
            t=(j+.5)*L/n
            if k%2==0 and abs(t-L/2)<16:
                continue
            b.box(STONE,j*L/n,-.174,(h-4.42)/2,.391,.42,h-4.38)
            if pool or j%3==1:
                window(b,None,t,4.137 if not pool else 2.96,3.4,h-(9.19 if not pool else 7.98),
                       -.048,3,depth=.223)
            else:
                # Carry the arched fanlight glass into the opening below.
                b.box('NorthGlass',t,-.084,7.61,2.52,.19,5.72)
                b.box(METAL,t,-.198,10.46,2.53,.061,.08)
                b.box(METAL,t,-.198,7.61,.06,.061,5.72)
                b.prism('NorthGlass',[(t+1.26*cos(i*pi/18),10.46+1.26*sin(i*pi/18)) for i in range(19)],
                        -.121,.155)
                b.arch(CUT,t,10.46,1.26,1.42,-.19,.35,18)
                for side in (-1,1):
                    b.box(PLASTER,t+1.345*side,-.159,7.59,.172,.314,5.77)
                b.box(PLASTER,t,-.202,4.76,2.94,.521,.201)
        if k%2:continue
        rises=8 if pool else 27
        z0=.14*rises
        window(b,None,L/2,z0,30,h-5.11-z0,-.084,24,depth=.361)
        b.box(PLASTER,L/2,-.568,z0+4.43,17.03,2.47,.443)
        for t in (-8.27,8.27):
            b.box(PLASTER,L/2+t,-1.19,z0+2.27,.461,.768,4.56)
            marker(walls,tag,b,L/2+t,-1.19,.51,.863,z0+4.6)
        for j in range(8):
            b.box(LIGHT,L/2+(j-3.5)*2.02,-.942,z0+4.17,1.095,.24,.086)
            b.box(METAL,L/2+(j-3.5)*2.02,-.207,z0+1.23,.068,.105,.62)
        sign(b,names[tag],L/2,-1.938,z0+4.53,1.27)
        stair(b,tag,L/2,28,rises,4.32,7)
    b.finish(tag+'_Hall',names[tag])
    vaulted_roof(tag,base,w,d,h,pool)

masters={}


def academic(key,idx,x,y,w,d,n,a,door=False,flat=False):
    tag=key+'_'+idx
    tr=f.local((x,y,0),a)
    b=f.Batch()
    b.tr=tr
    height=4.48+(n-1)*4
    b.box(MASON,w/2,d/2,2.143,w,d,4.68)
    b.box(PLASTER,w/2,d/2,4.33,w+.81,d+.81,.3)
    marker(walls,key,b,w/2,d/2,w+.79,d+.79,height+3)
    for k,(u,v,L) in enumerate([(0,0,w),(w,0,d),(w,d,w),(0,d,d)]):
        b.tr=tr@f.local((u,v,0),k*pi/2)
        for j in range(L//4):
            t=j*4+2
            b.box(STONE,t-2,-.196,2.14,.53,.477,4.67)
            b.box(CUT,t-2,-.212,.45,.676,.609,1.037)
            window(b,None,t,.7 if door and not k and abs(t-L/2)<5 else 1.07,
                   3.07,3.08,-.058,4,depth=.231)
        if not k and door:
            stair(b,key,w/2,12,5,2.43,3)
            b.box(PLASTER,w/2,-1.391,4.78,13.36,2.973,.369)
            sign(b,names[key],w/2,-2.994,4.84,.96)
            for t in (-4,0,4):
                b.box(LIGHT,w/2+t,-1.36,4.571,1.113,.22,.059)
    b.finish(tag,names[key])
    for level in range(n-1):
        master=(key,w,d)
        if master in masters:
            obj=masters[master].copy()
            f.coll(names[key]).objects.link(obj)
        else:
            b=f.Batch()
            b.box(BRICK,w/2,d/2,2,w,d,4)
            for k,(u,v,L) in enumerate([(0,0,w),(w,0,d),(w,d,w),(0,d,d)]):
                b.tr=f.local((u,v,0),k*pi/2)
                b.box(PLASTER,L/2,-.142,.16,L,.353,.226)
                for j in range(L//4):
                    t=j*4+2
                    b.box(STONE,t-2,-.142,2,.413,.414,4)
                    if flat and j%4==0:
                        b.box('CampusVent',t,-.12,2.14,2.89,.32,2.3)
                    else:
                        window(b,None,t,.933,2.86,2.47,-.078,4,depth=.26)
                        b.box(CUT,t,-.163,.867,3.12,.456,.127)
            masters[master]=obj=b.finish(tag+'_Floor',names[key])
        obj.location=(x,y,4.48+level*4)
        obj.rotation_euler.z=a
    if flat:
        b=f.Batch()
        b.tr=tr
        b.box(PLASTER,w/2,d/2,height,w+.64,d+.64,.41)
        for side in (-1,1):
            b.box(CUT,w/2,d*(.5+.5*side),height+.42,w,.29,1.02)
            b.box(CUT,w*(.5+.5*side),d/2,height+.42,.29,d,1.02)
        for j in range(3):
            b.box('CampusVent',w/2+(j-1)*4.16,d/2,height+.794,3,2.6,1.31)
        b.finish(tag+'_Roof',names[key])
    else:
        # The shared hip roof needs > 8 metres of straight ridge for its
        # two 4 m end caps. Extend the short cross-wing at both gables.
        extra=max(0,(8.6-w+d)/2)
        roof(tag+'_Roof',(x-extra*cos(a),y-extra*sin(a),0),a,w+2*extra,d,
             height,3.26,1.51,False,names[key])


def canteen_annex():
    # Way 1459556764, converted to campus north/west metres (see refs/来源.md).
    # The ends turn back above the shared terrace. Only the front row of
    # columns reaches the edge of the curved deck, leaving a public arcade.
    south=[(396,1128),(392.2,1128),(387.7,1126.9),(382.9,1124.1),(380,1121.2),
           (376.9,1118.3),(373.5,1114.4),(372.5,1108.1),(375.1,1103.9),
           (378.5,1101.3),(383.5,1099.1),(388.3,1098.7),(393.6,1100.1),
           (397.4,1101.3),(403,1105.6),(405.8,1109.7),(407.2,1114.2),
           (407,1119.6),(405.2,1123.9),(401.3,1127.4)]
    north=[(439.1,1111.8),(442.7,1109.2),(446.4,1108.7),(451.3,1109.2),
           (455.2,1111.5),(458,1116.2),(459.4,1119.1),(459.5,1122.4),
           (459.2,1125.5),(457.1,1129.2),(452.2,1131.4),(447,1131.7),
           (442.5,1130),(439.1,1127.1),(437.1,1122.2),(436.7,1116.9)]
    gallery=[south[14],(407,1107.55),(411.1,1109.5),(414.8,1110.75),
             (418.5,1112),(423,1112.65),(427.6,1113.3),(431.8,1113.25),
             (436.1,1113.2),north[0]]
    west=[north[10],(451.5,1134.8),(442.5,1131.8),(438,1131.9),(432,1134.5),
          (425.4,1135.7),(419,1134.8),(413.3,1131.9),(409.7,1129.2),
          (406.5,1127.4),south[-1],south[0]]
    arcade=[(407.1,1113.9),(412,1115.9),(417.6,1117.5),(423.6,1118.5),
            (430,1118.9),(436.8,1118.5),north[-1]]
    deck=south[:14]+gallery[:-1]+north[:10]+west[:-1]
    ground=south[:16]+arcade+north[:10]+west[:-1]
    entrances=(south[7],south[11],arcade[1],arcade[3],north[2],north[5],west[4])
    b=f.Batch()

    def slab(material,outline,lo,hi):
        b.tr=None
        n=len(outline)
        points=[(x,y,z) for z in (lo,hi) for x,y in outline]
        b.add(material,points,[tuple(reversed(range(n))),tuple(range(n,2*n)),*f.shell(n)])

    def chord(p,q):
        x,y=p
        u,v=q
        b.tr=f.local((x,y,0),atan2(v-y,u-x))
        return hypot(u-x,v-y)

    def facade(outline,base,top,upper=False):
        for p,q in zip(outline,outline[1:]+outline[:1]):
            w=chord(p,q)
            # The return at the service yard is mostly brick, with vents
            # and smaller openings. Ivory piers carry the upper eaves.
            service=not upper and p in west[:-1]
            pier=PLASTER if upper else BRICK
            b.box(BRICK,w/2,.14,(base+top)/2,w,.285,top-base)
            b.box(pier,0,.036,(base+top)/2,.47 if upper else .72,.49,top-base)
            b.box(CUT,0,.013,base+.17,.76,.54,.34)
            if w<2 or (service and west.index(p)%3!=1):
                if w>2:
                    b.box(METAL,w/2,-.04,base+2.46,w*.6,.11,1.28)
                    for j in range(6):
                        b.box('NorthFin',w/2,-.15,base+1.93+j*.21,w*.61,.22,.09)
                continue
            door=not upper and p in entrances
            sill=base+(.46 if upper else .12 if door else .26)
            width=w-(.59 if upper else 1.18)
            panes=4 if door else max(3,round(width/.95))
            window(b,None,w/2,sill,width,top-sill-.25,-.066,panes,depth=.11)
            b.box(CUT,w/2,-.09,sill-.074,width+.19,.32,.14)
            if door:
                b.box(METAL,w/2,-.15,.24,width*.5,.05,.23)
                for side in (-1,1):
                    b.box('NorthGold',w/2+side*.134,-.192,1.26,.058,.105,.84)
                b.box(PLASTER,w/2,-.33,3.79,width+.44,.91,.16)
            if not upper and p not in west:
                b.box(LIGHT,w/2,-.63 if door else -.165,3.683 if door else top-.195,
                      1.92 if door else .87,.09,.066)

    def railing(length,z):
        b.box(PLASTER,length/2,0,z+.14,length+.09,.29,.28)
        b.box(PLASTER,length/2,0,z+.98,length+.09,.2,.14)
        b.box('NorthFin',length/2,0,z+.56,length+.05,.074,.07)
        count=max(1,round(length/2))
        for i in range(count):
            b.box(PLASTER,i*length/count,0,z+.59,.137,.153,.75)

    slab(MASON,ground,-.24,.139)
    facade(ground,0,3.97)
    slab(PLASTER,deck,3.92,4.21)
    slab(BRICK,deck,4.19,4.32)
    for p,q in zip(deck,deck[1:]+deck[:1]):
        w=chord(p,q)
        b.box(PLASTER,w/2,-.14,4.07,w+.21,.49,.29)
    for ring in (south,north):
        facade(ring,4.29,8.23,True)
        slab(PLASTER,ring,8.19,8.52)
        slab(BRICK,ring,8.49,8.61)
        for p,q in zip(ring,ring[1:]+ring[:1]):
            w=chord(p,q)
            b.box(PLASTER,w/2,-.22,8.31,w+.29,.61,.27)
            b.box(CUT,w/2,-.48,8.22,w+.28,.13,.17)
            railing(w,8.61)

    # Keep the gaps between individual piers traversable at ground level.
    piers=[]
    for i,(p,q) in enumerate(zip(gallery,gallery[1:])):
        w=chord(p,q)
        if i:
            b.box(CUT,0,.32,.26,.71,.71,.76)
            b.box(PLASTER,0,.32,2.21,.44,.44,3.62)
            b.box(PLASTER,0,.32,3.78,.68,.68,.34)
            marker(piers,'CAN',b,0,.32,.71,.71,3.92)
        b.box(LIGHT,w/2,1.82,3.88,1.01,.26,.09)
        if i!=1:
            railing(w,4.32)
    for p,q in zip(west,west[1:]):
        railing(chord(p,q),4.32)

    # Connect the open bay to the opposite second-floor glazing.
    width=chord(gallery[1],gallery[2])
    b.box(PLASTER,width/2,-3.55,4.05,width,7.16,.37)
    b.box(BRICK,width/2,-3.56,4.27,width-.14,7.12,.094)
    for p in (gallery[1],gallery[2]):
        railing(chord(p,(p[0]+3.05,p[1]-6.44)),4.32)

    # Roof planting is inset so both decks retain a continuous brick walk.
    def bed(ring,x,y,z):
        slab(PLASTER,ring,z-.023,z+.134)
        lawn=[(x+.95*(u-x),y+.95*(v-y)) for u,v in ring]
        slab('GrassTip',lawn,z+.12,z+.16)
    bed([(448+.69*(x-448),1120+.69*(y-1120)) for x,y in north],448,1120,8.61)
    bed([(410,1121),(411.7,1117.3),(415,1115.9),(418.2,1117.3),
         (421.5,1120.1),(425,1120.7),(430.4,1118.4),(433,1119.3),
         (434.5,1123.1),(433,1127.4),(429.3,1130.1),(423.4,1131.3),
         (418.7,1129.8),(414.3,1127.4)],422,1124,4.32)
    b.tr=f.local((389.5,1113,0),.38)
    for i in (-1,1):
        b.box(CUT,0,i*4.9,8.77,9.1,1.95,.38)
        b.box('GrassTip',0,i*4.9,8.99,8.56,1.46,.12)
    b.finish('CAN_Annex',names['CAN'])
    return dict(outline=ground,piers=piers)


def canteen():
    b=f.Batch()
    rx,ry,height,size=32.2,25.3,12.19,44
    tr=f.local((427.3,1080.1,0))
    b.tr=tr
    for z,w,h,m in [(.24,0,.84,MASON),(height,.97,.26,PLASTER),(height+.24,.36,.28,BRICK)]:
        ring=[((rx+w)*cos(j*2*pi/size),(ry+w)*sin(j*2*pi/size)) for j in range(size)]
        points=[(u,v,z+s*h/2) for s in (-1,1) for u,v in ring]
        b.add(m,points,[tuple(reversed(range(size))),tuple(range(size,2*size)),*f.shell(size)])
    for j in range(size):
        a=j*2*pi/size
        c=(j+1)*2*pi/size
        u,v=rx*cos(a),ry*sin(a)
        s,t=rx*cos(c),ry*sin(c)
        length=hypot(s-u,t-v)
        b.tr=tr@f.local((u,v,0),atan2(t-v,s-u))
        b.box(BRICK,length/2,.118,height/2,length,.239,height)
        b.box(CUT,0,0,height/2,.283,.398,height)
        marker(walls,'CAN',b,length/2,.06,length+.03,.327,height)
        for k in range(3):
            h=k*(height/3)
            window(b,None,length/2,h+.628,length-.38,2.66,-.043,3,depth=.152)
            b.box(PLASTER,length/2,-.097,h+.504,length,.413,.182)
    b.tr=tr
    # Cover the enclosed volume too, for recovery from a pre-build save.
    for k in range(-int(rx)+1,int(rx)):
        r=(ry-.2)*(1-(abs(k)/rx)**2)**.5
        marker(walls,'CAN',b,k,0,1.01,2*r,height)
    b.tr=f.local((395.1,1080.1,0),-pi/2)
    stair(b,'CAN',0,10,4,2.46,2)
    b.box(PLASTER,0,-.948,4.1,11.18,3.713,.33)
    sign(b,names['CAN'],0,-2.913,4.163,.95)
    for x in (-3.29,0,3.29):
        b.box(LIGHT,x,-1.4,3.908,1.11,.227,.071)
    b.finish('CAN_Oval',names['CAN'])


def express():
    b=f.Batch()
    b.tr=f.local((294,1196,0))
    b.box(STONE,24,8,2.07,48,16,4.56)
    marker(walls,'EXP',b,24,8,48.31,16.38,4.7)
    b.box('NorthFin',24,7.18,4.43,50,21.66,.41)
    for j in range(12):
        x=j*4+2
        b.box('Teal',x,-.091,1.88,3.72,.23,3.88)
        b.box('NorthFin',x-1.88,-2.94,2.14,.154,.17,4.43)
        marker(walls,'EXP',b,x-1.88,-2.94,.18,.18,4.31)
        b.box(LIGHT,x,-1.529,4.19,1.19,.42,.059)
        if j%3:
            for k in range(4):
                for r in range(6):
                    b.box('NorthSlate',x+(k-1.5)*.798,-.237,.44+r*.52,.755,.194,.482)
                    b.box('NorthFin',x+(k-1.25)*.798,-.347,.44+r*.52,.11,.032,.078)
        else:
            window(b,None,x,.076,3.08,3.4,-.218,4,depth=.179)
        b.tr=f.local((342,1212,0),pi)
        window(b,None,x,1.03,2.46,2.28,-.061,2)
        b.tr=f.local((294,1196,0))
    for k in range(4):
        b.box('NorthGlass',24,1.62+k*3.81,4.776,43,1.03,.31)
    sign(b,names['EXP'],24,-3.88,4.49,1.04)
    for j in (3,7,10):
        x=j*4+2
        b.box(MASON,x,-1.29,.422,2.84,.922,1.012)
        marker(walls,'EXP',b,x,-1.29,2.84,.922,1.01)
        for k in range(5):
            b.box('Parcel',x+(k-2)*.53,-1.31,1.116,.462,.356,.41)
            b.box(PLASTER,x+(k-2)*.53,-1.51,1.171,.181,.088,.083)
    b.finish('EXP_Lockers',names['EXP'])


sports()
sports(True)
academic('AIR','Gate',72.3,935.5,100,16,5,-pi/2,True)
academic('AIR','North',103.5,935.5,100,16,5,-pi/2)
academic('AIR','Core',88.3,897.5,24,16,4,-pi/2)
academic('LA1','Main',97,1226.5,36,56,2,-pi/2,True,True)
academic('LA1','Annex',97,1267,24,56,2,-pi/2,False,True)
academic('LA1','South',97,1243,16,20,2,-pi/2,False,True)
academic('LA2','Second',178,1180,56,32,3,0,True,True)
academic('CLUB','Hall',-90,1076.5,52,16,3,-pi/2,True)
academic('CLUB','Studio',-56.5,1058,32,12,2,-pi/2)
canteen()
annex=canteen_annex()
express()
path=root/'art/XA_NorthCore.blend'
(root/'art/exports').mkdir(exist_ok=True)
if path.exists():
    copy2(path,root/'.work'/f'XA_NorthCore-{time_ns()}.blend')
(root/'src/scene/northCore.json').write_text(
    json.dumps(dict(walls=walls,steps=steps,entries=entries,annex=annex),separators=(',',':')).replace('],[','],\n[')+'\n')
B.context.scene.render.filepath='//'
for screen in B.data.screens:
    for area in screen.areas:
        for space in area.spaces:
            if space.type=='FILE_BROWSER' and space.params:
                space.params.directory=b'//'
B.ops.wm.save_as_mainfile(filepath=str(path),compress=True)
B.ops.wm.open_mainfile(filepath=str(path),load_ui=False,use_scripts=False)
f.export('XA_NorthCore')
