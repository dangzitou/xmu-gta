"""Tailoring and stance. The left forearm comes forward to cradle the hat."""
from math import sin, cos, pi
from mathutils import Vector
from kah_kee_cast import Batch, bell, sections, form, stroke, piece, power


def shoe(s):
    m = Batch()
    # Heel, welt, instep and rounded toe follow the slight turn of each foot.
    last = [(-245, 8, 26), (-232, 51, 49), (-200, 68, 62), (-155, 74, 73),
            (-122, 72, 92), (-84, 63, 122), (-35, 60, 147), (5, 64, 142),
            (64, 63, 125), (83, 50, 106), (92, 29, 86)]
    def leather(x, z, y):
        angle = .21 if s < 0 else .14
        return (s*122 + x*cos(angle)-s*y*sin(angle), 16*s+y*cos(angle)+s*x*sin(angle), z)

    # Positive local Y is towards the heel. Start each section at the sole.
    def shoemaker(rows, shade, wear):
        profile = []
        for y, w, low, high in rows:
            loop = []
            for i in range(20):
                a = 2*pi*i/20
                u = -power(sin(a), .79)
                v = .5-.5*power(cos(a), .67)
                loop.append(leather(w*u*(1-.17*v), low+(high-low)*v, y))
            profile.append(loop)
        sections(m, profile, shade, wear)

    shoemaker([(y, w+1, 9 if -120 < y < 0 else 0, 23) for y, w, z in last], .49, .06)
    shoemaker([(y, w+3, 17, 25) for y, w, z in last], .85, .18)
    shoemaker([(y, w, 20, z) for y, w, z in last], .96, .26)
    seam = [leather(i*8, 69-35*(i/8)**4, -166+11*(i/8)**2) for i in range(-8, 9)]
    stroke(m, seam, 2.2, .66, .08, 5)
    for i in range(4):
        y = -127+12*i
        high = 90+9*i
        stroke(m, [leather(-26, high-7, y), leather(1, high+3, y+3), leather(25, high-7, y-2)],
               3.8, .75, .13, 6)
    return m


def trousers(s):
    m = Batch()
    cut = [(82, 119, -5, 95, 105), (89, 119, -5, 99, 109), (99, 119, -4, 97, 110),
           (115, 119, -2, 99, 107), (130, 119, 0, 102, 106), (140, 119, 0, 97, 105),
           (160, 120, 1, 99, 107), (218, 121, 3, 102, 111), (332, 120, 2, 105, 111),
           (423, 119, -3, 106, 115), (450, 118, -4, 107, 113), (473, 118, -6, 106, 118),
           (510, 117, -7, 106, 118), (533, 117, -6, 106, 115), (557, 117, -2, 108, 121),
           (672, 116, 0, 110, 131), (788, 114, 6, 112, 146), (878, 109, 9, 118, 152),
           (954, 106, 10, 125, 158), (1080, 105, 5, 120, 154)]

    def crease(x, y, h, a):
        # Pressed front crease, relaxed folds over the knee, break over the instep.
        wave = sin(3*a+.004*h+s) + .52*cos(6*a+.002*h)
        extra = 7*wave + 12*bell(sin(a)/.11)
        f = h + (23*cos(a)+11*s*sin(a))*bell((h-112)/66)
        f += (25*sin(a)-s*8)*bell((h-510)/72)
        shift = s*17*min(1, max(0, (870-h)/450))
        return (x+extra*sin(a), y+shift-extra*cos(a), f)

    form(m, [(h, s*x, y, w, d) for h, x, y, w, d in cut], 32,
         lambda p: .83-.32*bell((p[2]-876)/80),
         lambda p: .18*bell((abs(p[0])-118)/19), .87, crease)
    for h in [112, 125]:
        row = []
        for j in range(25):
            a = 2*pi*j/24
            row.append(crease(s*119+100*power(sin(a), .87), -1-108*power(cos(a), .87), h, a))
        stroke(m, row, 2.3, .83, .12, 5)
    return m


# Jacket flares slightly below the lowest button. The back is one continuous
# volume, with a centre seam and a vent. Cut the lapel panels on that surface.
COAT = [
    (843, 9, 235, 178), (850, 9, 247, 186), (876, 7, 248, 186),
    (959, 5, 245, 185), (1104, 0, 237, 179), (1162, -1, 231, 175),
    (1230, 0, 230, 176), (1324, 1, 233, 179), (1406, 4, 244, 178),
    (1484, 7, 258, 175), (1550, 7, 276, 160), (1570, 5, 274, 151),
    (1590, 3, 252, 140), (1616, 0, 177, 118), (1643, 1, 104, 95),
    (1652, 0, 87, 83),
]


