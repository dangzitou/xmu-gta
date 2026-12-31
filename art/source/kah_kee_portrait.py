"""Head and neck of the standing figure. Relief and patina share the same landmarks."""
from math import sin, cos, sqrt
from kah_kee_cast import Batch, TAU, bell, sections, stroke, form, piece

# Relative to the chin. Jaw, temples and the high forehead have different
# front and rear profiles. The centre of the ear is just behind the jaw.
CHIN = 1706
PROFILE = [
    (-8, 16, -76, 24, 15), (-4, 32, -68, 39, 31), (0, 42, -58, 56, 58),
    (5, 53, -46, 72, 81), (13, 63, -28, 92, 100), (21, 72, -15, 102, 102),
    (30, 78, -7, 107, 105), (38, 83, -3, 111, 108), (48, 88, 1, 116, 110),
    (58, 91, 2, 117, 114), (71, 94, 3, 116, 119), (90, 98, 3, 114, 126),
    (105, 101, 4, 115, 128), (114, 102, 5, 114, 129), (130, 100, 5, 111, 130),
    (143, 98, 5, 115, 130), (156, 100, 5, 119, 129), (172, 102, 4, 118, 124),
    (190, 102, 4, 114, 117), (207, 99, 6, 110, 108), (224, 91, 8, 100, 96),
    (238, 78, 10, 82, 80), (250, 59, 12, 61, 60), (258, 35, 12, 36, 36),
    (261, 16, 12, 17, 17), (262, 5, 12, 5, 5),
]


def skull(h):
    # Hermite interpolation keeps a single highlight over the jaw and crown.
    for i, (a, b) in enumerate(zip(PROFILE, PROFILE[1:])):
        if h <= b[0]:
            d = b[0]-a[0]
            t = (h-a[0])/d
            u = PROFILE[max(i-1, 0)]
            v = PROFILE[min(i+2, len(PROFILE)-1)]
            def cubic(k):
                l = d*(b[k]-u[k])/(b[0]-u[0])
                r = d*(v[k]-a[k])/(v[0]-a[0])
                return a[k] + t*(1-t)*((1-t)*l-t*r) + (b[k]-a[k])*t*t*(3-2*t)
            return tuple(cubic(j) for j in range(1, 5))
    return PROFILE[-1][1:]


def plane(x, h):
    """Sculpt the convex cheek planes and eye sockets into the same skin."""
    t = abs(x)
    eye = t-41
    lid = h-132 + .054*eye - .007*x
    nose = 1.2*sin(.026*h)
    fold = t-29-(79-h)*.39
    # Brow ridge, socket, infraorbital fold, cheekbone and the hollow beneath.
    relief = 9*bell(eye/34)*bell((lid-17+.008*eye*eye)/8)
    relief += 6*bell(x/15)*bell((h-147)/13)
    relief -= 7*bell(eye/24)*bell(lid/11)
    relief += 8.2*bell(eye/25)*bell((lid+12-.008*eye*eye-.026*eye)/6)
    relief -= 3*bell((eye+4)/22)*bell((lid+18-.011*eye*eye)/3)
    relief += 4*bell(eye/22)*bell((lid-6+.008*eye*eye)/4)
    relief += 12*bell((t-60)/23)*bell((h-101)/18) - 10*bell((t-65)/19)*bell((h-70)/19)
    # Bridge, bulb and the two wings of the nose.
    relief += (10*bell((h-122)/26)+17*bell((h-104)/23))*bell((x-nose)/16)
    relief += 19*bell((x/16)**2)*bell((h-89)/14) + 20*bell((t-19)/8.35)*bell((h-84)/9)
    relief += 5*bell(x/6)*bell((h-77)/7)
    # Philtrum, nasolabial fold, jowl and mental crease.
    relief += 6*bell(t/39)*bell((h-51)/24) + 2*bell((t-6)/4)*bell((h-66)/9)
    relief += (7*bell((fold-9)/11)-6*bell(fold/3.9))*bell((h-56)/26)
    relief += 10*bell((t-57)/14)*bell((h-33)/23) + 6*bell(x/32)*bell((h-13)/12)
    relief -= 2.4*bell(x/23)*bell((h-30)/4)
    relief -= 3.7*bell((t-35)/5)*bell((h-35)/12)
    # Short creases crossing the temporal plane and corrugator.
    relief -= 2.5*bell((t-6-.19*(h-150))/3.6)*bell((h-154)/12)
    for k in range(3):
        relief -= 1.4*bell((t-69)/9)*bell((lid+2+3*k+(t-60)*(.21*k-.13))/1.8)
    for k, level in enumerate([167, 176, 189]):
        relief -= 1.3*bell((h-level-.001*x*x-1.35*sin(.1*x+k))/2.4)*bell((x+8*k-11)/46)
    return relief


