#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Draw every Drowse icon and wordmark in configs/branding.

Needs Pillow, fontTools, Chromium and the Quicksand font (OFL).
Usage: build_branding.py [--font Quicksand-Bold.ttf] [--chromium chromium]
"""

import argparse
import shutil
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
NAME = "Drowse"

# channel -> (background, tab, eye)
PALETTES = {
    "release": ("#1F2B4D", "#FFD27A", "#1F2B4D"),
    "twilight": ("#3B2A57", "#C9B6FF", "#3B2A57"),
}
PRIVATE = ("#26152F", "#E3A6F2", "#26152F")

# A browser tab, sitting on its strip, fast asleep.
TAB = (
    "M176 700 C236 700 262 668 262 612 V452 C262 352 322 292 422 292 H602 "
    "C702 292 762 352 762 452 V612 C762 668 788 700 848 700 Z"
)
EYES = "M352 484 C372 538 448 538 468 484 M556 484 C576 538 652 538 672 484"
EYES_SMALL = "M344 474 C364 548 452 548 472 474 M552 474 C572 548 660 548 680 474"


def mark(tab, eye, small=False):
    path, width = (EYES_SMALL, 62) if small else (EYES, 40)
    return (
        f'<path d="{TAB}" fill="{tab}"/>'
        f'<path d="{path}" fill="none" stroke="{eye}" '
        f'stroke-width="{width}" stroke-linecap="round"/>'
    )


def app_icon(palette, inset=0, small=False):
    bg, tab, eye = palette
    side = 1024 - 2 * inset
    scale = side / 1024
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" '
        'viewBox="0 0 1024 1024">'
        f'<g transform="translate({inset} {inset}) scale({scale:g})">'
        f'<rect width="1024" height="1024" rx="232" fill="{bg}"/>'
        f'<g transform="translate(-51 -34) scale(1.1)">{mark(tab, eye, small)}</g>'
        "</g></svg>\n"
    )


def tile_icon(palette):
    """Windows start tile: the system paints the background."""
    _, tab, _ = palette
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" '
        f'viewBox="0 0 1024 1024">{mark(tab, palette[0])}</svg>\n'
    )


def document_icon(palette, label=""):
    bg, _, _ = palette
    text = (
        f'<rect x="232" y="716" width="560" height="170" rx="36" fill="#C8372D"/>'
        f'<text x="512" y="846" text-anchor="middle" font-family="Quicksand" '
        f'font-weight="700" font-size="136" fill="#fff">{label}</text>'
        if label
        else ""
    )
    inner = app_icon(palette).split(">", 1)[1].rsplit("</svg>", 1)[0]
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" '
        'viewBox="0 0 1024 1024">'
        '<path d="M232 40 H652 L852 240 V924 A60 60 0 0 1 792 984 H232 '
        'A60 60 0 0 1 172 924 V100 A60 60 0 0 1 232 40 Z" fill="#fff" '
        'stroke="#C9CCD6" stroke-width="16"/>'
        '<path d="M652 40 V180 A60 60 0 0 0 712 240 H852 Z" fill="#DDE0E8"/>'
        f'<g transform="translate(312 {270 if label else 400}) scale(.39)">{inner}</g>'
        f"{text}</svg>\n"
    )


def watermark(palette):
    bg, _, _ = palette
    inner = app_icon(palette).split(">", 1)[1].rsplit("</svg>", 1)[0]
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1960" '
        f'viewBox="0 0 1024 1960"><rect width="1024" height="1960" fill="{bg}"/>'
        f'<g transform="translate(100 560) scale(.8)">{inner}</g></svg>\n'
    )


def wordmark(font_path, fill, width, height, size):
    font = TTFont(font_path)
    glyphs, cmap, hmtx = font.getGlyphSet(), font.getBestCmap(), font["hmtx"]
    scale = size / font["head"].unitsPerEm
    cap = font["OS/2"].sCapHeight * scale
    x, parts = 0, []
    for char in NAME:
        glyph = cmap[ord(char)]
        pen = SVGPathPen(glyphs, ntos=lambda v: f"{v:g}")
        glyphs[glyph].draw(pen)
        parts.append(f'<path transform="translate({x} 0)" d="{pen.getCommands()}"/>')
        x += hmtx[glyph][0]
    if x * scale > width:
        raise SystemExit(f"wordmark is {x * scale:.0f} wide, box is {width}")
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}">'
        f'<g fill="{fill}" transform="translate(0 {(height + cap) / 2:.2f}) '
        f'scale({scale:g} {-scale:g})">{"".join(parts)}</g></svg>\n'
    )


class Renderer:
    def __init__(self, chromium):
        self.chromium = chromium
        self.tmp = Path(tempfile.mkdtemp(prefix="drowse-branding-"))
        self.count = 0

    def png(self, svg, width=1024, height=1024):
        self.count += 1
        page = self.tmp / f"{self.count}.html"
        out = self.tmp / f"{self.count}.png"
        page.write_text(f"<style>*{{margin:0}}svg{{display:block}}</style>{svg}")
        subprocess.run(
            [
                self.chromium,
                "--headless",
                "--disable-gpu",
                "--hide-scrollbars",
                "--default-background-color=00000000",
                f"--user-data-dir={self.tmp / 'profile'}",
                f"--window-size={width},{height}",
                f"--screenshot={out}",
                page.as_uri(),
            ],
            check=True,
            capture_output=True,
        )
        return Image.open(out).convert("RGBA")

    def close(self):
        shutil.rmtree(self.tmp, ignore_errors=True)


def resized(image, width, height=None):
    return image.resize((width, height or width), Image.LANCZOS)


def save_ico(path, large, small, sizes):
    frames = [resized(small if size <= 32 else large, size) for size in sizes]
    frames[-1].save(
        path, format="ICO", sizes=[(s, s) for s in sizes], append_images=frames[:-1]
    )


def build(channel, palette, chromium, font):
    render = Renderer(chromium)
    try:
        draw(channel, palette, render, font)
    finally:
        render.close()


def draw(channel, palette, render, font):
    out = ROOT / "configs/branding" / channel
    content = out / "content"

    icon_svg = app_icon(palette)
    large = render.png(icon_svg)
    small = render.png(app_icon(palette, small=True))
    mac = render.png(app_icon(palette, inset=100))
    private_svg = app_icon(PRIVATE)
    private = render.png(private_svg)
    private_small = render.png(app_icon(PRIVATE, small=True))

    for size in (16, 22, 24, 32, 48, 64, 128, 256, 512, 1024):
        resized(small if size <= 32 else large, size).save(out / f"logo{size}.png")
    large.save(out / "logo.png")
    mac.save(out / "logo-mac.png")
    mac.save(
        out / "firefox.icns",
        append_images=[resized(mac, s) for s in (32, 64, 128, 256, 512)],
    )
    save_ico(out / "firefox.ico", large, small, (16, 32, 48, 64, 256))
    save_ico(out / "firefox64.ico", large, small, (16, 32, 48, 64, 256))
    save_ico(out / "pbmode.ico", private, private_small, (16, 24, 32, 48, 64, 256))
    for name, label in (("document.ico", ""), ("document_pdf.ico", "PDF")):
        page = render.png(document_icon(palette, label))
        save_ico(out / name, page, page, (16, 24, 32, 48, 64, 256))

    tile = render.png(tile_icon(palette))
    for name in ("VisualElements_150.png", "VisualElements_70.png"):
        resized(tile, 1042, 1046).save(out / name)
    private_tile = render.png(tile_icon(PRIVATE))
    resized(private_tile, 270).save(out / "PrivateBrowsing_150.png")
    resized(private_tile, 126).save(out / "PrivateBrowsing_70.png")
    resized(render.png(watermark(palette), 1024, 1960), 164, 314).save(
        out / "wizWatermark.bmp"
    )

    (content / "about-logo.svg").write_text(icon_svg)
    (content / "about-logo-private.svg").write_text(private_svg)
    for stem, image in (("about-logo", large), ("about-logo-private", private)):
        side = 192 if stem.endswith("private") else 512
        resized(image, side).save(content / f"{stem}.png")
        resized(image, side * 2).save(content / f"{stem}@2x.png")
    (content / "about-wordmark.svg").write_text(wordmark(font, "#fff", 260, 56, 58))
    (content / "firefox-wordmark.svg").write_text(
        wordmark(font, "context-fill #20123a", 172, 56, 44)
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--font", default="/usr/share/fonts/truetype/quicksand/Quicksand-Bold.ttf"
    )
    parser.add_argument("--chromium", default="chromium")
    args = parser.parse_args()
    with ThreadPoolExecutor(len(PALETTES)) as pool:
        jobs = [
            pool.submit(build, channel, palette, args.chromium, args.font)
            for channel, palette in PALETTES.items()
        ]
        for job in jobs:
            job.result()


if __name__ == "__main__":
    main()