def fold(x, h):
    return (6*sin(.053*x+.003*h) + 3*sin(.1*x-.005*h) +
            5*bell((h-1230)/143)*sin(.021*x+.019*h))*min(1, abs(x)/115)


def coat_y(x, h):
    for p, q in zip(COAT, COAT[1:]):
        if h <= q[0]:
            t = (h-p[0])/(q[0]-p[0])
            y, w, d = [b+(c-b)*t for b, c in zip(p[1:], q[1:])]
            return y - d*max(0, 1-abs(x/w)**2.5)**.4 - fold(x, h)
    return -90


def panel(m, cuts, shine=.12, shade=.94):
    # Each section contains height, left/right edge and the raised relief.
    rows = []
    for h, l, r, lift in cuts:
        row = []
        for i in range(7):
            t = i/6
            x = l+t*(r-l)
            y = coat_y(x, h) - lift
            row.append((x, y-1.5*sin(pi*t), h))
        rows.append(row + [(x, y+lift+9, z) for x, y, z in row[::-1]])
    sections(m, rows, shade, shine, panel=True)


def coat():
    m = Batch()
    def tailor(x, y, z, a):
        hem = max(0, 1-(z-843)/88)
        # Rounded quarters and a centre vent.
        h = z + hem*(20*bell(x/28)+6*sin(2*a))
        return (x, y-fold(x, z)*cos(a), h)
    form(m, [(h, 0, y, w, d) for h, y, w, d in COAT], 64, .98, .05, .8, tailor)
    seam = [(0, y+d+1, h) for h, y, _, d in COAT]
    stroke(m, seam, 2.4, .46, sides=6)
    stroke(m, [(0, y+d+1, h) for h, y, _, d in COAT[:6]], 5.5, .44, sides=6)
    panel(m, [(872, -26, 15, 5), (931, -29, 14, 7), (1098, -32, 13, 7),
              (1227, -33, 19, 7), (1302, -32, 22, 6), (1355, -26, 14, 7)], .01, .45)
    # Single-breasted fastening, with narrow turned-back edges on either side.
    for side in [-1, 1]:
        xs = [(870, 30), (888, 22), (965, 20), (1100, 20), (1162, 22),
              (1230, 20), (1324, 17), (1360, 9)]
        panel(m, [(h, x*side-10, x*side+10, 10) for h, x in xs], .22)
        flap = [(1080, 118, 222, 8), (1087, 111, 226, 10), (1127, 110, 225, 12),
                (1134, 115, 222, 10)]
        panel(m, [(h, l if side>0 else -r, r if side>0 else -l, v) for h, l, r, v in flap], .08)
        # Notch where the lapel turns into the collar.
        lapel = [(1290, 9, 15, 10), (1350, 24, 61, 16), (1430, 43, 110, 20),
                 (1475, 52, 146, 19), (1518, 64, 171, 18), (1531, 69, 129, 18),
                 (1544, 72, 160, 17), (1570, 79, 143, 14), (1606, 89, 115, 11),
                 (1628, 89, 98, 7)]
        panel(m, [(h, a if side>0 else -b, b if side>0 else -a, v) for h,a,b,v in lapel], .17)
        stroke(m, [(a*side, coat_y(a*side, h)-v, h) for h, a, _, v in lapel],
               [2, 3, 4, 4, 4, 4, 4, 4, 3, 1], .94, .27)
    # Shirt, stiff collar, knot and blade.
    panel(m, [(1300, -12, 12, 8), (1430, -39, 39, 10), (1510, -61, 61, 8),
              (1570, -78, 78, 9), (1618, -69, 69, 8), (1641, -53, 53, 7)], .41, 1.19)
    form(m, [(1618, 1, 0, 106, 116), (1646, 1, 0, 94, 98), (1663, 1, 0, 88, 92),
             (1667, 1, 0, 85, 90)], 32, .97, .19)
    for s in (-1, 1):
        collar = [(1551, 52, 57, 15), (1572, 39, 64, 19), (1609, 15, 70, 19),
                  (1634, 18, 78, 13), (1651, 47, 74, 10)]
        panel(m, [(h, a if s>0 else -b, b if s>0 else -a, v) for h, a, b, v in collar], .34, 1.21)
    panel(m, [(1308, -10, 10, 12), (1396, -33, 33, 18), (1496, -26, 26, 18),
              (1559, -15, 15, 20), (1581, -12, 12, 16)], .08, .61)
    panel(m, [(1572, -12, 12, 21), (1582, -17, 17, 26), (1612, -31, 31, 25),
              (1620, -25, 25, 17)], .15, .72)
    for h in [1045, 1186, 1324]:
        y = coat_y(-48, h)
        stroke(m, [(-48, y+1, h), (-48, y-7, h), (-48, y-10, h), (-48, y-12, h)],
               [9, 14, 13, 9], .84, .44, 16)
    return m


