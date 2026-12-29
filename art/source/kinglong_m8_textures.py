#!/usr/bin/env python3
"""Generate original procedural PBR livery textures for the Xiamen King Long M8 (XMQ6850DGBEVL02) bus.

Outputs PNGs into a temp directory (.work/kinglong_tex by default) so generated
raster intermediates never pollute git; Blender embeds them into CampusBus.glb.
Zero third-party photos are copied or sampled.
"""
from __future__ import annotations

import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont


FONT_CANDIDATES = [
    "/System/Library/Fonts/STHeiti Medium.ttc",
    "/System/Library/Fonts/PingFang.ttc",
    "/Library/Fonts/Arial Unicode.ttf",
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
    "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc",
]


def load_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for path in FONT_CANDIDATES:
        if Path(path).exists():
            try:
                return ImageFont.truetype(path, size)
            except OSError:
                continue
    return ImageFont.load_default()


def vertical_gradient(w: int, h: int, top: tuple[int, int, int], bot: tuple[int, int, int]) -> Image.Image:
    img = Image.new("RGB", (w, h))
    draw = ImageDraw.Draw(img)
    for y in range(h):
        t = y / max(1, h - 1)
        r = int(top[0] + (bot[0] - top[0]) * t)
        g = int(top[1] + (bot[1] - top[1]) * t)
        b = int(top[2] + (bot[2] - top[2]) * t)
        draw.line([(0, y), (w, y)], fill=(r, g, b))
    return img


def draw_cloud_bank(draw: ImageDraw.ImageDraw, cx: int, base_y: int, scale: float, color=(244, 249, 253, 255)):
    """Stylized puffy flat-bottom cloud silhouette matching Xiamen Bus '蓝天白云' livery."""
    blobs = [
        (-110, -8, 42), (-68, -28, 56), (-18, -42, 68),
        (38, -30, 58), (88, -12, 46), (126, -2, 30),
    ]
    for ox, oy, rad in blobs:
        rx = rad * scale
        ry = rad * scale * 0.78
        x = cx + ox * scale
        y = base_y + oy * scale
        draw.ellipse((x - rx, y - ry, x + rx, y + ry), fill=color)
    draw.rectangle((cx - 138 * scale, base_y - 18 * scale, cx + 145 * scale, base_y + 120 * scale), fill=color)


def belt_wave_y(u: float, h: int, is_right: bool) -> float:
    """Matching M8 side silhouette: sweeps smoothly over front & rear wheel arches.
    Outward-facing left-to-right UV convention:
      left side  (driver, viewed from +Y): u=0 is front (+4.27), u=1 is rear (-4.27).
      right side (doors,  viewed from -Y): u=0 is rear  (-4.27), u=1 is front (+4.27).
    """
    x_norm = u if is_right else (1.0 - u)  # 0 = rear (-4.27), 1 = front (+4.27)
    x = -4.27 + x_norm * 8.54

    def bump(cx: float, sigma: float, amp: float) -> float:
        d = (x - cx) / sigma
        return amp * math.exp(-d * d * 2.1)

    z_m = 0.72 + bump(2.28, 1.05, 0.38) + bump(-3.32, 0.96, 0.37)
    # Smooth gentle kick toward rear pillar without any kink
    rear_t = max(0.0, min(1.0, (-3.35 - x) / 0.92))
    z_m += 0.08 * rear_t * rear_t * (3.0 - 2.0 * rear_t)
    v = (z_m - 0.22) / (3.00 - 0.22)
    return (1.0 - v) * h


