"""B1, Sepang. Plan axes in the batches are east and north, in metres."""
from math import atan, cos, hypot, pi, sin
from fabricate import Batch, local, register, rgb
from sepang import BRICK, CUT, GLASS, LIGHT, MASON, METAL, PLASTER, STONE, WATER, blocks, labels, put

X, Z, BASE = 332, 314.5, -.45
PLINTH = .04
STEP, RUN, COUNT = .17, .33, 18
DECK = PLINTH + 3*COUNT*STEP
STEEL, SHRUB, DECKING = 'B1Frame', 'B1Planter', 'B1PoolDeck'
SLATE, CLAY, IVORY, AQUA = map(rgb, ('304454', '824439', 'ebeade', '327caf'))


def section():
    part = Batch()
    part.tr = local((-Z, -X, 0))
    return part


def install(key, part):
    put(key, lambda: part, 'B1', X, Z, BASE)


def border(x0, x1, z0, z1):
    blocks.append([round((x0+x1)/2, 4), round((z0+z1)/2, 4),
                   round(x1-x0, 4), round(z1-z0, 4)])


def front_bay():
    """One eight-metre bay with a recessed shopfront and planted parapet."""
    m = Batch()
    for side in (-1, 1):
        v = side*23.78
        post = side*26.1
        for h in (0, 4.54):
            m.box(GLASS, 0, v, h+1.95, 7.56, .15, 3.61)
            for j in range(-2, 3):
                m.box(METAL, j*1.52, v+side*.1, h+1.95, .064, .115, 3.69)
            m.box(METAL, 0, v+side*.1, h+2.97, 7.59, .13, .075)
            m.box(CUT, 0, v+side*.1, h+.131, 7.54, .26, .18)
            m.box(PLASTER, 0, side*25.56, h+4.23, 8, 3.78, .66)
            m.box(LIGHT, 0, side*25.14, h+3.845, 1.93, .245, .103)
        m.box(BRICK, -3.55, post, 4.46, .87, .79, 8.91)
        m.box(MASON, -3.55, post, .25, .96, .89, .42)
        m.box(BRICK, -3.55, side*23.95, 4.47, .85, .46, 8.92)
        for j in range(8):
            m.box(METAL, j-3.5, post, 5.11, .045, .065, 1.11)
        for h in (4.71, 5.18, 5.64):
            m.box(METAL, 0, post, h, 8, .073, .061)
        m.box(PLASTER, 0, side*25.11, 8.94, 8, 4.64, .56)
        m.box(STONE, 0, side*26.97, 9.42, 8, .73, .44)
        # Different clusters along a bay break up the silhouette of the vines.
        tones = ('5c8c49', '719e4f', '87ab59', '497b48', '9eaf60')
        for j in range(13):
            u = .612*(j-6)
            dz = .32+.15*sin(j*7.15)
            m.sphere(SHRUB, u, side*26.97, 9.58, .51, .48, dz, 6, 3, color=rgb(tones[j%5]))
            if j%4:
                m.sphere(SHRUB, u+.09, side*27.39, 9.56-dz, .19, .17, 1.5*dz,
                         5, 3, color=rgb(tones[(j+2)%5]))
    return m


def podium(m):
    # Retain the open arcades on both sides. Their finished floor is shared
    # with the bottom of the west stair and with the B1 door probe.
    m.box(MASON, Z, X, -.96, 119.7, 54.9, 2)
    m.box(BRICK, 318, X, 4.23, 112, 47.39, 8.43)
    m.box(PLASTER, 318, X, 8.62, 112.04, 47.38, .31)
    for i in range(14):
        z = 266+8*i
        put('Veranda', front_bay, 'B1', X, z, BASE)
        for x in [305.9, 358.1]:
            border(x-.45, x+.45, z-4.03, z-3.07)
    for x in (305.9, 358.1):
        m.box(BRICK, 373.6, x, 4.45, .82, .79, 8.9)
        border(x-.4, x+.4, 373.19, 374.01)
    for x in (308.21, 355.79):
        border(x-.17, x+.17, 261.88, 374.12)
    # The pool walk hides the main beam from the courts. Mount the
    # entrance plaque on its south fascia above the clear crossing.
    m.box(PLASTER, 325, 297.535, 3.72, 3.79, .26, .94)
    labels.append(['B1', 297.37, 325, BASE+3.72])
    for z, s in [(262, -1), (374, 1)]:
        for i in range(7):
            x = X+(i-3)*6.5
            m.box(PLASTER, z+s*.1, x-3.16, 4.36, .21, .34, 8.6)
            for y in [2.38, 6.84]:
                m.box(GLASS, z+s*.056, x, y, .14, 5.43, 2.99)
                for j in range(-2, 3):
                    m.box(METAL, z+s*.16, x+j*1.26, y, .125, .077, 3.06)
    west_corner(m)