def sleeve(s):
    m = Batch()
    # Go from the soft shoulder pad to the elbow, then turn the grain with
    # the forearm. Bias the folds to the inside of each elbow.
    rows = [(244, 2, 1589, 30, 59), (249, 3, 1582, 49, 86), (254, 3, 1558, 63, 108),
            (261, 2, 1512, 77, 119), (289, 1, 1443, 74, 108)]
    if s < 0:
        rows += [(309, 2, 1377, 75, 97), (322, 4, 1312, 76, 90),
                 (332, 3, 1278, 79, 88), (335, 0, 1257, 71, 81),
                 (338, -6, 1232, 76, 87), (337, -15, 1209, 78, 85),
                 (332, -37, 1179, 79, 81), (322, -67, 1153, 78, 83),
                 (303, -108, 1127, 75, 80), (288, -146, 1103, 72, 77),
                 (266, -192, 1078, 67, 72), (249, -226, 1054, 68, 70)]
    else:
        rows += [(311, 7, 1362, 75, 98), (324, 6, 1319, 77, 89),
                 (332, 3, 1272, 82, 82), (333, -8, 1245, 76, 76),
                 (331, -32, 1224, 75, 74), (326, -61, 1218, 80, 77),
                 (314, -99, 1223, 81, 85), (299, -143, 1238, 79, 85),
                 (281, -179, 1256, 75, 81), (263, -206, 1274, 69, 79),
                 (243, -243, 1293, 68, 76), (224, -275, 1311, 68, 72)]

    centre = [Vector((s*x, y, z)) for x, y, z, _, _ in rows]
    loops = []
    for i, (_, _, _, w, d) in enumerate(rows):
        axis = (centre[min(i+1, len(rows)-1)]-centre[max(i-1, 0)]).normalized()
        # Do not skew the shoulder cap towards the neck.
        if i < 3:
            axis = Vector((0, 0, -1))
        cross = axis.cross(Vector((1, 0, 0))).normalized()
        along = cross.cross(axis)
        row = []
        for j in range(28):
            a = j*2*pi/28
            h = 3.8*sin(5*a+.21*i)+2.2*sin(3*a-.36*i)
            h += 6.8*bell((i-9)/3.5)*cos(2.6*i+3*a)
            row.append(centre[i]+(w+h)*cos(a)*along+(d+h)*sin(a)*cross)
        loops.append(row)
    # Ease the compressed inner seam into the bent elbow.
    for _ in range(3):
        loops = [loop if j < 5 or j >= len(loops)-2 else
                 [(a+2*b+c)*.25 for a, b, c in zip(loops[j-1], loop, loops[j+1])]
                 for j, loop in enumerate(loops)]
    sections(m, loops, lambda p: .94-.31*bell((abs(p[0])-226)/38), .04)
    c = centre[-1]
    def cuff(distances, shade, polish):
        rings = [[c + axis*t + u*cos(j*pi/14)*along + v*sin(j*pi/14)*cross for j in range(28)]
                 for t, u, v in distances]
        sections(m, rings, shade, polish)

    cuff([(-12, 68, 71), (-8, 70, 73), (-2, 71, 74), (1, 68, 71)], .86, .14)
    cuff([(0, 55, 54), (10, 55, 54), (14, 54, 52)], 1.1, .3)
    for j in (25, 48, 71):
        p = c - axis*j + along*(s*69)
        stroke(m, [p-along*s*4, p+along*s*4, p+along*s*6], [9, 10, 6], .85, .29, 10)
    return m


def hat():
    m = Batch()
    # The crown faces out. Roll up the sides of the brim and depress the
    # long centre crease. The front pinch continues down to the ribbon.
    n = Vector((.045, -.949, .312)).normalized()
    u = Vector((.91, .16, .39)).normalized()
    v = n.cross(u).normalized()
    u = v.cross(n)
    c = Vector((119, -223, 1423))

    def mould(x, y, h, a):
        roll = 22*bell((abs(x)-143)/31) - 14*bell((y-160)/28)
        dent = 29*bell(x/34)*bell((h-124)/27)
        pinch = 17*bell((y-84)/32)*bell((abs(x)-58)/33)*bell((h-90)/36)
        return c+u*(x-pinch*sin(a))+v*(y+pinch*cos(a))+n*(h-dent+roll)
    def felt(profiles, shade, shine):
        form(m, [(h, 0, 0, w, d) for h,w,d in profiles], 52, shade, shine, mould=mould)

    felt([(-5, 77, 85), (-5, 105, 123), (-5, 134, 146), (-3, 151, 164), (0, 155, 168),
          (4, 155, 168), (7, 152, 165), (7, 141, 154), (5, 110, 125), (4, 78, 86)], .96, .22)
    felt([(2, 108, 121), (39, 104, 118), (70, 100, 115), (96, 95, 111),
          (111, 87, 101), (119, 74, 91), (124, 54, 74), (124, 34, 56),
          (122, 19, 43), (118, 10, 30), (117, 3, 15)], .93, .1)
    felt([(8, 109, 123), (11, 111, 124), (37, 108, 122), (41, 105, 119)], .5, .04)
    return m


