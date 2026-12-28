#!/usr/bin/env python3
"""Generate GTA V / VI painted key-art cover panels from local XMU 3D renders.

Uses only Pillow (pure C-accelerated point LUTs + smooth painterly blending +
subtle structural edge accent + Vice City golden-hour sunset sky grading).
"""
from __future__ import annotations

import argparse
import math
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "ui" / "cover"
OUT.mkdir(parents=True, exist_ok=True)


def clamp(v: float) -> int:
    return 0 if v < 0 else 255 if v > 255 else int(round(v))


def s_curve(x: float, strength: float = 0.20) -> float:
    return x + strength * math.sin(2.0 * math.pi * (x - 0.5)) / (2.0 * math.pi) * 2.0


def build_split_tone_luts(preset: str) -> tuple[list[int], list[int], list[int]]:
    """GTA Vice / Los Santos warm sunlit highlight + cool shadow split-tone LUTs."""
    r_lut, g_lut, b_lut = [], [], []
    for i in range(256):
        x = i / 255.0
        c = max(0.0, min(1.0, s_curve(x, 0.22)))
        if preset == "sunset":
            # Sunlit warm peach-gold highlights, subtle magenta-warm mids, rich violet-navy shadows
            r = c * 1.07 + 0.045 * math.sin(math.pi * c)
            g = c * 0.99 + 0.012 * (c ** 1.4)
            b = c * 0.89 + 0.095 * ((1.0 - c) ** 1.8)
        elif preset == "vice_night":
            # Vibrant GTA nightlife: warm coral/amber glow, deep indigo-cyan darks
            r = c * 1.09 + 0.025 * math.sin(math.pi * c)
            g = c * 0.99 + 0.02 * ((1.0 - c) ** 1.6)
            b = c * 1.06 + 0.07 * ((1.0 - c) ** 1.6)
        elif preset == "tropical":
            # Crisp warm coastal sunlight + vibrant turquoise-emerald depth
            r = c * 1.05 + 0.03 * math.sin(math.pi * c)
            g = c * 1.03 + 0.01 * c
            b = c * 0.96 + 0.06 * ((1.0 - c) ** 1.7)
        else:
            r, g, b = c * 1.04, c * 1.01, c * 0.97
        r_lut.append(clamp(r * 255.0))
        g_lut.append(clamp(g * 255.0))
        b_lut.append(clamp(b * 255.0))
    return r_lut, g_lut, b_lut


def make_sunset_sky(size: tuple[int, int], variant: str = "vice") -> Image.Image:
    w, h = size
    sky = Image.new("RGB", (w, h))
    px = sky.load()
    for y in range(h):
        t = y / max(1, h - 1)
        if variant == "vice":
            # Deep Leonida twilight purple-blue -> hot coral-pink -> sunlit peach-gold horizon
            if t < 0.44:
                u = t / 0.44
                r = 46 + (222 - 46) * (u ** 1.15)
                g = 38 + (86 - 38) * (u ** 1.25)
                b = 118 + (152 - 118) * u
            else:
                u = (t - 0.44) / 0.56
                r = 222 + (255 - 222) * (u ** 0.75)
                g = 86 + (208 - 86) * (u ** 0.92)
                b = 152 + (122 - 152) * u
        else:
            # Tropical coastal cyan-indigo -> warm coral -> amber horizon
            if t < 0.48:
                u = t / 0.48
                r = 28 + (232 - 28) * (u ** 1.35)
                g = 126 + (116 - 126) * u
                b = 186 + (156 - 186) * u
            else:
                u = (t - 0.48) / 0.52
                r = 232 + (255 - 232) * u
                g = 116 + (214 - 116) * u
                b = 156 + (126 - 156) * u
        row_c = (clamp(r), clamp(g), clamp(b))
        for x in range(w):
            px[x, y] = row_c
    return sky