def west_corner(m):
    # Round glazed room and roof terrace at the north end of the stair.
    # The two piers at the outer end are clear of the approach from the west.
    m.box(PLASTER, 258, 346.92, DECK-.37, 6.04, 17.84, .74)
    m.box(PLASTER, 258, 346.92, 4.32, 6.04, 17.84, .46)
    for x in (338.55, 344.32, 350.09, 355.34):
        m.box(BRICK, 255.53, x, 2.06, .75, .74, 4.12)
        m.tube(PLASTER, (255.53,x,4.55), (255.53,x,DECK), .27, n=10)
        border(x-.39, x+.39, 255.14, 255.92)
    for k in range(18):
        m.box(STEEL, 255.39, 338.42+k, 5.07, .063, .065, 1.04, color=SLATE)
    for h in (4.73,5.11,5.59):
        m.box(STEEL, 255.39, 346.92, h, .07, 17.8, .07, color=SLATE)
    z, x = 258.28, 349.48
    # Glass mullions project beyond the straight roof parapet.
    border(x-1.23, x+1.23, 261.28, 261.59)
    m.lathe(GLASS, z, x, [(DECK,3.15), (DECK+2.84,3.15)], 24)
    m.lathe(PLASTER, z, x, [(DECK+2.79,3.13), (DECK+2.94,3.61),
                            (DECK+3.25,3.61), (DECK+4.09,2.4),
                            (DECK+4.47,1.21), (DECK+4.61,.24)], 24)
    for i in range(24):
        a = pi*i/12
        u, v = z+3.14*cos(a), x+3.14*sin(a)
        m.box(STEEL, u, v, DECK+1.42, .096, .096, 2.84, color=SLATE)
        if i%4 == 0:
            m.tube(PLASTER, (u,v,DECK), (u,v,DECK+2.84), .134, n=8)
            for r,h,t,k in ((3.61,3.25,2.4,4.09), (2.4,4.09,1.21,4.47), (1.21,4.47,.24,4.61)):
                m.bar(STEEL, (z+r*cos(a),x+r*sin(a),DECK+h),
                      (z+t*cos(a),x+t*sin(a),DECK+k), .068, .082, color=IVORY)
    m.box(PLASTER, 255.23, 346.92, DECK+.24, .64, 17.84, .48)
    for i in range(29):
        v = 338.34+.61*i
        m.sphere(SHRUB, 255.18, v, DECK+.48, .49,.49,.34, 6,3, color=rgb('639446'))
        m.sphere(SHRUB, 254.89, v, DECK+.28, .24,.28,.45+.21*sin(13*i),
                 5,3, color=rgb('4f7844'))
        if i%5 == 2 and abs(v-x) > 3:
            m.tube(STEEL, (255.79,v,DECK), (255.79,v,DECK+1.24), .038, n=5, color=CLAY)
            m.sphere(SHRUB, 255.79, v, DECK+1.27, .55,.64,.59, 7,4, color=rgb('7a9d4c'))
    for x,w in ((305.34,1.1), (307.43,.68), (309.61,.82)):
        m.box(BRICK, 262.44, x, 6.74, 1.35, w, 13.42)
        m.box(PLASTER, 262.44, x, 13.5, 1.49, w+.15, .13)
        border(x-w/2, x+w/2, 261.76, 263.12)