def make_side_texture(out_path: Path, is_right: bool):
    w, h = 2048, 768
    img = vertical_gradient(w, h, (22, 156, 224), (10, 120, 192)).convert("RGBA")

    # Subtle glossy horizon highlight band on upper skirt
    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    for y in range(int(h * 0.66), int(h * 0.78)):
        a = int(34 * math.sin(math.pi * (y - h * 0.66) / (h * 0.12)))
        od.line([(0, y), (w, y)], fill=(215, 245, 255, a))
    img = Image.alpha_composite(img, overlay)

    # Stylized Xiamen Bus '蓝天白云' cumulus cloud bank tucked along lower skirt
    cloud_layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    cd = ImageDraw.Draw(cloud_layer)
    # Soft pale-cyan distant puffs overlapping continuously along bottom
    for cx, sc in [(80, 0.90), (420, 0.85), (720, 0.72), (1040, 0.62), (1380, 0.76), (1700, 0.90), (1990, 0.82)]:
        draw_cloud_bank(cd, cx, int(h * 1.035), sc, (168, 226, 250, 155))
    # Crisp white foreground puffs cleanly below branding text
    for cx, sc in [(230, 0.78), (640, 0.56), (1490, 0.64), (1830, 0.80)]:
        draw_cloud_bank(cd, cx, int(h * 1.038), sc, (242, 249, 254, 232))
    # Clip clouds neatly below the S-wave beltline while keeping base sky-blue intact
    mask = Image.new("L", (w, h), 0)
    md = ImageDraw.Draw(mask)
    poly_below = [(u, int(belt_wave_y(u / (w - 1), h, is_right)) + 42) for u in range(0, w, 4)]
    poly_below += [(w - 1, h), (0, h)]
    md.polygon(poly_below, fill=255)
    clipped_clouds = Image.composite(cloud_layer, Image.new("RGBA", (w, h), (0, 0, 0, 0)), mask)
    img = Image.alpha_composite(img, clipped_clouds)

    draw = ImageDraw.Draw(img, "RGBA")

    # Iconic King Long M8 black panoramic belt zone (above the S-wave sky-blue band)
    top_pts = []
    for x in range(0, w + 4, 4):
        u = min(1.0, x / (w - 1))
        top_pts.append((x, belt_wave_y(u, h, is_right) - 22))
    z_top_apron = (2.48 - 0.22) / (3.00 - 0.22)
    y_apron = int((1.0 - z_top_apron) * h)
    black_poly = [(0, y_apron), (w, y_apron)] + list(reversed(top_pts))
    draw.polygon(black_poly, fill=(14, 19, 25, 255))

    # Crisp sky-blue / silver-white S-wave ribbon outlining the M8 beltline
    ribbon_white = [(x, belt_wave_y(min(1.0, x / (w - 1)), h, is_right) + 3) for x in range(0, w + 4, 4)]
    draw.line(ribbon_white, fill=(238, 248, 255, 255), width=8)
    ribbon_cyan = [(x, belt_wave_y(min(1.0, x / (w - 1)), h, is_right) - 10) for x in range(0, w + 4, 4)]
    draw.line(ribbon_cyan, fill=(38, 184, 242, 255), width=18)

    # Subtle rocker shadow lip & crisp vertical body panel seams
    draw.rectangle((0, h - 18, w, h), fill=(10, 62, 102, 255))
    for px in range(256, w, 256):
        draw.line([(px, int(h * 0.78)), (px, h - 18)], fill=(6, 62, 98, 52), width=2)

    # Branding placed cleanly on rich unobstructed sky-blue band below the wave
    f_big = load_font(40)
    f_sm = load_font(19)
    tx = 920 if not is_right else 920
    ty = int(h * 0.858)
    # Soft dark-blue drop shadow for effortless readability
    draw.text((tx + 2, ty + 2), "厦门公交", font=f_big, fill=(6, 68, 114, 175))
    draw.ellipse((tx - 52, ty + 4, tx - 10, ty + 46), outline=(255, 255, 255, 242), width=4)
    draw.arc((tx - 45, ty + 14, tx - 17, ty + 42), 190, 355, fill=(255, 255, 255, 242), width=4)
    draw.text((tx, ty), "厦门公交", font=f_big, fill=(255, 255, 255, 252))
    draw.text((tx + 178, ty + 6), "XIAMEN BUS", font=f_sm, fill=(235, 248, 255, 240))
    draw.text((tx + 178, ty + 28), "南强1线 · 375路", font=f_sm, fill=(235, 250, 255, 245))

    # Small side amber reflector dashes
    for rx in (140, 620, 1460, 1890):
        draw.rounded_rectangle((rx, int(h * 0.90), rx + 30, int(h * 0.916)), radius=5, fill=(255, 168, 28, 255))

    # Upper sky-blue roof frieze above panoramic windows (Z > 2.48)
    draw.rectangle((0, 0, w, y_apron), fill=(24, 156, 224, 255))
    draw.line([(0, y_apron), (w, y_apron)], fill=(12, 118, 178, 255), width=5)

    img.convert("RGB").save(out_path, optimize=True)


def make_front_grille(out_path: Path):
    """Iconic King Long M8 piano-black lower front mask with cyan 3-pointed Y-starburst matrix."""
    w, h = 1024, 384
    img = Image.new("RGB", (w, h), (13, 17, 22))
    draw = ImageDraw.Draw(img)

    # Repeating cyan 3-pointed star/Y pattern fading softly toward top/outer edges
    cols, rows = 26, 10
    for r in range(rows):
        for c in range(cols):
            cx = (c + (0.5 if r % 2 else 0.0)) * (w / cols) + 12
            cy = (r + 0.5) * (h / rows) + 4
            # Distance from emblem center leaves clear zone around badge
            dx = (cx - w * 0.5) / (w * 0.5)
            dy = (cy - h * 0.5) / (h * 0.5)
            dist = math.hypot(dx, dy)
            if dist < 0.145:
                continue
            fade = max(0.0, min(1.0, 1.15 - dist * 0.85))
            arm = 4.0 + 7.5 * fade
            col = (
                int(16 + 48 * fade),
                int(32 + 166 * fade),
                int(48 + 196 * fade),
            )
            for k in range(3):
                ang = math.radians(-90 + 120 * k)
                x1 = cx + math.cos(ang) * arm
                y1 = cy + math.sin(ang) * arm
                draw.line([(cx, cy), (x1, y1)], fill=col, width=max(1, int(1.6 + 1.8 * fade)))

    # Centered silver-chrome King Long oval crest ring
    erx, ery = 72, 48
    ex, ey = w // 2, h // 2
    draw.ellipse((ex - erx - 8, ey - ery - 8, ex + erx + 8, ey + ery + 8), fill=(16, 20, 26))
    draw.ellipse((ex - erx, ey - ery, ex + erx, ey + ery), outline=(228, 236, 242), width=10)
    # Stylized '人' / dragon-wing glyph inside oval
    draw.line([(ex - 36, ey + 18), (ex + 2, ey - 28), (ex + 42, ey + 18)], fill=(232, 240, 246), width=11)
    draw.line([(ex - 50, ey + 2), (ex + 46, ey + 16)], fill=(232, 240, 246), width=8)
    # Subtle inner gloss border
    draw.rounded_rectangle((8, 8, w - 8, h - 8), radius=24, outline=(28, 36, 46), width=4)
    img.save(out_path, optimize=True)