def gta_paint_stylize(
    img: Image.Image,
    target_size: tuple[int, int],
    preset: str = "sunset",
    sky_tint: float = 0.78,
    ink_strength: float = 0.22,
    crop_box: tuple[float, float, float, float] | None = None,
) -> Image.Image:
    """GTA V / VI painterly illustration style: rich sunset light, gouache smoothness, crisp signage."""
    if crop_box is not None:
        w0, h0 = img.size
        img = img.crop((
            int(crop_box[0] * w0),
            int(crop_box[1] * h0),
            int(crop_box[2] * w0),
            int(crop_box[3] * h0),
        ))
    img = ImageOps.fit(img.convert("RGB"), target_size, method=Image.Resampling.LANCZOS)

    # 1. Soft painterly gouache smoothing while keeping crisp details & text plaques readable
    smooth = img.filter(ImageFilter.MedianFilter(size=3))
    quant = smooth.quantize(colors=64, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).convert("RGB")
    base = Image.blend(smooth, quant, 0.22)
    # Blend crisp unsharp detail back so Chinese signage & characters stay razor sharp
    sharp = img.filter(ImageFilter.UnsharpMask(radius=1.4, percent=120, threshold=4))
    base = Image.blend(base, sharp, 0.42)

    # 2. Sky-aware GTA Vice City golden-hour sunset grading in upper sky
    if sky_tint > 0:
        r_ch, g_ch, b_ch = img.split()
        w, h = target_size
        sky_mask = Image.new("L", (w, h), 0)
        b_px, r_px, g_px = b_ch.load(), r_ch.load(), g_ch.load()
        m_px = sky_mask.load()
        y_limit = int(h * 0.65)
        for y in range(y_limit):
            y_fade = 1.0 - (y / y_limit) ** 2.2
            for x in range(w):
                rv, gv, bv = r_px[x, y], g_px[x, y], b_px[x, y]
                is_sky_blue = (bv > 130 and bv >= rv + 12 and gv > 105)
                is_cloud = (rv > 168 and gv > 168 and bv > 172 and abs(rv - gv) < 22 and bv >= rv - 4)
                if is_sky_blue or is_cloud:
                    strength = 1.0 if is_sky_blue else 0.72
                    m_px[x, y] = clamp(255.0 * sky_tint * strength * y_fade)
        sky_mask = sky_mask.filter(ImageFilter.GaussianBlur(radius=5))
        sunset_sky = make_sunset_sky(target_size, "vice" if preset == "sunset" else "tropical")
        tinted = ImageChops.hard_light(base, sunset_sky)
        # Warm golden sun-wash across clouds + crisp sunset sky
        base = Image.composite(Image.blend(base, tinted, 0.78), base, sky_mask)

    # 3. GTA Split-tone color grading & sunlit richness
    r_lut, g_lut, b_lut = build_split_tone_luts(preset)
    base = base.point(r_lut + g_lut + b_lut)
    base = ImageEnhance.Color(base).enhance(1.30 if preset != "vice_night" else 1.24)
    base = ImageEnhance.Contrast(base).enhance(1.10)
    base = ImageEnhance.Brightness(base).enhance(1.03)

    # 4. Very subtle, clean architectural silhouette accent (GTA V/VI style, NOT Borderlands!)
    if ink_strength > 0:
        gray = smooth.convert("L").filter(ImageFilter.GaussianBlur(radius=1.1))
        gx = gray.filter(ImageFilter.Kernel((3, 3), [-1, 0, 1, -2, 0, 2, -1, 0, 1], scale=1, offset=128))
        gy = gray.filter(ImageFilter.Kernel((3, 3), [-1, -2, -1, 0, 0, 0, 1, 2, 1], scale=1, offset=128))
        edges = ImageChops.lighter(
            gx.point(lambda p: abs(p - 128) * 2),
            gy.point(lambda p: abs(p - 128) * 2),
        )
        # High threshold so paving tiles, windows, and gold plaques stay super clean!
        edges = edges.point(lambda p: 0 if p < 88 else clamp((p - 88) * 2.2 * ink_strength))
        edges = edges.filter(ImageFilter.GaussianBlur(radius=0.5))
        ink_layer = Image.new("RGB", target_size, (18, 12, 28))
        base = Image.composite(ink_layer, base, edges)

    return base


