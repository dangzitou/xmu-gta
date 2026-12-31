"""Cut bronze lettering for the front of the gray granite pedestal.

Stroke coordinates are drawn here in a 100-unit square, top down. The five
lines remain editable without an external font, atlas or run-time canvas.
"""
from math import hypot
from fabricate import Batch
from kah_kee_cast import piece

GOLD = 'KahKeeGilt'
# Traditional forms on the XMUM base. Each / starts a separate stroke.
NAMES = {
    '陳': '8 96 8 10 31 10 20 40 30 52 31 64 27 70 16 69 / 35 17 94 17 / '
         '40 31 40 65 / 40 31 89 31 89 65 / 40 46 89 46 / 40 61 89 61 / '
         '64 4 64 96 / 61 62 49 76 28 90 / 67 62 79 76 96 86',
    '嘉': '8 13 92 13 / 50 3 50 24 / 18 24 82 24 / 25 32 25 48 / '
         '25 32 75 32 75 46 25 46 / 31 48 38 58 / 69 48 62 58 / 4 58 96 58 / '
         '8 71 43 71 40 89 36 94 25 91 / 26 61 22 77 16 87 5 94 / '
         '55 70 55 96 / 55 70 89 70 89 96 / 55 91 89 91',
    '庚': '42 4 54 13 / 16 17 94 17 / 16 17 16 54 13 75 5 92 / '
         '29 33 83 33 83 61 / 21 46 96 46 / 28 59 83 59 / '
         '52 21 52 53 48 72 39 83 21 94 / 55 59 63 72 77 84 95 90',
    '廈': '15 9 95 9 / 15 9 15 54 12 74 5 92 / 21 21 91 21 / 54 21 49 31 / '
         '30 31 30 64 / 30 31 81 31 81 64 / 30 41 81 41 / 30 51 81 51 / 30 61 81 61 / '
         '47 62 38 72 22 80 / 39 71 80 71 65 82 44 90 19 96 / 41 73 53 82 71 90 95 94',
    '門': '10 96 10 9 42 9 42 49 / 10 26 42 26 / 10 44 42 44 / 58 48 58 9 90 9 90 91 85 95 72 91 / '
         '58 26 90 26 / 58 44 90 44',
    '大': '6 36 94 36 / 51 4 49 36 44 55 34 72 19 86 5 94 / 52 36 60 54 70 70 84 84 96 90',
    '學': '33 6 18 12 20 46 / 20 24 32 24 / 20 35 32 35 / 66 13 82 13 80 46 / '
         '66 24 80 24 / 66 35 80 35 / 40 8 60 23 / 60 7 39 24 / 39 27 59 41 / 60 27 39 42 / '
         '9 44 6 59 / 9 46 93 46 87 58 / 25 58 72 58 51 70 / 51 70 51 91 47 96 34 92 / 7 76 93 76',
    '創': '33 5 21 20 4 33 / 32 8 55 22 / 23 26 45 26 / 16 36 15 61 11 77 4 89 / '
         '16 36 51 36 51 61 / 16 47 51 47 / 16 58 51 58 / '
         '19 70 19 96 / 19 70 53 70 53 96 / 19 90 53 90 / 67 20 67 73 / 86 5 86 89 82 95 69 91',
    '辦': '14 5 21 14 / 4 21 34 21 / 9 26 15 42 / 29 26 23 42 / 3 45 34 45 / '
         '6 62 32 62 / 20 46 20 69 17 82 9 95 / 35 34 60 34 57 83 52 92 43 88 / '
         '47 9 46 40 43 65 38 82 29 95 / 74 5 81 14 / 65 21 94 21 / '
         '69 27 75 43 / 90 26 84 43 / 63 45 97 45 / 64 62 96 62 / 80 46 80 96',
    '人': '49 5 47 35 39 55 28 72 16 84 4 93 / 48 28 56 49 66 67 81 83 96 91',
}