def front(x, h):
    w, y, f, _ = skull(h)
    co = sqrt(max(0, 1-(x/w)**2))
    return y - f*co - plane(x, h)*co


def on_face(x, h, lift=0):
    return (x, front(x, h)-lift, h)


def head(origin):
    m = Batch()
    sections_z = sorted({r[0] for r in PROFILE} | set(range(8, 160, 3)) | set(range(160, 203, 3)) | set(range(206, 252, 5)))
    # Concentrate vertices at the nose without densifying the back of the head.
    angles = [i*.035 for i in range(-36, 37)]
    angles += [1.26 + (TAU-2.52)*i/30 for i in range(1, 30)]
    rows = []
    for h in sections_z:
        w, y, f, b = skull(h)
        row = []
        for a in angles:
            x, v = w*sin(a), cos(a)
            d = y - (f+plane(x, h) if v > 0 else b)*v
            row.append((x, d, h))
        rows.append(row)

    def shadow(p):
        x, y, h = p
        if y > -25:
            return .85
        return (1 - .29*bell((abs(x)-40)/24)*bell((h-132)/10)
                - .38*bell(x/22)*bell((h-76)/5) - .18*bell((abs(x)-31-(70-h)*.39)/5)*bell((h-50)/26))

    def wear(p):
        x, y, h = p
        return .035 + (.14*bell((h-175)/50) + .31*bell(x/21)*bell((h-94)/22)
                      + .18*bell((abs(x)-55)/23)*bell((h-105)/18)) * max(0, -y/120)

    sections(m, rows, shadow, wear)
    eyes(m)
    expression(m)
    ears(m)
    hair(m)
    for i, (x, y, h) in enumerate(m.v):
        # A small turn towards his right and a lifted chin.
        cast = .29*sin(.31*x+.17*h) + .23*cos(.24*h-.29*y) + .37*sin(.11*y-.13*x+.14*h)
        m.v[i] = (x+.058*y+4+.35*cast, y-.058*x+.046*h-12+cast, CHIN+h-.046*y+.53*cast)
    piece(m, 'Portrait', 'Bronze', origin)
    neck = Batch()
    form(neck, [(1570, 1, 3, 96, 90), (1620, 3, 4, 87, 81), (1650, 3, 3, 77, 76),
                (1692, 3, 4, 74, 79), (1732, 4, 8, 74, 87), (1770, 4, 6, 72, 91)],
         32, lambda p: .74 - .34*bell((p[2]-1700)/32))
    for s in (-1, 1):
        stroke(neck, [(58*s, -30, 1765), (62*s, -35, 1735), (49*s, -53, 1705),
                      (32*s, -67, 1673), (15*s, -72, 1640)], [7, 10, 9, 9, 4], .7, .03, 10)
    form(neck, [(1640, 3, -68, 12, 7), (1669, 3, -68, 20, 12), (1690, 4, -68, 18, 14),
                (1708, 3, -66, 17, 9)], 14, .69, .09)
    piece(neck, 'Neck', 'Bronze', origin)


def eyes(m):
    for side in (-1, 1):
        def lid(t, v, lift=0):
            x = side*(41+19*t)
            h = 132 - .72*t + .022*x + v*(1-t*t)*.88
            return on_face(x, h, lift*(1-t*t)+.21)

        arc = [i/8 for i in range(-8, 9)]
        # Sculpt a narrow almond-shaped aperture between rolled lids. Use
        # a recessed iris in the alloy, with no painted white or glass.
        rows = [[lid(t, v, l) for t in arc[::side]] for v, l in
                [(-5.2, 1), (-2.9, 3.8), (0, 5), (3.7, 4.5), (6.4, 1)]]
        def eye_value(p):
            x, _, h = p
            radius = ((x-side*39.4+.85)**2+(h-132.8)**2)**.5
            return .16 if radius < 5.1 else .76
        for j, row in enumerate(rows):
            for k in (0, -1):
                x, y, h = row[k]
                row[k] = (x, y, h+.39*(j-2))
        sections(m, rows, eye_value, .08, False)
        fade = [.35+1.36*(1-t*t) for t in arc]
        for h, l, s, v in [(4.85, 3.58, .86, .12), (-3.6, 2.27, .88, .09), (9, -.12, .64, 0)]:
            stroke(m, [lid(t, h, l) for t in arc], fade if v else .78, s, v, 6)
        # Broader brow at the bridge, tapering towards the temple.
        brow = [(12, 148), (22, 150), (32, 151), (43, 150), (58, 147), (66, 144), (72, 140)]
        stroke(m, [on_face(side*x, h) for x, h in brow], [1, 3.4, 4.5, 4, 3.3, 2, .51], .68, .06)
        for k in range(3):
            arch = [on_face(side*(17+5*j+k), 149-.095*(j*5-18)-.004*(j*5-18)**2+k*1.42, 1.53)
                    for j in range(10)]
            stroke(m, arch, [.4, .8, 1.4, 1.5, 1.2, 1.1, 1, .87, .6, .36], .69, .03, 5)


