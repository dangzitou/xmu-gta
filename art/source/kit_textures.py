"""Leaf and frond cards for XmuKit.

Foliage cards are assembled from the CC0 Poly Haven leaf cut-outs that
art/library/derive.py normalises; the shrub and the palm frond stay procedural
because the issue asks for those two to be drawn, not sampled. Coordinates are in
1024 px card space and every petiole sits on the midpoint of the lower edge, the
frame that spray() in xmu_kit.py already expects. The RGB under transparent
pixels is extended before saving, so mip-mapped WebP sampling never darkens a
silhouette.
"""
from math import atan2, cos, sin, pi, tau
from pathlib import Path
from random import Random

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt

OUT = Path(__file__).resolve().parents[2] / 'public/materials'
LIB = Path(__file__).resolve().parents[1] / 'library'
SIZE = 1024
SCALE = 2
CELL = 512
BASE = complex(512, 1023)
ATLAS = {'delonix': 'leaf_delonix.png', 'camphor': 'leaf_camphor.png'}


def xy(v):
    return round(v.real*SCALE), round(v.imag*SCALE)


def boost(el):
    """Pull photographed leaflets towards the palette the kit already uses.

    The CC0 cut-outs are greyish compared with the hand painted cards, so raise
    chroma around each pixel's own luma and lift the mids slightly instead of
    tinting the whole element towards one flat colour.
    """
    data = np.asarray(el).astype(np.float32)
    rgb = data[:, :, :3]
    luma = rgb @ np.array([.299, .587, .114], dtype=np.float32)
    data[:, :, :3] = np.clip((luma[:, :, None]+(rgb-luma[:, :, None])*1.6)*1.06,
                             0, 255)
    return Image.fromarray(data.astype(np.uint8))


def tone(color, k):
    return tuple(min(255, round(c*k)) for c in color)


def turn(theta):
    return complex(cos(theta), sin(theta))


