"""A clipped ixora ring, looser border and recessed uplights around A3."""
from math import sin, cos, pi
from random import Random
from mathutils import Vector
import fabricate as f

LEAF = 'KahKeeLeaf'
EDGE = 'KahKeeKerb'
LENS = 'KahKeeLight'
TAU = 2*pi


def polar(a, r, h):
    return Vector((r*sin(a), -r*cos(a), h))


def tint(rgb, amount):
    return tuple(min(1, v*amount) for v in f.rgb(rgb))


def band(mesh, profiles, sides, material, shape=None):
    loops = []
    for i, (r, h, color) in enumerate(profiles):
        loop = []
        for j in range(sides):
            a = TAU*j/sides
            loop.append(shape(r, h, color, a) if shape else (polar(a, r, h), f.rgb(color)))
        loops.append(loop)
    vertices, colors = zip(*(p for loop in loops for p in loop))
    faces = [tuple(i+k*sides for i in face) for k in range(len(profiles)-1) for face in f.shell(sides)]
    mesh.add(material, vertices, faces, list(colors), smooth=bool(shape))


def garden(origin, radius):
    rand = Random(1874)
    f.register({LEAF: ('ffffff', .88), EDGE: ('ffffff', .7), LENS: ('ffe4a2', .29, .32)})
    kerb = f.Batch()
    # Only a narrow stone lip above the paving. Bushes step down towards
    # the perimeter, preserving the long view across the forecourt.
    band(kerb, [(radius, -.02, '655c53'), (radius, .052, '918b82'),
                (radius-.012, .066, 'c3b8a4'), (radius-.103, .066, 'b7aea0'),
                (radius-.12, .048, '766a59'), (.47, .046, '302b22')], 80, EDGE)
    bed = kerb.finish('Bed', 'Granite')
    bed.location = origin

    hedge = f.Batch()
    def crown(r, h, color, a):
        lump = .033*cos(13*a)+.025*cos(19*a+r*5)+.015*sin(33*a)
        dt = lump+rand.uniform(-.023, .021)
        return polar(a, r+dt*.42, h+dt), tint(color, rand.uniform(.5, 1.32))

    band(hedge, [(2.067, .046, '2b371c'), (2.03, .106, '436021'), (1.93, .147, '425e20'),
                 (1.69, .189, '475c1d'), (1.53, .20, '2b461a'), (1.48, .16, '233616'),
                 (1.42, .31, '233d1a'), (1.446, .417, '314819'), (1.416, .515, '324a1b'), (1.38, .602, '385921'),
                 (1.28, .641, '406520'), (1.07, .659, '59792b'), (.86, .62, '476424'),
                 (.77, .55, '273b1a'), (.49, .13, '203214')], 140, LEAF, crown)
    # Narrow folded leaves. The central spine turns with the leaf, so both
    # sides catch light. Use the same material for the tiny four-lobed flowers.
    def sprig(p, direction, span, rgb, strength):
        w = Vector((-direction.y, direction.x, 0)).normalized()*span
        q = p+direction*.5
        tip = p+direction
        high = q+Vector((0, 0, span*.54))
        shade = [tint(rgb, v*strength) for v in (.3, .82, 1, 1.23, 1.17)]
        hedge.add(LEAF, [p, q-w, high, q+w, tip],
                  [(0, 1, 2), (0, 2, 3), (2, 1, 4), (2, 4, 3)], shade)

    for i in range(2020):
        a = rand.uniform(0, TAU)
        r = rand.uniform(.75, 1.97)
        outside = r > 1.34
        h = (.639-.42*(r-1.1)**2 + .025*cos(13*a) + .021*cos(19*a+r*5))
        if outside:
            h = rand.uniform(.26, .586)+.026*cos(13*a)
            r = 1.39+.021*cos(13*a)
        d = rand.uniform(-1.12, 1.12) if outside else rand.uniform(-pi, pi)
        vec = polar(a+d, rand.uniform(.098, .163), rand.uniform(.039, .124))
        color = rand.choice(['41631e', '5b7d28', '768f29', '345a24', '41712c', '557524'])
        sprig(polar(a, r, h-.037), vec, rand.uniform(.023, .044), color, rand.uniform(.63, .97) if outside else rand.uniform(.77, 1.05))
    for i in range(1300):
        a = rand.uniform(0, TAU)
        r = rand.uniform(1.48, 1.99)
        p = polar(a, r, .175-.21*(r-1.69)+.024*sin(a*13))
        vec = polar(a+rand.uniform(-1.9, 1.9), rand.uniform(.094, .16), rand.uniform(.05, .15))
        sprig(p, vec, rand.uniform(.017, .032),
              rand.choice(['517623', '648827', '719229', '76973c', '446421']), rand.uniform(.77, 1.12))
    for i in range(91):
        a = TAU*(i+rand.random())/91
        r = rand.uniform(.95, 1.46)
        h = .705-.52*(r-1.11)**2+.031*cos(13*a)+.018*cos(19*a+r*5)
        center = polar(a, r, h)
        color = rand.choice(['df391f', 'fb571d', 'ef8a25', 'c6261a', 'e53924'])
        # A short flowering truss supports each cluster as it clears the hedge.
        base = center+polar(a, -.027, -.137)
        hedge.tube(LEAF, base, center, .011, .005, 4, f.rgb('52732a'), caps=False)
        for j in range(4):
            sprig(center+Vector((0, 0, -.073)), polar(a+j*1.57, .092, .067), .03, '44671b', .97)
        for k in range(6):
            p = center+polar(k*1.257, .031 if k else 0, rand.uniform(-.011, .007))
            if k:
                support = center+Vector((0, 0, -.041))
                spread = polar(k*1.257+pi*.5, .006, 0)
                hedge.add(LEAF, [support, p-spread, p+spread], [(0, 1, 2)], f.rgb('674d19'))
            normal = polar(a, .64, .865).normalized()
            u = polar(a+pi/2, 1, 0)
            v = normal.cross(u)
            vs = [p]
            for j in range(8):
                theta = j*pi/4+k
                edge = .026 if j%2 else .014
                vs.append(p+normal*.009+(u*cos(theta)+v*sin(theta))*edge)
            c = tint(color, rand.uniform(.71, 1.09))
            hedge.add(LEAF, vs, [(0, j+1, (j+1)%8+1) for j in range(8)], [f.rgb('ffc948')]+[c]*8)
    plants = hedge.finish('Ixora', 'Garden', uv=False)
    plants.location = origin

    # The flush fitting aims two warm beams above the flowering bushes.
    lamp = f.Batch()
    lamp.lathe(EDGE, 0, 0, [(-.13, .068), (-.045, .091), (-.016, .102),
                             (0, .096), (.004, .084)], 20, f.rgb('534636'))
    lamp.lathe(LENS, 0, 0, [(.005, .078), (.009, .071)], 20)
    lamp.lathe(EDGE, 0, 0, [(-.22, .042), (-.075, .042)], 10, f.rgb('383329'))
    for i, a in enumerate([-.57, .57, pi]):
        if i == 0:
            mount = lamp.finish('Uplight', 'Garden')
        else:
            mount = f.B.data.objects.new('Uplight', mount.data)
            f.coll('Garden').objects.link(mount)
        centre = polar(a, 1.76, .304)
        mount.location = Vector(origin) + centre
        mount.rotation_euler = (Vector((0, 0, 3.47))-centre).to_track_quat('Z', 'Y').to_euler()


def distant(origin):
    # Match the two stepped envelopes and carry the coral accents to the
    # horizon. The leaf and flower geometry is used only on the forecourt.
    coarse = f.Batch()
    band(coarse, [(2.07, .05, '364e20'), (1.92, .19, '678c32'), (1.7, .24, '5b802c'),
                  (1.49, .19, '314520'), (1.48, .51, '365322'), (1.36, .65, '637729'),
                  (1.09, .69, '6f8229'), (.84, .64, '4a6624'), (.53, .21, '23331a')], 40, LEAF,
         lambda r, h, c, a: (polar(a, r, h+.024*sin(13*a)), f.rgb('b45628' if h>.64 and cos(17*a)>0 else c)))
    ob = coarse.finish('DistantHedge', 'Garden', uv=False)
    ob.location = origin
