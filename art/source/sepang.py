"""Linked tropical bays and hip roofs. Plan coordinates are north, east."""
import bpy as b
from math import pi, sin, cos, atan, hypot
from pathlib import Path
from time import time_ns
from shutil import copy2
import json
from mathutils import Vector
import fabricate as f
from campus import STONE, PLASTER, CUT, BRICK, GLASS, METAL, ROOF, LIGHT, MASON, MATERIALS
from fabricate import Batch

LEAF, SLAT, WATER = 'SepangLeaf', 'SepangTeak', 'SepangPool'
links, blocks, stairs, labels = {}, [], [], []
f.clean()
f.register({**MATERIALS, LEAF:'537835', SLAT:'754530', WATER:('2b98b5',.2)})
SOUTH = -pi/2

def put(key, make, name, x, z, h, angle=SOUTH):
    if key in links:
        ob=b.data.objects.new(name+'_'+key, links[key])
        f.coll(name).objects.link(ob)
    else:
        ob=make().finish(name+'_'+key,name)
        links[key]=ob.data
    ob.location=(x,-z,h)
    ob.rotation_euler.z=angle
    return ob

def column(m,x,y,h=4.2):
    m.lathe(STONE,x,y,[(0,.41),(.19,.41),(.26,.32),(.44,.32),(.48,.25),
                        (h-.53,.22),(h-.46,.32),(h-.29,.32),(h-.24,.4),(h,.4)],12)
    m.box(CUT,x,y,.1,.94,.94,.2)
    m.box(BRICK,x,y,h-.2,.85,.85,.14)
    m.box(PLASTER,x,y,h-.07,1.03,1.03,.14)

def roof(m,w,d,z,rise):
    # Sloped pans meet at a raised ridge, with 32 cm rolls on both faces.
    slope=atan(2*rise/d)
    for s in [-1,1]:
        m.box(ROOF,0,s*d/4,z+rise/2,w,hypot(d/2,rise),.22,(-s*slope,0,0))
        m.box(CUT,0,s*d/2,z-.13,w+.08,.25,.35)
        m.box(ROOF,0,s*d/2,z+.08,w+.19,.3,.13)
        for i in range(int(w/.32)):
            x=-w/2+.17+.32*i
            m.bar(ROOF,(x,s*d/2,z+.13),(x,0,z+rise+.13),.09,.09)
    for sign in [-1,1]:
        x=sign*(w/2-.17)
        for s in [-1,1]:
            m.bar(PLASTER,(x,s*d/2,z+.09),(x,0,z+rise+.09),.32,.32)
            m.bar(ROOF,(x,s*d/2,z+.28),(x,0,z+rise+.28),.24,.17)
    m.tube(ROOF,(-w/2-.36,0,z+rise+.19),(w/2+.36,0,z+rise+.19),.27,n=10)
    for s in [-1,1]:
        m.tube(ROOF,(s*(w/2-.7),0,z+rise+.2),(s*(w/2+.36),0,z+rise+.68),.23,.075,n=8)