def make_su7_poster(src_path: Path, target_size: tuple[int, int]) -> Image.Image:
    """Composite a transparent-background Xiaomi SU7 hero render onto a Vice-sunset XMU campus boulevard."""
    w, h = target_size
    rgba = Image.open(src_path).convert("RGBA")
    bbox = rgba.getbbox()
    if bbox:
        rgba = rgba.crop(bbox)
    # Generous margins so the entire SU7 sits cleanly right-of-center beside the left GTA 6 hero menu
    scale = min((w * 0.56) / max(1, rgba.width), (h * 0.52) / max(1, rgba.height))
    cw, ch = max(1, int(rgba.width * scale)), max(1, int(rgba.height * scale))
    car = rgba.resize((cw, ch), Image.Resampling.LANCZOS)

    # Real XMU Jingxian campus architecture graded to Vice-sunset + subtle cinematic shallow-DOF blur
    campus_bg_path = ROOT / "docs/previews/jingxian-south/engine-day.jpg"
    if campus_bg_path.exists():
        raw_bg = Image.open(campus_bg_path)
        bg_rgb = gta_paint_stylize(raw_bg, target_size, preset="sunset", sky_tint=0.88, ink_strength=0.10, crop_box=(0.0, 0.0, 1.0, 0.88))
        bg_rgb = bg_rgb.filter(ImageFilter.GaussianBlur(radius=2.2))
        bg = bg_rgb.convert("RGBA")
    else:
        bg = make_sunset_sky(target_size, "vice").convert("RGBA")

    draw = ImageDraw.Draw(bg, "RGBA")
    # Warm Vice golden-hour backlight haze behind the SU7 + sleek dark boulevard pavement in foreground
    horizon_y = int(h * 0.60)
    for y in range(horizon_y, h):
        t = (y - horizon_y) / max(1, h - horizon_y)
        alpha = clamp(40 + 185 * (t ** 0.85))
        draw.line([(0, y), (w, y)], fill=(14, 11, 24, alpha))
    # Soft blurred Vice sunset rim glow behind roof (no hard disc edge!)
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(glow, "RGBA")
    sun_r = int(min(w, h) * 0.30)
    scx, scy = int(w * 0.64), int(h * 0.44)
    gdraw.ellipse((scx - sun_r, scy - sun_r, scx + sun_r, scy + sun_r), fill=(255, 168, 118, 120))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=68))
    bg = Image.alpha_composite(bg, glow)

    # Position SU7 right-of-center so the whole car stands proudly beside the left menu
    paste_x = int(w * 0.64 - cw * 0.5)
    paste_y = int(h * 0.82 - ch * 0.90)

    # Realistic soft contact shadow underneath tires & chassis
    shadow_layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    sdraw = ImageDraw.Draw(shadow_layer, "RGBA")
    sdraw.ellipse(
        (paste_x + int(cw * 0.04), paste_y + int(ch * 0.74), paste_x + int(cw * 0.96), paste_y + int(ch * 1.04)),
        fill=(6, 4, 14, 215),
    )
    shadow_layer = shadow_layer.filter(ImageFilter.GaussianBlur(radius=16))
    bg = Image.alpha_composite(bg, shadow_layer)

    # Crisp vibrant metallic finish on the SU7
    car_rgb = ImageEnhance.Color(car.convert("RGB")).enhance(1.18)
    car_rgb = ImageEnhance.Contrast(car_rgb).enhance(1.12)
    car_rgb = ImageEnhance.Brightness(car_rgb).enhance(1.06)
    car_final = Image.merge("RGBA", (*car_rgb.split(), car.getchannel("A")))
    bg.paste(car_final, (paste_x, paste_y), car_final)
    return bg.convert("RGB")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--su7-render", type=Path, default=None, help="Optional transparent Xiaomi SU7 render PNG")
    args = parser.parse_args()

    jobs = [
        (
            "gta-east-gate.webp",
            ROOT / "docs/previews/char-arrival/engine-spawn.jpg",
            (1440, 810),
            "sunset",
            0.84,
            0.20,
            (0.0, 0.0, 0.92, 0.96),
        ),
        (
            "gta-dewang.webp",
            ROOT / "docs/previews/central-axis/engine-day.jpg",
            (1280, 720),
            "sunset",
            0.82,
            0.18,
            (0.06, 0.0, 1.0, 0.96),
        ),
        (
            "gta-concert.webp",
            ROOT / "docs/previews/xa-lake-stage/concert.jpg",
            (1280, 720),
            "vice_night",
            0.0,
            0.12,
            (0.0, 0.0, 1.0, 0.94),
        ),
        (
            "gta-furong.webp",
            ROOT / "docs/previews/sm-furong-tunnel/refined.jpg",
            (1280, 720),
            "tropical",
            0.65,
            0.18,
            (0.0, 0.0, 1.0, 1.0),
        ),
        (
            "gta-malaysia.webp",
            ROOT / "docs/previews/my-central-axis/engine-day.jpg",
            (1280, 720),
            "sunset",
            0.82,
            0.16,
            (0.0, 0.0, 1.0, 1.0),
        ),
    ]

    for name, src, size, preset, sky_tint, ink, crop in jobs:
        img = Image.open(src)
        styled = gta_paint_stylize(img, size, preset=preset, sky_tint=sky_tint, ink_strength=ink, crop_box=crop)
        dest = OUT / name
        styled.save(dest, "WEBP", quality=88, method=5)
        print(f"wrote {dest.relative_to(ROOT)} ({dest.stat().st_size // 1024} KB)")

    if args.su7_render and args.su7_render.exists():
        su7 = make_su7_poster(args.su7_render, (1440, 810))
        dest = OUT / "gta-su7.webp"
        su7.save(dest, "WEBP", quality=90, method=5)
        print(f"wrote {dest.relative_to(ROOT)} ({dest.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