def expression(m):
    for s in (-1, 1):
        # Narrow underside of each ala. A shadow groove, not an open bore.
        stroke(m, [on_face(s*x, h, .6) for x, h in [(7, 77), (10, 78), (15, 79), (19, 78), (21, 78)]],
               [.65, 1.65, 2.35, 1.62, .42], .18)

    # The closed mouth has a shallow bow and a slightly higher left corner.
    ts = [i/13 for i in range(-13, 14)]
    def lip(t, h, lift):
        rise = 1-.91*t*t
        line = 47 + .64*t*t + .84*t + .68*bell((abs(t)-.24)/.17)
        return on_face(34*t, line+h*rise*.77, lift*rise*.66+.31)
    rows = [[lip(t, h, l) for t in ts] for h, l in
            [(-10, -1.2), (-6, 4), (-3, 5.6), (0, 3.7), (2, 5.5), (5, 4.4), (11, -1.2)]]
    sections(m, rows, .89, .21, False)
    stroke(m, [lip(t, .15, 4.2) for t in ts], [.46+.73*(1-t*t) for t in ts], .24, sides=6)



def ears(m):
    for s in (-1, 1):
        form(m, [(55, s*91, 1, 5, 6), (62, s*95, 2, 11, 11), (76, s*100, 3, 10, 14),
                 (100, s*104, 5, 11, 20), (119, s*104, 7, 12, 21), (129, s*104, 8, 9, 14),
                 (133, s*104, 7, 4, 6)], 14, .75, .02)
        rim = [(103, -14, 100), (106, -15, 115), (110, -10, 125), (112, 0, 131), (113, 13, 131),
               (112, 22, 122), (111, 24, 110), (110, 20, 95), (106, 16, 79), (103, 9, 69)]
        stroke(m, [(s*x, y, z) for x, y, z in rim], [2, 4, 4.6, 5, 5, 5, 4, 4, 3, 1.4], .99, .15)
        stroke(m, [(s*x, y, z) for x, y, z in [(106, -6, 77), (111, -2, 88), (113, 0, 100),
                                                (115, 7, 110), (114, 12, 120)]],
               [2, 6.3, 7, 6, 2], .4)
        stroke(m, [(s*113, -7, 92), (s*116, -9, 99), (s*116, -6, 107), (s*114, -6, 115)],
               [1, 3.7, 3, 1], .94)


def hair(m):
    def lock(a, t, radius=0):
        # Receding temples. Lift the arc on one side of the part.
        start = 154 + 78*cos(a) - 27*bell((abs(a)-1.35)/.19) + 3*sin(4*a) + 2*cos(7*a)
        h = start+(261.7-start)*t
        w, y, f, b = skull(h)
        e = (2.3+2.4*bell((a+.32)/.6)+.54*sin(21*a+12*t))*min(1,t*14+.1)+radius
        return ((w+e)*sin(a), y-((f if cos(a)>0 else b)+e)*cos(a), h+e*t)

    samples = [TAU*i/60 for i in range(-30, 30)]
    rows = [[lock(a, t) for a in samples] for t in (0, .045, .12, .23, .36, .51, .65, .76, .86, .93, .98, 1)]
    sections(m, rows, .79, .09)
    for i in range(-17, 19):
        a = i*.162+.028*sin(7*i)
        sweep = -.63 if i < 3 else .52
        fall = .59+.24*cos(3*i)+.09*sin(7*i)
        pts = [lock(a+sweep*sin(t*1.47), t, -.22) for t in [.009, .07, .16, .28, .42, .58, .71, .82] if t < fall+.07]
        radii = [.58, 1.35, 1.75, 1.66, 1.48, 1.37, 1.2, 1.1][:len(pts)]
        radii[-1] = .46
        stroke(m, pts, radii, .87, .07, 6)