def upper_galleries(m):
    for side in (-1, 1):
        x = X+side*21.25
        # Retain a narrow planter balcony outside and open up the pool side.
        m.box(BRICK, 294.5, x, DECK+2.025, 65, 5.24, 4.05)
        m.box(PLASTER, 294.5, x, DECK+4.26, 65.45, 8.08, .42)
        border(x-2.78, x+2.78, 262, 327)
        for k in range(8):
            z = 266+8*k
            for sign in (-1, 1):
                v = x+sign*2.66
                m.box(GLASS, z, v, DECK+1.77, 7.42, .12, 3.23)
                for j in (-3, -1.5, 0, 1.5, 3):
                    m.box(STEEL, z+j, v+sign*.07, DECK+1.77, .07, .08, 3.4, color=SLATE)
                m.box(STEEL, z, v+sign*.07, DECK+2.72, 7.52, .08, .09, color=SLATE)
                m.box(PLASTER, z-3.83, v, DECK+2, .4, .66, 4.05)
            m.box(LIGHT, z, x-side*3.51, DECK+3.99, 1.56, .15, .095)
            for j in range(5):
                m.sphere(SHRUB, z-3.2+1.6*j, x+side*3.82, DECK+4.46,
                         .99, .39, .3+.06*sin(k+j), 6, 3, color=rgb('62924c'))
        # Deep corner piers and a blue stair core on the east gable.
        for z in (356, 364, 372):
            m.box(BRICK, z, X+side*26.51, 6.87, 2.24, 1.66, 13.67)
            m.box(STONE, z, X+side*26.51, 13.75, 2.36, 1.78, .18)
            border(X+side*26.51-.83, X+side*26.51+.83, z-1.12, z+1.12)


def gymnasium(m):
    m.box(PLASTER, 350.5, X, DECK-.26, 47.2, 48.6, .54)
    m.box(PLASTER, 350.5, X, DECK+4.68, 46.92, 45.6, 9.38)
    m.box(PLASTER, 350.5, X, DECK+9.43, 49.31, 47.24, .42)
    m.box(STONE, 350.5, X, DECK+9.82, 41, 36, .36)
    border(308.16, 355.84, 326.62, 374.12)
    for s in (-1, 1):
        # High clerestories above the brick pilasters.
        for i in range(6):
            z = 330.5+8*i
            x = X+s*22.84
            m.box(BRICK, z-3.37, x, DECK+4.65, .95, .95, 9.25)
            m.box(GLASS, z+.5, x, DECK+6.73, 6.41, .14, 3.11)
            m.box(GLASS, z+.5, x, DECK+2.07, 6.41, .14, 3.22)
            for j in range(4):
                m.box(METAL, z+.5, x+s*.22, DECK+6.3+.52*j, 6.46, .32, .09)
        x = X+s*16
        m.box(STEEL, 372, x, 8.66, 4.62, 7.73, 17.25, color=AQUA)
        m.box(PLASTER, 372, x, 17.49, 5.32, 8.41, .43)
        border(x-3.865, x+3.865, 369.69, 374.31)
        for i in range(4):
            m.box(GLASS, 374.36, x, 2.38+i*4, .14, 5.25, 2.53)
    for x in range(312, 353, 4):
        m.box(BRICK, 327, x, DECK+2.83, .28, 3.98, 5.66)
        m.box(GLASS, 326.81, x, DECK+1.86, .17, 3.48, 3.42)
        m.box(METAL, 326.71, x, DECK+1.86, .11, .09, 3.42)
        m.box(GLASS, 326.96, x, DECK+7.55, .22, 3.51, 2.22)
    m.box(PLASTER, 326.01, X, DECK+4.21, 2.25, 43.1, .57)
    for x in range(314, 351, 6):
        m.box(LIGHT, 325.31, x, DECK+3.887, .32, 1.8, .088)
    # Rooftop lift room with a brick return, parapet and louvres.
    m.box(PLASTER, 332.77, X+11, DECK+10.54, 8.52, 7.76, 4.48)
    m.box(PLASTER, 332.77, X+11, DECK+12.95, 9.25, 8.37, .34)
    m.box(BRICK, 328.43, X+10, DECK+10.73, .22, 4.18, 4.14)
    for k in range(9):
        m.box(METAL, 328.46, X+13.52, DECK+10.15+.25*k, .28, 2.46, .13)