CAPS = {
    'A': '3 98 39 4 76 98 / 18 64 60 64 / 0 98 16 98 / 60 98 79 98',
    'D': '2 4 34 4 51 7 68 18 76 36 76 64 68 82 51 93 34 96 2 96 / 12 4 12 96',
    'E': '2 4 67 4 67 17 / 12 4 12 96 / 12 49 53 49 / 53 40 53 58 / 2 96 68 96 70 83',
    'F': '2 4 65 4 65 17 / 12 4 12 96 / 12 51 50 51 / 50 43 50 60 / 2 96 24 96',
    'H': '10 4 10 96 / 10 49 69 49 / 69 4 69 96 / 1 4 20 4 / 1 96 20 96 / 59 4 78 4 / 59 96 78 96',
    'I': '1 4 25 4 / 13 4 13 96 / 1 96 25 96',
    'K': '2 4 22 4 / 11 4 11 96 / 2 96 22 96 / 11 57 65 4 / 55 4 74 4 / 30 39 70 96 / 61 96 79 96',
    'M': '0 96 18 96 / 9 96 9 5 49 91 88 5 88 96 / 78 96 98 96 / 0 4 12 4 / 86 4 98 4',
    'N': '1 4 12 4 74 96 74 4 / 12 4 12 96 / 2 96 22 96 / 65 4 84 4',
    'O': '42 3 59 7 75 22 81 42 81 59 74 79 61 93 42 97 23 93 10 79 3 59 3 42 9 22 25 7 42 3',
    'R': '1 4 42 4 57 9 65 21 65 34 57 45 40 51 12 51 / 12 4 12 96 / 1 96 23 96 / 36 51 67 94 76 96',
    'S': '61 21 59 8 44 3 24 4 10 12 6 25 11 36 21 43 50 57 61 67 62 80 54 92 39 97 21 96 6 90 3 76',
    'T': '2 16 3 4 75 4 76 16 / 39 4 39 96 / 26 96 52 96',
    'U': '1 4 21 4 / 11 4 11 68 16 85 28 94 42 97 58 94 70 84 74 68 74 4 / 64 4 84 4',
    'V': '0 4 20 4 / 10 4 43 97 78 4 / 68 4 86 4',
    'X': '2 4 20 4 / 10 4 70 96 / 69 4 9 96 / 60 4 78 4 / 0 96 20 96 / 60 96 80 96',
    'Y': '0 4 20 4 / 10 4 42 53 74 4 / 64 4 84 4 / 42 53 42 96 / 30 96 54 96',
    '1': '3 19 23 5 23 96 / 7 96 40 96',
    '4': '47 97 47 4 3 66 64 66',
    '6': '50 5 35 6 19 18 7 40 5 68 12 88 26 97 42 96 55 84 58 64 52 50 37 43 22 45 6 57',
    '7': '4 19 5 5 59 5 20 97',
    '8': '32 47 12 34 7 21 12 10 23 4 40 4 54 14 55 27 49 37 32 47 13 59 5 73 7 85 18 95 38 97 52 91 59 77 55 65 32 47',
    '9': '9 96 25 93 44 77 54 56 56 28 49 11 34 3 18 5 7 16 4 32 10 48 24 55 40 53 55 44',
    '–': '6 55 63 55',
}

def inscription(origin, site):
    m = Batch()
    face = -500*site['depth']
    top = 1000*site['height']

    def cut(a, b, size, chisel):
        x, h = a
        dx, dh = b[0]-x, b[1]-h
        length = hypot(dx, dh)
        # Uprights are heavier. Dress each side of the ridge with a bevel.
        w = size * (.76+.24*abs(dh)/length)
        u, v = dx/length, dh/length
        def point(s, t, depth):
            return x+s*u-t*v, face-depth, h+s*v+t*u
        tip = w*.67 if chisel else w*.8
        outer = [point(s, t, -.5) for s,t in [(-tip, -w), (length+tip, -w), (length+tip, w), (-tip, w)]]
        # Recess the margins into the stone. Slight variations keep the
        # strokes distinct at the intersections of uprights and crossbars.
        d = 1.95+.38*abs(dh)/length
        inner = [point(s, t, d) for s,t in [(-tip*.72, -.74*w), (length+.66*tip, -.76*w),
                                          (length+tip, .74*w), (-tip, .71*w)]]
        sides = [(i, (i+1)%4, (i+1)%4+4, i+4) for i in range(4)]
        m.add(GOLD, outer+inner, sides+[(4, 5, 6, 7)], color=[.37]*4+[1.]*4)

    def line(text, height, below, span, weight):
        script = text[0] in NAMES
        font = NAMES if script else CAPS

        def glyph(ch):
            if ch == ' ':
                return [], 35
            paths = []
            for stroke in font[ch].split('/'):
                q = [int(i) for i in stroke.split()]
                paths.append(list(zip(q[::2], q[1::2])))
            width = 100 if script else max(x for path in paths for x, _ in path)
            return paths, width

        entries = [glyph(ch) for ch in text]
        tracking = 22 if script else 16
        sx = span/(sum(w for _, w in entries) + tracking*(len(text)-1))
        left = -span/2
        for paths, width in entries:
            for path in paths:
                points = [(left+x*sx, top-below+height*(.5-y/100)) for x,y in path]
                for a,b in zip(points, points[1:]):
                    cut(a, b, weight, script)
            left += sx*(width+tracking)

    line('陳嘉庚', 95, 211, 325, 4.5)
    line('TAN KAH KEE', 60, 327, 551, 3.75)
    line('1874–1961', 39, 410, 259, 2.5)
    line('廈門大學創辦人', 67, 508, 523, 2.95)
    line('FOUNDER OF XIAMEN UNIVERSITY', 40, 606, 964, 2.55)
    piece(m, 'Inscription', 'Granite', origin)
