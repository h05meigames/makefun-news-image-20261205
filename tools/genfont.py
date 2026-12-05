#!/usr/bin/env python3
"""Rasterise glyphs from system Noto fonts into a JSON bitmap table.

For each of four fonts, renders every character of CHARSET at EM pixels
with Pillow and stores a grayscale bitmap (base64), advance width, ink
offsets relative to the baseline, plus cap height / ascent / descent.
main.ts loads this file at runtime; nothing here is copied from any
earlier entry.
"""
import base64
import io
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

EM = 100
CHARSET = (
    " ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"
    ".,;:!?\"'()[]-–—/&%$#@*+=<>_\\|~`^"
    "‘’“”•·…−ñÑ"
)
FONTS = {
    "serif": "/usr/share/fonts/truetype/noto/NotoSerif-Regular.ttf",
    "serifBold": "/usr/share/fonts/truetype/noto/NotoSerif-Bold.ttf",
    "sans": "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
    "sansBold": "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf",
}


def render_font(path):
    font = ImageFont.truetype(path, EM)
    ascent, descent = font.getmetrics()
    # Cap height: top of 'H' ink above the baseline.
    probe = Image.new("L", (EM * 2, EM * 3), 0)
    d = ImageDraw.Draw(probe)
    d.text((EM // 2, EM), "H", font=font, fill=255)
    bbox = probe.getbbox()
    cap = (EM + ascent) - bbox[1] if bbox else int(EM * 0.7)
    glyphs = {}
    for ch in CHARSET:
        adv = font.getlength(ch)
        if ch == " ":
            glyphs[ch] = {"adv": adv}
            continue
        img = Image.new("L", (EM * 3, EM * 3), 0)
        d = ImageDraw.Draw(img)
        # Anchor "la": y is the TOP of the ascender, so the baseline is at
        # y + ascent. Draw at y = EM so baseline = EM + ascent, matching
        # the yoff computation below.
        d.text((EM, EM), ch, font=font, fill=255)
        bbox = img.getbbox()
        if bbox is None:
            glyphs[ch] = {"adv": adv}
            continue
        x0, y0, x1, y1 = bbox
        crop = img.crop(bbox)
        glyphs[ch] = {
            "adv": adv,
            "w": x1 - x0,
            "h": y1 - y0,
            # ink left relative to glyph origin, ink top relative to baseline
            "xoff": x0 - EM,
            "yoff": y0 - (EM + ascent),
            # raw grayscale bytes, row-major, w*h long
            "data": base64.b64encode(crop.tobytes()).decode("ascii"),
        }
    return {"em": EM, "ascent": ascent, "descent": descent, "cap": cap, "glyphs": glyphs}


def main():
    out = {}
    for name, path in FONTS.items():
        if not os.path.exists(path):
            sys.exit(f"missing font: {path}")
        out[name] = render_font(path)
        print(f"{name}: {len(out[name]['glyphs'])} glyphs, cap={out[name]['cap']}")
    dest = os.path.join(os.path.dirname(__file__), "fonts.json")
    with open(dest, "w") as f:
        json.dump(out, f)
    print(f"wrote {dest} ({os.path.getsize(dest)} bytes)")


if __name__ == "__main__":
    main()