def make_rear_panel(out_path: Path):
    w, h = 1024, 768
    img = vertical_gradient(w, h, (26, 158, 224), (10, 122, 192)).convert("RGBA")
    draw = ImageDraw.Draw(img, "RGBA")

    # Seamless full-width undulating cloud bank along lower rear edge
    cloud_layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    cd = ImageDraw.Draw(cloud_layer)
    for cx, sc in [(40, 0.95), (275, 0.88), (520, 0.86), (765, 0.92), (990, 0.95)]:
        draw_cloud_bank(cd, cx, int(h * 1.01), sc, (238, 247, 253, 215))
    img = Image.alpha_composite(img, cloud_layer)
    draw = ImageDraw.Draw(img, "RGBA")

    # Recessed hatch seam lines
    draw.rounded_rectangle((74, 48, w - 74, h - 98), radius=26, outline=(7, 74, 118, 170), width=5)
    # Central circular black hatch lock
    lx, ly = w // 2, h - 188
    draw.ellipse((lx - 28, ly - 22, lx + 28, ly + 22), fill=(24, 30, 36, 255), outline=(92, 110, 124, 255), width=4)
    draw.line([(lx - 20, ly), (lx + 20, ly)], fill=(80, 88, 96, 255), width=4)

    f_ev = load_font(40)
    f_md = load_font(34)
    f_sm = load_font(22)
    # Left EV green-leaf pure-electric badge
    draw.text((126, h - 196), "EV 纯电动", font=f_ev, fill=(84, 232, 132, 255))
    # Right King Long silver lettering
    draw.text((w - 300, h - 192), "金龙客车", font=f_ev, fill=(238, 244, 248, 255))
    # Upper right model code
    draw.text((w - 392, 66), "XMQ6850DGBEVL02", font=f_sm, fill=(224, 242, 252, 225))
    # Center-upper subtle Xiamen Bus emblem text
    draw.text((w // 2 - 86, 240), "厦门公交", font=f_md, fill=(244, 250, 255, 225))
    draw.text((w // 2 - 122, 290), "厦大翔安 · 南强1线", font=f_sm, fill=(224, 245, 255, 200))

    img.convert("RGB").save(out_path, optimize=True)


def make_rear_glass_board(out_path: Path):
    w, h = 1024, 512
    img = Image.new("RGB", (w, h), (16, 22, 29))
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle((18, 18, w - 18, h - 18), radius=24, fill=(22, 30, 39), outline=(42, 56, 70), width=4)
    # King Long emblem + brand text on rear smoked panel (matching official M8 rear plate)
    ex, ey = w // 2 - 185, h // 2 - 18
    draw.ellipse((ex - 54, ey - 38, ex + 54, ey + 38), outline=(220, 228, 236), width=9)
    draw.line([(ex - 26, ey + 14), (ex + 2, ey - 22), (ex + 32, ey + 14)], fill=(220, 228, 236), width=8)
    draw.line([(ex - 36, ey + 2), (ex + 34, ey + 12)], fill=(220, 228, 236), width=6)
    f_big = load_font(66)
    f_sm = load_font(34)
    draw.text((ex + 82, ey - 40), "KING LONG", font=f_big, fill=(224, 232, 238))
    draw.text((w // 2 - 208, ey + 56), "厦门大学翔安校区 · 南强1线", font=f_sm, fill=(140, 208, 236))
    img.save(out_path, optimize=True)


def generate_all(out_dir: Path):
    out_dir.mkdir(parents=True, exist_ok=True)
    make_side_texture(out_dir / "m8_side_left.png", is_right=False)
    make_side_texture(out_dir / "m8_side_right.png", is_right=True)
    make_front_grille(out_dir / "m8_front_mask.png")
    make_rear_panel(out_dir / "m8_rear_panel.png")
    make_rear_glass_board(out_dir / "m8_rear_glass.png")
    return out_dir


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[2]
    target = generate_all(root / ".work" / "kinglong_tex")
    print(f"Generated King Long M8 textures in {target}")