def vault(m):
    # Shallow barrel vault. Each folded fascia follows the same profile
    # as the exposed red portal frames and their suspended light strips.
    curve = [(X+114*sin(i*.018), DECK+9.16-114*(1-cos(i*.018))) for i in range(-8, 9)]
    for i, ((a, h), (b, k)) in enumerate(zip(curve, curve[1:])):
        x, y = (a+b)/2, (h+k)/2
        rot = ((7.5-i)*.018, 0, 0)
        m.box(PLASTER, 294.6, x, y, 66.2, 2.058, .19, rot)
        for u in (261.5, 327.7):
            m.box(STEEL, u, x, y-.044, .16, 2.063, .33, rot, color=CLAY)
        if i%2:
            m.box(STEEL, 294.6, b, k-.16, 66.14, .135, .135, color=SLATE)
    for z in range(263, 328, 8):
        for s in (-1, 1):
            x = X+s*15.7
            m.tube(PLASTER, (z,x,DECK), (z,x,DECK+7.56), .232, n=10)
            m.tube(STEEL, (z,x,DECK), (z,x,DECK+.48), .259, n=10, color=SLATE)
            m.bar(STEEL, (z,x,DECK+6.13), (z,x-s*2.64,DECK+7.81), .13, .18, color=CLAY)
            border(x-.26, x+.26, z-.26, z+.26)
        for j in range(0, 16, 2):
            a,h = curve[j]
            b,k = curve[j+2]
            m.bar(STEEL, (z,a,h-.38), (z,b,k-.38), .29, .39, color=CLAY)
            if j%4 == 0:
                m.box(LIGHT, z, (a+b)/2, (h+k)/2-.65, .25, 1.87, .108)


def pool():
    m = section()
    z = 295
    # Build around a real opening. The stone coping sits flush with the
    # deck, with a shadow line and drain grilles by the overflow channel.
    for side in (-1, 1):
        x = X+side*18.205
        m.box(DECKING, 294.5, x, DECK-.295, 65, 11.41, .59)
        m.box(DECKING, z+side*(29 if side < 0 else 28), X,
              DECK-.295, 8 if side < 0 else 6, 25, .59)
        for v in (.22, .61):
            mat = PLASTER if v < .5 else METAL
            d = .44 if v < .5 else .115
            m.box(mat, z, X+side*(12.5+v), DECK+.008, 50+2*v, d, .022)
            m.box(mat, z+side*(25+v), X, DECK+.008, d, 25+2*v, .022)
        # Stair ladders are inset from the lane ropes.
        for u in (273.3, 316.7):
            for off in (-.33, .33):
                v = X+side*12.5
                pts = [(u+off, v+side*.75, DECK)]
                pts += [(u+off, v+side*(.25+.5*cos(i*pi/8)),
                         DECK+.25+.5*sin(i*pi/8)) for i in range(9)]
                pts.append((u+off, v-side*.25, DECK-.21))
                m.sweep(STEEL, pts, [.037]*len(pts), 6, color=IVORY)
            border(X+side*12.75-.58, X+side*12.75+.58, u-.38, u+.38)
    m.box(DECKING, 261.5, X, DECK-.35, 1, 47.5, .7)
    m.box(DECKING, 326.5, X, DECK-.35, 1, 25, .7)
    m.box(WATER, z, X, DECK-.15, 50, 25, .08)
    for lane in range(-4, 5):
        v = X+lane*2.5
        m.box(STEEL, z, v, DECK-.071, 40, .09, .09, color=IVORY)
        for side in (-1, 1):
            m.box(STEEL, z+side*22.5, v, DECK-.071, 5, .11, .11, color=CLAY)
            for u in (5, 10, 15):
                m.box(STEEL, z+side*u, v, DECK-.069, .55, .102, .113, color=AQUA)
    for lane in range(10):
        x = X+2.5*(lane-4.5)
        for side in (-1, 1):
            u = z+side*25.8
            m.box(PLASTER, u, x, DECK+.314, .45, .5, .63)
            m.box(PLASTER, u, x, DECK+.664, .78, .74, .094)
            m.box(STEEL, u, x, DECK+.724, .76, .72, .03, color=AQUA)
            m.box(STEEL, u-side*.26, x, DECK+.238, .109, .62, .044, color=SLATE)
            border(x-.37, x+.37, u-.39, u+.39)
    install('Aquatics', m)