def cane():
    m = Batch()
    form(m, [(0, -193, -305, 15, 15), (6, -193, -305, 18, 18), (27, -193, -305, 18, 18),
             (30, -193, -305, 14, 14), (912, -199, -292, 18, 18),
             (922, -199, -292, 22, 22), (933, -199, -292, 22, 22),
             (936, -199, -292, 18, 18), (979, -199, -292, 20, 20),
             (996, -199, -292, 25, 25)], 16, .81, .2)
    stroke(m, [(-199, y, h) for y,h in [(-227, 980), (-235, 989), (-259, 996), (-298, 996),
                                           (-330, 991), (-335, 986), (-337, 978), (-337, 971)]],
           [11, 17, 21, 21, 20, 19, 15, 8], .91, .32, 14)
    return m


def grip():
    m = Batch()
    stroke(m, [(-250, -225, 1054), (-232, -252, 1037), (-220, -273, 1030),
               (-209, -300, 1025), (-203, -316, 1017), (-204, -324, 1008)],
           [43, 42, 43, 41, 32, 18], .89, .16, 16, .71)
    for i, length in enumerate([1, 1.04, .93, .79]):
        # Carry the knuckles down the side of the curved handle. The little
        # finger curls clear of the ferrule, under the heel of the hand.
        y = -327+i*21
        pts = [(-212, y+5, 1038), (-230, y, 1026), (-235, y, 1004),
               (-232, y, 1022-42*length), (-224, y, 1022-56*length),
               (-211, y, 1022-59*length), (-207, y, 1022-55*length)]
        stroke(m, pts, [13, 14, 12.7, 12.8, 10.7, 8.6, 5], .93, .23, 10)
    stroke(m, [(-206, -268, 1030), (-185, -283, 1022), (-174, -307, 1007),
               (-171, -328, 998), (-177, -337, 989), (-182, -337, 984)],
           [22, 21, 18, 15, 12, 6], .94, .23, 11)
    return m


def cradle():
    m = Batch()
    # Heel of the palm rests against the brim. The thumb holds the outer
    # edge while the four fingers angle across the felt at different heights.
    stroke(m, [(224, -272, 1311), (206, -294, 1314), (184, -318, 1327),
               (163, -327, 1337), (146, -331, 1349), (132, -335, 1354)],
           [45, 45, 48, 49, 39, 22], .93, .19, 15, .72)
    stroke(m, [(201, -312, 1339), (196, -305, 1363), (193, -308, 1393),
               (182, -316, 1411), (170, -322, 1420), (164, -323, 1421)],
           [21, 21, 17, 14, 12, 7], .99, .25, 11)
    fingers = [
        [(163, -337, 1371), (151, -354, 1387), (136, -363, 1407), (125, -364, 1424), (118, -357, 1433)],
        [(145, -344, 1353), (128, -362, 1367), (109, -370, 1385), (95, -366, 1399), (88, -356, 1406)],
        [(145, -334, 1333), (125, -351, 1343), (102, -359, 1360), (87, -356, 1373), (80, -346, 1378)],
        [(156, -322, 1316), (132, -334, 1325), (110, -342, 1335), (99, -339, 1343), (94, -331, 1347)],
    ]
    for i, row in enumerate(fingers):
        end = Vector(row[-1])
        tip = end+.19*(end-Vector(row[-2]))
        base = Vector(row[0])
        ridge = base*.59 + Vector((214, -321, 1318))*.41
        root = base*.38 + Vector((217, -308, 1315))*.62
        size = [6.3, 9, 15, 13, 11.4, 11, 8.9, 5.2]
        stroke(m, [root, ridge]+row+[tip], [d*(.85 if i==3 else 1) for d in size], .94, .21, 10)
    return m


def dress(origin):
    for name, part in [('Jacket', coat()), ('Hat', hat()), ('Cane', cane()),
                       ('RightHand', grip()), ('LeftHand', cradle())]:
        piece(part, name, 'Bronze', origin)
    for s, side in ((-1, 'Right'), (1, 'Left')):
        for name, make in (('Shoe', shoe), ('Trouser', trousers), ('Sleeve', sleeve)):
            piece(make(s), side+name, 'Bronze', origin)
