"""Derive normalised leaf cut-outs from the local CC0 Poly Haven surfaces.

Run with the host Python and requirements-dev.txt, after art/library/fetch.py has
downloaded the two leaf sets. The Poly Haven surfaces are CC0, so the derived
atlases are kept in the repository while the multi-megabyte JPEG originals stay
ignored. Every element is re-oriented so its blade grows straight up with the
petiole on the midpoint of the bottom edge, which is the frame that
kit_textures.py and the spray() cards in xmu_kit.py already assume.
"""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.ndimage import distance_transform_edt

HERE = Path(__file__).parent
CELL = 512
SETS = {
    # atlas key, Poly Haven surface, minimum component area in pixels
    'delonix': ('jacaranda_tree', 20000),
    'camphor': ('island_tree_01', 20000),
}


def axis(mask):
    """Long axis of the silhouette, plus how upright it already is."""
    ys, xs = np.nonzero(mask)
    cov = np.cov(np.vstack([xs - xs.mean(), ys - ys.mean()]))
    vals, vecs = np.linalg.eigh(cov)
    vx, vy = vecs[:, int(np.argmax(vals))]
    return vx, vy


def spread(solid, top, bottom, band):
    return solid[top:top + band].sum(), solid[bottom - band + 1:bottom + 1].sum()


def bleed(arr):
    """Extend colour under transparent pixels so downsampling keeps the silhouette."""
    solid = arr[:, :, 3] > 0
    if not solid.any():
        return arr
    idx = distance_transform_edt(~solid, return_distances=False, return_indices=True)
    out = arr.copy()
    out[:, :, :3] = arr[idx[0], idx[1], :3]
    return out


def normalise(rgb, alpha):
    img = Image.fromarray(np.dstack([rgb, alpha]), 'RGBA')
    vx, vy = axis(alpha > 110)
    phi = np.degrees(np.arctan2(-vx, vy))
    best, best_tilt = None, -1.0
    # Try both signs: the array's y axis points down, so pick whichever result
    # actually stands the long axis upright instead of trusting a sign convention.
    for angle in (phi, -phi):
        cand = np.asarray(img.rotate(angle, resample=Image.Resampling.BICUBIC, expand=True))
        if not (cand[:, :, 3] > 110).any():
            continue
        _, cy = axis(cand[:, :, 3] > 110)
        if abs(cy) > best_tilt:
            best, best_tilt = cand, abs(cy)
    arr = best
    solid = arr[:, :, 3] > 110
    rows = np.nonzero(solid.any(axis=1))[0]
    top, bottom = int(rows.min()), int(rows.max())
    band = max(2, (bottom - top) // 8)
    head, foot = spread(solid, top, bottom, band)
    if head >= foot:
        # Petiole is the narrow end, so it has to face down.
        arr = arr[::-1]
    arr = bleed(arr)
    solid = arr[:, :, 3] > 110
    ys, xs = np.nonzero(solid)
    return Image.fromarray(arr[ys.min():ys.max() + 1, xs.min():xs.max() + 1], 'RGBA')


def build(key, source, floor):
    rgb = np.asarray(Image.open(HERE / (source + '_leaves_diff.jpg')).convert('RGB'))
    alpha = np.asarray(Image.open(HERE / (source + '_leaves_alpha.jpg')).convert('L'))
    lab, count = ndimage.label(alpha > 110)
    sizes = ndimage.sum(alpha > 110, lab, range(1, count + 1))
    order = [i for i in np.argsort(sizes)[::-1] if sizes[i] >= floor]
    cells = []
    for i in order:
        keep = np.where(lab == i + 1, alpha, 0).astype(np.uint8)
        ys, xs = np.nonzero(keep > 110)
        box = (slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1))
        el = normalise(rgb[box], keep[box])
        cells.append(el)
        print(' ', key, 'element', len(cells), 'ratio %.2f' % (el.width / el.height))
    sheet = Image.new('RGBA', (CELL * len(cells), CELL), (0, 0, 0, 0))
    for k, el in enumerate(cells):
        scale = min((CELL * .96) / el.height, (CELL * .96) / el.width)
        w, h = max(1, round(el.width * scale)), max(1, round(el.height * scale))
        el = el.resize((w, h), Image.Resampling.LANCZOS)
        # Petiole lands on the midpoint of the cell's bottom edge.
        sheet.alpha_composite(el, (k * CELL + (CELL - w) // 2, CELL - h))
    out = HERE / ('leaf_' + key + '.png')
    sheet.save(out)
    print(out.name, sheet.size, round(out.stat().st_size / 1024, 1), 'KB', len(cells), 'cells')


if __name__ == '__main__':
    for key, (source, floor) in SETS.items():
        if not (HERE / (source + '_leaves_diff.jpg')).exists():
            print('missing', source, '- run fetch.py first')
            continue
        build(key, source, floor)