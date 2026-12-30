#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Build every Drowse icon and wordmark in configs/branding from dormouse.png.

Needs Pillow, fontTools and the Quicksand font (OFL).
Usage: build_branding.py [--font Quicksand-Bold.ttf]
"""

import argparse
import base64
import io
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
NAME = "Drowse"
MOUSE = Image.open(Path(__file__).with_name("dormouse.png")).convert("RGBA")

# channel -> tile colour, top and bottom
TILES = {
    "release": ((30, 82, 48), (15, 54, 31)),
    "twilight": ((58, 66, 112), (30, 34, 66)),
}
PRIVATE = ((84, 48, 96), (48, 24, 58))
SMALL = 32
EYE = (64, 38, 24)


def rounded(size, box, radius):
    big = Image.new("L", (size[0] * 4, size[1] * 4))
    ImageDraw.Draw(big).rounded_rectangle(
        [v * 4 for v in box], radius * 4, fill=255
    )
    return big.resize(size, Image.LANCZOS)


def mouse(side, small=False):
    image = MOUSE.copy()
    if small:  # a hairline eye disappears at 16 px
        width = image.width
        box = [width * v for v in (0.635, 0.27, 0.815, 0.44)]
        ImageDraw.Draw(image).arc(box, 25, 160, fill=EYE, width=round(width * 0.062))
    return image.resize((side, side), Image.LANCZOS)


def tile(colours, side=1024, inset=0, small=False):
    """The app icon: the dormouse asleep on a rounded square."""
    top, bottom = colours
    ramp = Image.linear_gradient("L").resize((side, side))
    icon = Image.composite(
        Image.new("RGBA", (side, side), bottom), Image.new("RGBA", (side, side), top), ramp
    )
    body = round((side - 2 * inset) * (0.9 if small else 0.74))
    at = (side - body) // 2
    animal = mouse(body, small)
    shadow = Image.new("L", (side, side))
    shadow.paste(animal.getchannel("A"), (at, at + round(side * 0.016)))
    shadow = shadow.filter(ImageFilter.GaussianBlur(side * 0.016)).point(lambda v: v * 0.45)
    icon.paste((0, 0, 0, 255), (0, 0), shadow)
    icon.alpha_composite(animal, (at, at))
    edge = side - inset
    icon.putalpha(
        rounded((side, side), (inset, inset, edge, edge), (edge - inset) * 0.23)
    )
    return icon


def bare(side=1024):
    """Windows start tile: the system paints the background."""
    image = Image.new("RGBA", (side, side))
    body = round(side * 0.62)
    image.alpha_composite(mouse(body), ((side - body) // 2,) * 2)
    return image


def document(colours, font, label=""):
    page = Image.new("RGBA", (1024, 1024))
    shape = rounded((1024, 1024), (172, 40, 852, 984), 60)
    big = Image.new("L", (4096, 4096), 255)
    ImageDraw.Draw(big).polygon([(2608, 0), (4096, 0), (4096, 1488)], fill=0)
    shape = ImageChops.multiply(shape, big.resize((1024, 1024), Image.LANCZOS))
    page.paste((201, 204, 214, 255), (0, 0), shape)
    page.paste((255, 255, 255, 255), (0, 0), shape.filter(ImageFilter.MinFilter(17)))
    fold = Image.new("L", (4096, 4096))
    ImageDraw.Draw(fold).polygon([(2608, 160), (2608, 960), (3408, 960)], fill=255)
    page.paste((221, 224, 232, 255), (0, 0), fold.resize((1024, 1024), Image.LANCZOS))
    page.alpha_composite(resized(tile(colours), 400), (312, 285 if label else 420))
    if label:
        band = rounded((1024, 1024), (232, 730, 792, 900), 36)
        page.paste((200, 55, 45, 255), (0, 0), band)
        ImageDraw.Draw(page).text(
            (512, 815), label, "white", ImageFont.truetype(font, 136), anchor="mm"
        )
    return page


def watermark(colours):
    image = Image.new("RGBA", (656, 1256), colours[1])
    image.alpha_composite(mouse(460), (98, 398))
    return image


def as_svg(image):
    """The about dialog wants an .svg; wrap the bitmap."""
    data = io.BytesIO()
    resized(image, 512).save(data, "PNG", optimize=True)
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">'
        '<image width="512" height="512" href="data:image/png;base64,'
        f'{base64.b64encode(data.getvalue()).decode()}"/></svg>\n'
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


def resized(image, width, height=None):
    return image.resize((width, height or width), Image.LANCZOS)


def save_ico(path, large, small, sizes):
    frames = [resized(small if size <= SMALL else large, size) for size in sizes]
    frames[-1].save(
        path, format="ICO", sizes=[(s, s) for s in sizes], append_images=frames[:-1]
    )


def build(channel, colours, font):
    out = ROOT / "configs/branding" / channel
    content = out / "content"
    large, small = tile(colours), tile(colours, small=True)
    private, private_small = tile(PRIVATE), tile(PRIVATE, small=True)
    mac = tile(colours, inset=100)

    for size in (16, 22, 24, 32, 48, 64, 128, 256, 512, 1024):
        resized(small if size <= SMALL else large, size).save(out / f"logo{size}.png")
    large.save(out / "logo.png")
    mac.save(out / "logo-mac.png")
    mac.save(
        out / "firefox.icns",
        append_images=[resized(mac, s) for s in (32, 64, 128, 256, 512)],
    )
    for name in ("firefox.ico", "firefox64.ico"):
        save_ico(out / name, large, small, (16, 32, 48, 64, 256))
    save_ico(out / "pbmode.ico", private, private_small, (16, 24, 32, 48, 64, 256))
    for name, label in (("document.ico", ""), ("document_pdf.ico", "PDF")):
        page = document(colours, font, label)
        save_ico(out / name, page, page, (16, 24, 32, 48, 64, 256))

    start = bare()
    for name in ("VisualElements_150.png", "VisualElements_70.png"):
        resized(start, 1042, 1046).save(out / name)
    resized(start, 270).save(out / "PrivateBrowsing_150.png")
    resized(start, 126).save(out / "PrivateBrowsing_70.png")
    resized(watermark(colours), 164, 314).save(out / "wizWatermark.bmp")

    for stem, image, side in (
        ("about-logo", large, 512),
        ("about-logo-private", private, 192),
    ):
        (content / f"{stem}.svg").write_text(as_svg(image))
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
    args = parser.parse_args()
    for channel, colours in TILES.items():
        build(channel, colours, args.font)
    site = resized(tile(TILES["release"]), 256)
    for folder in ("docs/assets", "website/assets"):
        site.save(ROOT / folder / "drowse-logo.png", optimize=True)


if __name__ == "__main__":
    main()
