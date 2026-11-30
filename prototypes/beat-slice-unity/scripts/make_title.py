"""Title logo and HUD icons for Beat Slice 3D (beat-slice-unity), 2026-12-01.

Writes logo.png and icon_*.png into Assets/BeatSlice/Resources/BS/Art/.
The logo face is Orbitron Black (SIL Open Font License), fetched from Google Fonts
and rendered into the image; the font itself is not shipped.

Run from anywhere:  python3 make_title.py   (needs pillow + numpy, network for the font)
"""
import io, os, re, urllib.request
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "Assets", "BeatSlice", "Resources", "BS", "Art")
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_6_8) AppleWebKit/534.59.8 (KHTML, like Gecko) Version/5.1.9 Safari/534.59.8"
CYAN, PINK, GOLD = (70, 230, 255), (255, 70, 190), (255, 213, 74)


def font(size):
    css = urllib.request.urlopen(urllib.request.Request(
        "https://fonts.googleapis.com/css2?family=Orbitron:wght@900", headers={"User-Agent": UA})).read().decode()
    data = urllib.request.urlopen(re.search(r"url\((https://[^)]+)\)", css).group(1)).read()
    return ImageFont.truetype(io.BytesIO(data), size)


def glow(layer, radius, strength=1.0):
    g = layer.filter(ImageFilter.GaussianBlur(radius))
    if strength != 1.0:
        a = g.getchannel("A").point(lambda v: min(255, int(v * strength)))
        g.putalpha(a)
    return g


def gradient_text(size, text, f, top, bottom):
    mask = Image.new("L", size, 0)
    d = ImageDraw.Draw(mask)
    bb = d.textbbox((0, 0), text, font=f)
    x = (size[0] - (bb[2] - bb[0])) // 2 - bb[0]
    y = (size[1] - (bb[3] - bb[1])) // 2 - bb[1]
    d.text((x, y), text, font=f, fill=255)
    grad = Image.new("RGBA", size)
    gd = ImageDraw.Draw(grad)
    for row in range(size[1]):
        t = row / max(1, size[1] - 1)
        c = tuple(int(top[i] * (1 - t) + bottom[i] * t) for i in range(3))
        gd.line([(0, row), (size[0], row)], fill=c + (255,))
    grad.putalpha(mask)
    return grad, mask


def saber(size, p0, p1, col, width):
    layer = Image.new("RGBA", size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.line([p0, p1], fill=col + (255,), width=width)
    core = Image.new("RGBA", size, (0, 0, 0, 0))
    ImageDraw.Draw(core).line([p0, p1], fill=(255, 255, 255, 255), width=max(2, width // 3))
    out = Image.alpha_composite(glow(layer, width * 1.6, 1.8), layer)
    return Image.alpha_composite(out, core)


def logo():
    W, H = 1400, 560
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # two crossed sabers behind the word
    img = Image.alpha_composite(img, saber((W, H), (150, 520), (1200, 40), CYAN, 22))
    img = Image.alpha_composite(img, saber((W, H), (1250, 520), (200, 40), PINK, 22))
    big = font(168)
    word, mask = gradient_text((W, 300), "BEAT SLICE", big, (235, 252, 255), CYAN)
    line = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    line.paste(word, (0, 70), word)
    m = Image.new("L", (W, H), 0)
    m.paste(mask, (0, 70))
    # dark outline so the word reads over the sabers and over any track colour
    outline = Image.new("RGBA", (W, H), (8, 6, 30, 255))
    outline.putalpha(m.filter(ImageFilter.MaxFilter(23)))
    neon = Image.new("RGBA", (W, H), CYAN + (255,))
    neon.putalpha(m.filter(ImageFilter.MaxFilter(9)))
    img = Image.alpha_composite(img, glow(neon, 26, 1.4))
    img = Image.alpha_composite(img, outline)
    img = Image.alpha_composite(img, line)
    # a pink slash through the word: the "slice"
    cut = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(cut).polygon([(120, 262), (1290, 186), (1290, 194), (120, 272)], fill=(255, 255, 255, 255))
    cutglow = Image.new("RGBA", (W, H), PINK + (255,))
    cutglow.putalpha(cut.getchannel("A"))
    img = Image.alpha_composite(img, glow(cutglow, 10, 2.0))
    img = Image.alpha_composite(img, cut)
    # "3D" badge
    small = font(92)
    badge = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    bd = ImageDraw.Draw(badge)
    bd.rounded_rectangle([560, 400, 840, 520], radius=26, fill=(255, 70, 190, 255), outline=(255, 230, 245, 255), width=6)
    bb = bd.textbbox((0, 0), "3D", font=small)
    bd.text((700 - (bb[2] + bb[0]) / 2, 460 - (bb[3] + bb[1]) / 2), "3D", font=small, fill=(255, 255, 255, 255))
    img = Image.alpha_composite(img, glow(badge, 18, 1.2))
    img = Image.alpha_composite(img, badge)
    img = img.resize((1024, 408), Image.LANCZOS)
    img.save(os.path.join(OUT, "logo.png"))


def icon(name, draw_fn):
    S = 256
    layer = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    draw_fn(ImageDraw.Draw(layer), S)
    out = Image.alpha_composite(glow(layer, 6, 0.8), layer)
    out.resize((96, 96), Image.LANCZOS).save(os.path.join(OUT, "icon_" + name + ".png"))


W_ = (255, 255, 255, 255)


def pause(d, S):
    d.rounded_rectangle([70, 54, 112, 202], radius=12, fill=W_)
    d.rounded_rectangle([144, 54, 186, 202], radius=12, fill=W_)


def speaker(d, S):
    d.polygon([(40, 100), (90, 100), (140, 52), (140, 204), (90, 156), (40, 156)], fill=W_)


def sound(d, S):
    speaker(d, S)
    d.arc([120, 78, 196, 178], -55, 55, fill=W_, width=16)
    d.arc([126, 40, 236, 216], -50, 50, fill=W_, width=16)


def mute(d, S):
    speaker(d, S)
    d.line([(166, 96), (226, 160)], fill=W_, width=20)
    d.line([(226, 96), (166, 160)], fill=W_, width=20)


def gear(d, S):
    import math
    c = S / 2
    pts = []
    for i in range(16):
        a = i * math.pi / 8
        r = 104 if i % 2 == 0 else 78
        for da in (-0.17, 0.17):
            pts.append((c + r * math.cos(a + da), c + r * math.sin(a + da)))
    d.polygon(pts, fill=W_)
    d.ellipse([c - 36, c - 36, c + 36, c + 36], fill=(0, 0, 0, 0))


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    logo()
    icon("pause", pause)
    icon("sound", sound)
    icon("mute", mute)
    icon("gear", gear)
    # the gear's hole: ImageDraw cannot erase, so punch it out after the fact
    p = os.path.join(OUT, "icon_gear.png")
    g = Image.open(p).convert("RGBA")
    hole = Image.new("L", g.size, 0)
    s = g.size[0]
    ImageDraw.Draw(hole).ellipse([s / 2 - s * 0.14, s / 2 - s * 0.14, s / 2 + s * 0.14, s / 2 + s * 0.14], fill=255)
    a = ImageChops.subtract(g.getchannel("A"), hole)
    g.putalpha(a)
    g.save(p)
    print("wrote logo + 4 icons to", os.path.normpath(OUT))