class Spray:
    def __init__(self, seed):
        self.img = Image.new('RGBA', (SIZE*SCALE, SIZE*SCALE))
        self.pen = ImageDraw.Draw(self.img)
        self.rng = Random(seed)

    def save(self, key):
        # Extend RGB only. With exact=True, WebP retains edge colours even
        # where alpha is zero, so downsampling doesn't darken the silhouette.
        data = np.array(self.img.resize((SIZE, SIZE), Image.Resampling.LANCZOS))
        y, x = distance_transform_edt(data[:, :, 3] < 128,
                                     return_distances=False, return_indices=True)
        data[:, :, :3] = data[y, x, :3]
        path = OUT / ('kit-'+key+'.webp')
        Image.fromarray(data).save(path, quality=91, method=5, exact=True)
        check = np.asarray(Image.open(path).convert('RGBA'))
        assert np.array_equal(data[:, :, 3], check[:, :, 3])
        assert check[:, :, :3].max(axis=2).min() > 0
        print(key, path.stat().st_size, 'coverage', round(np.mean(check[:, :, 3] > 86), 3))

    def line(self, a, b, color, width):
        self.pen.line([xy(a), xy(b)], color, round(width*SCALE))

    def blade(self, a, b, radius, color, curl=0, veins=False):
        # The midrib separates a shaded and a sunlit side on each blade.
        step = b-a
        side = 1j*step/abs(step)
        mid = [a+step*(t/10)+side*curl*sin(pi*t/10) for t in range(11)]
        for s in [-1, 1]:
            edge = [p+side*s*radius*sin(pi*t/10)**.8*(1.18-.041*t)
                    for t, p in enumerate(mid)]
            self.pen.polygon(list(map(xy, mid+edge[::-1])), tone(color, 1+.14*s))
            if veins:
                for i in (2, 4, 6):
                    self.line(mid[i], edge[i+2], tone(color, 1.19), 1.3)
        if veins:
            self.pen.line(list(map(xy, mid)), tone(color, 1.4), 3)

    def elements(self, key):
        """Cut the derived CC0 atlas back into single upright elements."""
        path = LIB / ATLAS.get(key, '')
        if not path.is_file():
            return []
        sheet = Image.open(path).convert('RGBA')
        out = []
        for k in range(sheet.width // CELL):
            cell = sheet.crop((k*CELL, 0, (k+1)*CELL, CELL))
            solid = np.asarray(cell)[:, :, 3]
            ys, xs = np.nonzero(solid > 8)
            if not len(xs):
                continue
            out.append(cell.crop((int(xs.min()), int(ys.min()),
                                 int(xs.max())+1, int(ys.max())+1)))
        return [boost(el) for el in out]

    def stamp(self, el, base, angle, length, mirror=False, tint=1.0):
        """Paste one element with its petiole on base, growing towards angle.

        angle is measured from straight up and turns towards +x, length is the
        petiole-to-tip distance in card units. Only the destination rectangle is
        transformed, so a full card of leaflets stays cheap.
        """
        if mirror:
            el = el.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        w, h = el.size
        k = length*SCALE/h
        ca, sa = cos(angle), sin(angle)
        a_, b_ = ca/k, sa/k
        d_, e_ = -sa/k, ca/k
        px, py = base.real*SCALE, base.imag*SCALE
        # v runs from the petiole upwards, so the vertical extent grows towards
        # smaller y: (u, v) -> (u*cos+v*sin, u*sin-v*cos).
        sx = [k*(u*ca+v*sa) for u in (-w/2, w/2) for v in (0, h)]
        sy = [k*(u*sa-v*ca) for u in (-w/2, w/2) for v in (0, h)]
        x0, y0 = int(px+min(sx))-1, int(py+min(sy))-1
        x1, y1 = int(px+max(sx))+2, int(py+max(sy))+2
        cx0, cy0 = max(0, x0), max(0, y0)
        cx1, cy1 = min(self.img.width, x1), min(self.img.height, y1)
        if cx1 <= cx0 or cy1 <= cy0:
            return
        # x0/y0 is where the destination rectangle starts, so the offset in the
        # affine is relative to it, not added to the petiole position.
        c = w/2 - a_*(px-x0) - b_*(py-y0)
        f = h - d_*(px-x0) - e_*(py-y0)
        tile = el.transform((x1-x0, y1-y0), Image.AFFINE,
                            (a_, b_, c, d_, e_, f), resample=Image.Resampling.BICUBIC)
        if tint != 1.0:
            px_ = np.asarray(tile).astype(np.float32)
            px_[:, :, :3] = np.clip(px_[:, :, :3]*tint, 0, 255)
            tile = Image.fromarray(px_.astype(np.uint8), 'RGBA')
        tile = tile.crop((cx0-x0, cy0-y0, cx1-x0, cy1-y0))
        self.img.paste(Image.alpha_composite(self.img.crop((cx0, cy0, cx1, cy1)), tile),
                       (cx0, cy0))

    def spray(self, els, rings, bark=(115, 97, 48)):
        """Staggered rings of elements, plus short twigs back into the crown."""
        r = self.rng.uniform
        tips = []
        for depth, (count, low, high, fan) in enumerate(rings):
            for i in range(count):
                t = (i+.5)/count-.5
                angle = t*2*fan+r(-.11, .11)
                length = r(low, high)
                base = BASE+complex(r(-30, 30), r(-20, 4))
                el = els[int(r(0, len(els)))]
                self.stamp(el, base, angle, length,
                           mirror=self.rng.random() < .5, tint=r(.76, 1.07))
                if depth == len(rings)-1 or self.rng.random() < .22:
                    tips.append((base, angle, length))
        for base, angle, length in tips:
            twig = base+turn(angle+pi/2)*-1j*r(28, 96)
            self.line(base, twig, tone(bark, r(.85, 1.15)), r(3.4, 6.2))
        return tips

    def bloom(self, tips):
        """Open flowers only, because the foliage card already carries the leaf."""
        r = self.rng.uniform
        petals = [(215, 43, 19), (240, 75, 24), (248, 119, 41)]
        for base, angle, length in tips:
            if self.rng.random() > .86:
                continue
            # Clusters of two or three flowers read better than lone dots at
            # canopy distance, which is how this card is actually seen in game.
            tip = base+turn(angle+pi/2)*-1j*length*.9
            for _ in range(self.rng.randint(2, 3)):
                p = tip+complex(r(-58, 58), r(-58, 30))
                a = r(0, tau)
                for i in range(5):
                    self.blade(p, p+turn(a+i*tau/5)*r(26, 52), r(12, 20),
                               self.rng.choice(petals))
                self.pen.ellipse((xy(p-6-6j), xy(p+6+6j)), (255, 201, 53))

    def delonix(self):
        els = self.elements('delonix')
        if not els:
            return self.delonix_fallback()
        tips = self.spray(els, [(6, 250, 360, 1.15), (7, 380, 500, 1.06),
                                (8, 520, 650, .96), (7, 660, 780, .84)])
        self.save('foliage-delonix')
        self.bloom(tips)
        self.save('delonix-bloom')

    def delonix_fallback(self):
        # Kept for hosts that have no derived atlas: paired pinnae on five axes.
        tips = []
        r = self.rng.uniform
        for k in (0, -2, 2, 1, -1):
            p = BASE+complex(0, -abs(k)*43)
            end = complex(512+k*193, 33+137*abs(k)**1.85)
            self.line(BASE, p, (115, 97, 48), 9)
            self.line(p, end, (116, 123, 48), 5)
            u = (end-p)/abs(end-p)
            n = round(abs(end-p)/58)
            for j in range(n):
                t = (j+.5)/n
                a = p+(end-p)*t
                for s in [-1, 1]:
                    length = (49+107*sin(pi*t)**.65)*r(.84, 1.16)
                    if abs(k) == 2:
                        length *= .71
                    v = u*turn(s*r(.92, 1.41))
                    b = a+length*v
                    self.line(a, b, (115, 142, 56), 2.6)
                    base = tone((85, 137, 42), r(.63, 1.23))
                    count = max(4, int(length/10))
                    for i in range(count):
                        q = a+(b-a)*(i+.5)/count
                        for side in [-1, 1]:
                            tip = q+v*turn(side*1.14)*r(22, 33)
                            self.blade(q, tip, r(3.2, 5.2), tone(base, r(.84, 1.17)))
                if j in (n-2, n//2):
                    tips.append(a)
        self.save('foliage-delonix')
        for node in tips:
            for _ in range(8):
                p = node+turn(r(0, tau))*r(5, 80)
                self.line(node, p, (126, 114, 55), 3)
                a = r(0, tau)
                for i in range(5):
                    color = self.rng.choice([(215, 43, 19), (240, 75, 24), (248, 119, 41)])
                    self.blade(p, p+turn(a+i*tau/5)*r(20, 41), r(10, 17), color)
                self.pen.ellipse((xy(p-5-5j), xy(p+5+5j)), (255, 201, 53))
        self.save('delonix-bloom')

    def camphor(self, els):
        """Single blades on the same five-axis frame the procedural card used."""
        r = self.rng.uniform
        for k in (0, -2, 2, -1, 1):
            p = BASE+complex(k*r(4, 18), -abs(k)*92)
            end = complex(512+k*158, 157+abs(k)*153)
            self.line(BASE, p, (90, 71, 37), 16)
            self.line(p, end, (110, 88, 47), 8)
            u = (end-p)/abs(end-p)
            for i in range(12):
                a = p+(end-p)*((i+.5)/12)
                side = (-1)**i
                b = a+u*turn(side*r(.7, 1.42))*r(30, 86)
                self.line(a, b, (87, 99, 32), 4)
                for offset in [-.4, .48]:
                    v = u*turn(side*(r(.58, 1.32)+offset))*r(105, 150)
                    self.stamp(els[int(r(0, len(els)))], b,
                               atan2(v.real, -v.imag)+r(-.13, .13),
                               abs(v), mirror=self.rng.random() < .5,
                               tint=r(.7, 1.12)+i*.012)

    def broadleaf(self, shrub):
        els = [] if shrub else self.elements('camphor')
        if not shrub and els:
            self.camphor(els)
            self.save('foliage-camphor')
            return
        r = self.rng.uniform
        for k in (0, -2, 2, -1, 1):
            p = BASE+complex(k*r(4, 18), -abs(k)*92)
            end = complex(512+k*158, 157+abs(k)*153)
            self.line(BASE, p, (90, 71, 37), 16)
            self.line(p, end, (110, 88, 47), 8)
            u = (end-p)/abs(end-p)
            for i in range(12):
                a = p+(end-p)*((i+.5)/12)
                side = (-1)**i
                b = a+u*turn(side*r(.7, 1.42))*r(30, 86)
                self.line(a, b, (87, 99, 32), 4)
                for offset in [-.4, .48]:
                    v = u*turn(side*(r(.58, 1.32)+offset))*r(95, 142)
                    base = (99, 147, 31) if shrub else (51, 109, 54)
                    color = tone(base, r(.67, 1.24)+i*.014)
                    self.blade(b, b+v, r(29, 46), color, r(-23, 23), True)
        self.save('foliage-shrub' if shrub else 'foliage-camphor')

    def palm(self):
        r = self.rng.uniform
        for i in range(51):
            t = (i+.5)/51
            p = BASE-1005j*t
            width = (80+405*sin(pi*t)**.63)*r(.84, 1)
            for s in [-1, 1]:
                q = p+complex(width*s, r(-.49, -.12)*width)
                self.blade(p, q, r(6.5, 13), tone((79, 131, 45), r(.56, 1.18)), 26*s)
        self.blade(BASE+4j, 512+3j, 14, (159, 168, 75))
        self.save('palm-frond')


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    Spray(37).delonix()
    Spray(41).broadleaf(False)
    Spray(43).broadleaf(True)
    Spray(45).palm()