def wing(name,x,z,base,n,levels,d=16,dorm=False,porch=0,shop=False):
    """South and north doors have identical finished threshold levels."""
    w=n*4
    height=4.2+3.45*(levels-1)
    floor=base+porch*.15
    def storey(k):
        m=Batch()
        H=4.2 if k==0 else 3.45
        color=BRICK if dorm and 0<k<levels-2 else PLASTER
        m.box(color,0,0,H/2,w,d,H)
        m.box(CUT,0,0,H-.13,w+.48,d+.48,.24)
        for s in [-1,1]:
            for i in range(n):
                u=(i-(n-1)/2)*4
                v=s*d/2
                a=.18 if k==0 else .72
                h=2.98 if not k else 2.01
                m.box(GLASS,u,v+s*.05,a+h/2,2.64,.14,h)
                for du in [-1.36,0,1.36]:
                    m.box(METAL,u+du,v+s*.15,a+h/2,.083,.14,h+.11)
                m.box(METAL,u,v+s*.15,a+h*.78,2.76,.12,.076)
                m.box(CUT,u,v+s*.2,a,2.94,.49,.12)
                m.box(PLASTER,u,v+s*.29,a+h+.12,3.06,.76,.15)
                m.box(STONE,u-1.91,v+s*.13,H/2,.25,.44,H)
                if k==levels-1 and not dorm:
                    m.arch(CUT,u,2.14,1.05,1.21,v+s*.42,.19,n=12)
                if k==0:
                    column(m,u-1.65,v+s*2.44)
                    m.box(LIGHT,u,v+s*1.41,3.94,1.05,.32,.1)
                    if shop:
                        m.box(BRICK if i%2 else SLAT,u,v+s*.95,3.25,3.85,1.98,.13,(-s*.22,0,0))
                        m.box(LIGHT,u,v+s*.27,3.52,2.66,.17,.42)
                if dorm and k and (i+k)%3==1:
                    m.box(STONE,u+1.57,v+s*.36,1.04,.83,.66,.59)
                    for j in range(4):
                        m.box(METAL,u+1.57,v+s*.704,.84+j*.12,.76,.04,.043)
            if k==0:
                m.box(PLASTER,0,s*(d/2+1.4),4.11,w+.7,3.25,.3)
            for j in [-1,0,1]:
                m.box(METAL,s*(w/2+.05),j*3,H*.46, .16,1.14,1.93)
                for u in range(6):
                    m.box(SLAT,s*(w/2+.16),j*3,.87+u*.29,.2,1.21,.1)
            if dorm:
                m.box(CUT,s*(w/2+.21),d*.34,H/2,.21,.2,H)
        return m
    pattern=f'{n}_{d}_{levels}_{int(dorm)}_{int(shop)}'
    for k in range(levels):
        style='Arcade' if k==0 else 'Crown' if k==levels-1 else 'Brick'+str(k%3) if dorm and k<levels-2 else 'Pale'
        put(style+pattern,lambda:storey(k),name,x,z,floor+(4.2+(k-1)*3.45 if k else 0))
    def cap():
        m=Batch()
        rise=min(4,d*.17)
        m.box(STONE,0,0,-.04,w+2,d+2,.31)
        m.add(PLASTER,[(a,b,c) for a in [-w/2,w/2] for b,c in [(-d/2,0),(d/2,0),(0,rise)]],
              [(2,1,0),(3,4,5),(0,1,4,3),(1,2,5,4),(2,0,3,5)])
        roof(m,w+2.55,d+2.55,.22,rise)
        return m
    put('Ridge'+pattern,cap,name,x,z,floor+height)
    blocks.append([x,z,d+.3,w+.3])
    m=Batch()
    m.box(MASON,0,0,-.96-porch*.075,w+.6,d+5.7,2+porch*.15)
    for sign in [-1,1]:
        for i in range(n):
            blocks.append([x+sign*(d/2+2.44),z+(i-(n-1)/2)*4-1.65,.93,.93])
        if porch:
            edge=d/2+2.85
            for j in range(porch):
                high=.15*(porch-j)
                m.box(CUT,0,sign*(edge+.2+j*.4),high/2-porch*.15-.08,20,.405,high+.18)
            stairs.append([x+sign*edge,z,sign,porch,base])
            for u in [-9.8,0,9.8]:
                for j in [0,porch]:
                    m.box(METAL,u,sign*(edge+.4*j),.43-.15*j,.065,.065,.96)
                m.bar(METAL,(u,sign*edge,.91),(u,sign*(edge+.4*porch),.91-.15*porch),.08,.08)
    labels.append([name,x-d/2-3.06,z,floor+3.72])
    put(name+'Foot',lambda:m,name,x,z,floor)

def arcade(name,x,z,h,bays,angle=SOUTH):
    def segment():
        m=Batch()
        for v in [-1.74,1.74]:
            column(m,-2,v,3.5)
            m.box(PLASTER,0,v,3.48,4,.41,.32)
        m.box(STONE,0,0,-.19,4,4.22,.49)
        m.box(LIGHT,0,0,3.4,.59,.55,.08)
        roof(m,4,4.87,3.7,.95)
        return m
    for i in range(bays):
        u=(i-(bays-1)/2)*4
        put('Gallery',segment,name,x+u*cos(angle),z-u*sin(angle),h,angle)
        for v in [-1.74,1.74]:
            blocks.append([x+(u-2)*cos(angle)-v*sin(angle),z-(u-2)*sin(angle)-v*cos(angle),.85,.85])

def finish(asset, *, prepare_export=None, **features):
    for screen in b.data.screens:
        for area in screen.areas:
            for sp in area.spaces:
                if sp.type=='FILE_BROWSER' and sp.params: sp.params.directory=b'//'
    b.context.scene.render.filepath='//'
    path=f.ROOT/'art'/(asset+'.blend')
    (path.parent/'exports').mkdir(exist_ok=True)
    if path.exists():
        folder=f.ROOT/'.work'/'my-backups'
        folder.mkdir(exist_ok=True,parents=True)
        copy2(path,folder/(str(time_ns())+'.blend'))
    data={'walls':blocks,'stairs':stairs,'labels':labels,**features}
    (f.ROOT/'src/scene'/(asset+'.json')).write_text(json.dumps(data,separators=(',',':')).replace('],[','],\n[')+'\n')
    b.ops.wm.save_as_mainfile(filepath=str(path),compress=True)
    b.ops.wm.open_mainfile(filepath=str(path),load_ui=False,use_scripts=False)
    assert all(o.type=='MESH' and o.data.vertices for o in b.context.scene.objects)
    if prepare_export:
        prepare_export()
    f.export(asset)