def staircase(m):
    x, z, y = 306, 258.5, PLINTH
    runs = []
    for flight in range(3):
        runs.append([round(x, 3), round(BASE+y, 3)])
        # Shallow treads are carried by a sloping stringer. Recessed brick
        # and glass close the undercroft so no lower route crosses the run.
        end, top = x+RUN*COUNT, y+STEP*COUNT
        m.box(PLASTER, z, (x+end)/2, (y+top)/2-.255, 5,
              hypot(end-x,top-y)+.09, .42, (atan(STEP/RUN),0,0))
        for i in range(COUNT):
            h = y+(i+1)*STEP
            v = x+(i+.5)*RUN
            m.box(PLASTER, z, v, h-.118, 5, RUN, .236)
            m.box(STEEL, z, v-.105, h+.003, 4.74, .061, .007, color=SLATE)
            if h > .23:
                m.box(BRICK, z+.24, v, (h-.23)/2, 4.52, RUN, h-.23)
        if flight:
            for i in range(4):
                v = x+.78+i*1.45
                m.box(GLASS, 256.474, v, 1.51, .1, 1.31, 2.62)
                m.box(STEEL, 256.4, v, 2.1, .082, 1.39, .064, color=SLATE)
                if flight == 2:
                    m.box(GLASS, 256.474, v, 4.71, .1, 1.31, 2.49)
            m.box(PLASTER, 256.36, (x+end)/2, 3.03, .31, RUN*COUNT, .3)
        if flight < 2:
            m.box(BRICK, z+.24, end+.75, top/2-.17, 4.52, 1.5, top-.34)
            m.box(PLASTER, z, end+.75, top-.21, 5, 1.5, .42)
        for side in (-1, 1):
            u = z+side*2.425
            for j in range(0, COUNT, 2):
                m.box(STEEL, u, x+j*RUN, y+j*STEP+.595, .063, .063, 1.18, color=SLATE)
            for dh in (.41,.74,1.15):
                m.bar(STEEL, (u,x,y+dh), (u,end,top+dh), .063, .066, color=SLATE)
                if flight < 2:
                    m.box(STEEL, u, end+.75, top+dh, .065, 1.5, .066, color=SLATE)
            m.box(STEEL, u, end, top+.58, .076, .076, 1.16, color=SLATE)
        x, y = end+1.5, top
    border(306, end, 256, 256.12)
    border(306, end, 260.88, 261)
    start, limit = round(end, 3), 338
    v = (end+limit)/2
    m.box(BRICK, 258.7, v, 4.32, 4.6, limit-end, 8.56)
    for h in (4.28, DECK-.32):
        m.box(PLASTER, 258, v, h, 6, limit-end, .64)
        for i in range(5):
            m.box(GLASS, 256.34, v+2.18*(i-2), h-2.31, .16, 2.03, 3.13)
            m.box(STEEL, 256.23, v+2.18*(i-2), h-1.44, .09, 2.07, .077, color=SLATE)
        for i in (-1,0,1):
            m.box(LIGHT, 255.58, v+i*4.4, h-.358, .22, 1.67, .086)
    for x in (327.29, 332.39, 337.51):
        m.box(BRICK, 255.49, x, 4.46, .72, .79, 8.85)
        m.box(STONE, 255.49, x, .42, .85, .93, .75)
    border(start, limit, 255, 255.24)
    border(limit-.24, limit, 255, 261)
    border(start, start+.24, 255, 256.08)
    for h in (.31, .66, 1.1):
        m.box(STEEL, 255.13, (end+limit)/2, DECK+h, .098, limit-end, .081, color=SLATE)
        m.box(STEEL, 258, limit-.12, DECK+h, 6, .087, .081, color=SLATE)
        m.box(STEEL, 255.56, end+.11, DECK+h, 1, .087, .081, color=SLATE)
    for i in range(12):
        m.box(STEEL, 255.13, end+i, DECK+.56, .067, .067, 1.12, color=SLATE)
    for i in range(6):
        m.box(STEEL, 255.5+i, limit-.12, DECK+.56, .067, .067, 1.12, color=SLATE)
    for a,b in ((308.12,start), (limit,355.88)):
        m.box(PLASTER, 261.1, (a+b)/2, DECK+.48, .39, b-a, .96)
        m.box(METAL, 261.1, (a+b)/2, DECK+1.05, .16, b-a, .18)
        border(a, b, 260.88, 261.34)
    return {'runs': runs, 'count': COUNT, 'rise': STEP, 'going': RUN,
            'width': 5, 'z': z, 'landing': [start,limit,255,261]}


def activity_centre():
    register({STEEL: ('ffffff', .53, .13), SHRUB: 'ffffff', DECKING: ('bf9875', .74)})
    # Batch the non-repeating structure by material in one coordinate
    # frame. The linked eight-metre bays and the water remain separate.
    body = section()
    podium(body)
    upper_galleries(body)
    gymnasium(body)
    vault(body)
    stairs = staircase(body)
    install('Centre', body)
    pool()
    top = round(BASE+DECK, 3)
    return {'stair': stairs, 'pool': [332, 295, 12.5, 25, round(top-.11, 3)],
            'deck': [X, 294, 23.75, 33, top], 'base': [X, Z, 27.45, 59.85, round(BASE+PLINTH, 3)]}
