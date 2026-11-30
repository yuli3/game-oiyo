"""Pixel-art (도트) backdrops and surface tiles for the OIYO Unity builds that had no art.

Shared by the 2026-11-30 art pass; each build keeps a byte-identical copy in its scripts/ folder and calls it from its
make_art.py. Everything is drawn straight onto small pixel grids with a fixed palette per theme and ordered (Bayer)
dithering, no smoothing and no randomness beyond a fixed seed, so the PNGs are deterministic. The game draws them with
point filtering. Needs pillow + numpy.
"""
import math
import numpy as np
from PIL import Image

W, H = 96, 160
BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16.0


def hexrgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.uint8)


class Canvas:
    def __init__(self, w=W, h=H, seed=1):
        self.w, self.h = w, h
        self.a = np.zeros((h, w, 3), np.uint8)
        self.rng = np.random.RandomState(seed)

    def px(self, x, y, c):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.a[int(y), int(x)] = hexrgb(c) if isinstance(c, str) else c

    def rect(self, x0, y0, x1, y1, c):
        x0, y0 = max(0, int(x0)), max(0, int(y0))
        x1, y1 = min(self.w, int(x1)), min(self.h, int(y1))
        if x1 > x0 and y1 > y0:
            self.a[y0:y1, x0:x1] = hexrgb(c)

    def vgrad(self, cols, y0=0, y1=None):
        """Vertical bands between the colours, ordered-dithered at each step."""
        y1 = self.h if y1 is None else y1
        cs = [hexrgb(c) for c in cols]
        for y in range(y0, y1):
            t = (y - y0) / max(1, y1 - y0 - 1) * (len(cs) - 1)
            i = min(len(cs) - 2, int(t))
            f = t - i
            for x in range(self.w):
                self.a[y, x] = cs[i + 1] if f > BAYER[y % 4, x % 4] else cs[i]

    def disc(self, cx, cy, r, c, ring=None):
        for y in range(int(cy - r - 1), int(cy + r + 2)):
            for x in range(int(cx - r - 1), int(cx + r + 2)):
                d = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
                if d <= r:
                    self.px(x, y, ring if ring and d > r - 1 else c)

    def hills(self, base, amp, freq, phase, c, top=None):
        for x in range(self.w):
            y = int(base - amp * (0.6 * math.sin(x * freq + phase) + 0.4 * math.sin(x * freq * 2.3 + phase * 1.7)))
            self.rect(x, y, x + 1, self.h, c)
            if top:
                self.px(x, y, top)

    def stars(self, n, y1, cols):
        for _ in range(n):
            x, y = self.rng.randint(0, self.w), self.rng.randint(0, y1)
            self.px(x, y, cols[self.rng.randint(0, len(cols))])

    def checker(self, y0, y1, size, c1, c2):
        for y in range(y0, y1):
            for x in range(self.w):
                self.px(x, y, c1 if ((x // size) + (y // size)) % 2 == 0 else c2)

    def save(self, path):
        Image.fromarray(self.a, 'RGB').save(path, optimize=True)


def tile(pattern, path, size=16, seed=3):
    """A greyscale surface tile the game tints with each piece's colour (light top-left, darker edges)."""
    a = np.zeros((size, size, 4), np.uint8)
    rng = np.random.RandomState(seed)
    for y in range(size):
        for x in range(size):
            v = 0.82
            if pattern == 'stripes':
                v = 1.0 if ((x + y) // 3) % 2 == 0 else 0.8
            elif pattern == 'dots':
                v = 0.7 if (x % 6 in (2, 3) and y % 6 in (2, 3)) else 0.95
            elif pattern == 'grain':
                v = 0.8 + 0.12 * math.sin(y * 0.9 + math.sin(x * 0.35) * 2.0)
            elif pattern == 'bricks':
                row = y // 4
                v = 0.65 if y % 4 == 3 or (x + (row % 2) * 4) % 8 == 7 else 0.92
            elif pattern == 'speckle':
                v = 0.86 + (0.12 if rng.rand() < 0.12 else 0.0) - (0.1 if rng.rand() < 0.08 else 0.0)
            elif pattern == 'facet':
                v = 1.0 if x + y < size else 0.78
                if abs(x - y) < 1 or x + y == size - 1:
                    v = 1.0
            elif pattern == 'felt':
                v = 0.85 + (0.06 if (x * 7 + y * 13) % 5 == 0 else 0.0)
            elif pattern == 'jelly':
                v = 0.8 + 0.2 * max(0.0, 1 - math.hypot(x - 4.5, y - 4.5) / 4.0)
            if x == 0 or y == 0:
                v = min(1.0, v + 0.1)
            if x == size - 1 or y == size - 1:
                v *= 0.72
            g = int(255 * max(0.0, min(1.0, v)))
            a[y, x] = (g, g, g, 255)
    Image.fromarray(a, 'RGBA').save(path, optimize=True)


# ---------------- themes ----------------

def candy_night(c):
    c.vgrad(['#1d1433', '#2b1b4a', '#3d2463', '#59307a'], 0, 140)
    c.stars(70, 90, ['#fff3c4', '#d9c6ff', '#ffb3e1'])
    c.disc(76, 22, 8, '#fff1c2', '#ffd36b')
    c.hills(118, 8, 0.11, 0.5, '#4a2a6b', '#6b3f93')
    for x in (12, 34, 58, 84):  # lollipops
        c.rect(x, 96, x + 1, 120, '#e8dcff')
        c.disc(x + 0.5, 92, 5, '#ff7ab8', '#ffd1e8')
    c.hills(132, 6, 0.17, 2.0, '#6a3a8c', '#8c55b3')
    c.vgrad(['#7a4aa0', '#5c3580'], 140, 160)


def kitchen(c):
    c.vgrad(['#f3e6c9', '#ead9b5'], 0, 100)
    c.checker(100, 160, 8, '#d9d2c3', '#b9b0a0')
    for x in range(0, 96, 24):  # cupboards
        c.rect(x + 2, 6, x + 22, 40, '#b5764a'); c.rect(x + 4, 8, x + 20, 38, '#c98a5a'); c.rect(x + 17, 22, x + 19, 26, '#f2d28a')
    c.rect(0, 70, 96, 100, '#9c6a44'); c.rect(0, 70, 96, 73, '#d9b07a')
    c.rect(60, 44, 90, 70, '#e6f2f7'); c.rect(62, 46, 88, 68, '#9fd3e8'); c.rect(74, 46, 76, 68, '#e6f2f7')


def cellar(c):
    c.vgrad(['#1e140f', '#2c1d15', '#3a271b'], 0, 160)
    for row in range(0, 160, 10):
        off = 0 if (row // 10) % 2 == 0 else 8
        for x in range(-8, 96, 16):
            c.rect(x + off, row, x + off + 15, row + 9, '#3f2b1f' if (x // 16 + row // 10) % 3 else '#46301f')
    for y in (40, 80, 120):  # racks with bottles
        c.rect(4, y + 12, 92, y + 14, '#6b4a2c')
        for x in range(8, 90, 10):
            c.disc(x, y + 6, 4, '#20301f', '#3f5e33'); c.px(x - 1, y + 4, '#9fc77a')


def chalk_lab(c):
    c.vgrad(['#22343a', '#1d2c31'], 0, 160)
    c.rect(4, 10, 92, 90, '#5a3d24'); c.rect(6, 12, 90, 88, '#21423a')
    for i, (x, y) in enumerate([(12, 20), (40, 30), (18, 52), (56, 62), (30, 74), (66, 22)]):
        for k in range(8 + i % 3 * 3):
            c.px(x + k, y + int(2 * math.sin(k * 0.8 + i)), '#cfe3dc')
    c.rect(0, 120, 96, 160, '#4a3a2c'); c.rect(0, 120, 96, 123, '#7a5f45')
    for x in (14, 40, 70):
        c.rect(x, 104, x + 8, 120, '#9ad3c8'); c.rect(x + 2, 98, x + 6, 104, '#cfeee8')


def garden(c):
    c.vgrad(['#8fd3ff', '#bfe8ff', '#e8f8ff'], 0, 90)
    c.disc(78, 16, 7, '#fff2a8', '#ffd84a')
    for x in (10, 44, 70):
        c.rect(x, 22, x + 14, 26, '#ffffff'); c.rect(x + 3, 19, x + 11, 22, '#ffffff')
    c.hills(78, 6, 0.09, 1.0, '#76c46a', '#9be08b')
    c.vgrad(['#5aa84f', '#3f8a3c'], 84, 160)
    rng = c.rng
    for _ in range(60):
        x, y = rng.randint(0, 96), rng.randint(86, 160)
        c.px(x, y, ['#ff6b8a', '#ffd84a', '#ffffff', '#b98cff'][rng.randint(0, 4)])


def candy_shop(c):
    c.vgrad(['#ffd9e8', '#ffc2da'], 0, 160)
    for x in range(0, 96, 12):
        c.rect(x, 0, x + 6, 14, '#ff6fa3')
    c.rect(0, 14, 96, 16, '#d94b82')
    for y in (40, 78, 116):
        c.rect(0, y + 18, 96, y + 21, '#b36b3e')
        for x in range(6, 92, 14):
            c.rect(x, y, x + 10, y + 18, '#e8f6ff'); c.rect(x + 1, y + 6, x + 9, y + 17, ['#ff8bb5', '#8bd4ff', '#ffe27a', '#a6f08b'][(x // 14 + y) % 4])


def jelly_lab(c):
    c.vgrad(['#12222e', '#183244', '#1f425a'], 0, 160)
    for x in range(0, 96, 8):
        c.rect(x, 0, x + 1, 160, '#1c394c')
    for i, x in enumerate((10, 38, 66)):
        c.rect(x, 50, x + 20, 130, '#a8d8ea'); c.rect(x + 2, 52, x + 18, 128, '#2a5870')
        c.rect(x + 2, 80 + i * 8, x + 18, 128, ['#7cf0b5', '#ff8bd6', '#ffd36b'][i])
        for k in range(4):
            c.px(x + 5 + k * 3, 90 + i * 8 - k * 5, '#e8fff6')
    c.rect(0, 130, 96, 160, '#2c3d48'); c.rect(0, 130, 96, 132, '#5c7a8c')


def paint_studio(c):
    c.vgrad(['#f6efe2', '#efe4d0'], 0, 160)
    c.rect(0, 120, 96, 160, '#b58a5c'); c.rect(0, 120, 96, 122, '#d6aa78')
    rng = c.rng
    for _ in range(40):
        x, y, r = rng.randint(0, 96), rng.randint(0, 120), rng.randint(1, 4)
        c.disc(x, y, r, ['#ff6b6b', '#4dabf7', '#ffd43b', '#69db7c', '#b197fc'][rng.randint(0, 5)])
    c.rect(60, 30, 90, 70, '#7a5a3a'); c.rect(62, 32, 88, 68, '#ffffff')
    c.disc(72, 46, 6, '#4dabf7'); c.disc(80, 56, 5, '#ff6b6b')


def bowling(c):
    c.vgrad(['#1a1030', '#26184a'], 0, 60)
    for x in range(4, 96, 12):
        c.disc(x, 14, 2, '#ff9be2'); c.disc(x + 6, 28, 2, '#8be9ff')
    c.vgrad(['#d9a66b', '#c48a4f', '#b07840'], 60, 160)
    for x in range(0, 96, 6):
        c.rect(x, 60, x + 1, 160, '#a8703a')
    for y in range(80, 160, 20):
        c.rect(46, y, 50, y + 2, '#7a4a20')


def dice_table(c):
    c.vgrad(['#0f3d2a', '#125236', '#0f4530'], 0, 160)
    for y in range(0, 160, 2):
        for x in range((y // 2) % 2, 96, 2):
            if (x * 7 + y * 3) % 11 == 0:
                c.px(x, y, '#1a6a46')
    c.rect(0, 0, 96, 6, '#6b3a1f'); c.rect(0, 154, 96, 160, '#6b3a1f')
    for (x, y) in ((12, 120), (78, 30)):
        c.rect(x, y, x + 10, y + 10, '#f8f3e6'); c.px(x + 2, y + 2, '#c0392b'); c.px(x + 7, y + 7, '#c0392b'); c.px(x + 5, y + 5, '#c0392b')


def pool_hall(c):
    c.vgrad(['#1a1410', '#241a12'], 0, 160)
    for x in (16, 48, 80):
        c.rect(x - 1, 0, x + 1, 10, '#3a2a1a'); c.rect(x - 8, 10, x + 8, 14, '#2f5d3a'); c.rect(x - 6, 14, x + 6, 16, '#fff2b0')
    c.rect(4, 30, 92, 156, '#5a3418'); c.rect(8, 34, 88, 152, '#1f6b42')
    for y in range(34, 152, 3):
        for x in range(8 + (y % 2), 88, 4):
            c.px(x, y, '#22744a')


def crystal_cave(c):
    c.vgrad(['#0c0a1f', '#16123a', '#1f1850'], 0, 160)
    c.stars(40, 160, ['#3a2f7a', '#4b3d99'])
    for i, x in enumerate(range(0, 96, 14)):
        h = 18 + (i * 7) % 20
        col = ['#7ae0ff', '#c38bff', '#ff8bd6'][i % 3]
        for k in range(h):
            half = max(0, (h - k) // 4)
            c.rect(x + 6 - half, 160 - k, x + 7 + half, 161 - k, col if k % 5 else '#ffffff')
        for k in range(h // 2):
            half = max(0, (h // 2 - k) // 4)
            c.rect(x + 3 - half, k, x + 4 + half, k + 1, col)


def roller_rink(c):
    c.vgrad(['#2a0f3a', '#3c1452', '#541a6b'], 0, 70)
    for x in range(0, 96, 8):
        c.disc(x + 4, 10 + (x % 16) // 2, 1.5, ['#ff5fd2', '#5ff2ff', '#fff15f'][(x // 8) % 3])
    c.disc(48, 34, 10, '#c8c8d8', '#ffffff')
    for k in range(-9, 10, 3):
        c.rect(48 + k, 25, 48 + k + 1, 43, '#9a9ab0')
    c.vgrad(['#c98a4a', '#b5763a'], 70, 160)
    for y in range(70, 160, 8):
        c.rect(0, y, 96, y + 1, '#a06630')


def night_town(c):
    c.vgrad(['#0d1430', '#16204a', '#24306a'], 0, 160)
    c.stars(50, 70, ['#fff7c9', '#c9d6ff'])
    c.disc(74, 20, 7, '#fff4c4')
    c.disc(77, 18, 6, '#16204a')
    for i, (x, w, h) in enumerate([(0, 22, 70), (22, 18, 92), (40, 24, 60), (64, 16, 84), (80, 16, 66)]):
        c.rect(x, 160 - h, x + w, 160, '#1b2240' if i % 2 else '#212a4e')
        for y in range(160 - h + 6, 156, 9):
            for wx in range(x + 3, x + w - 3, 6):
                c.rect(wx, y, wx + 3, y + 4, '#ffd36b' if (wx + y + i) % 3 == 0 else '#2c3560')


def sun_moon_sky(c):
    c.vgrad(['#ffcf8a', '#ff9f8a', '#9a7ad6', '#3a3a8c', '#141a40'], 0, 160)
    c.disc(22, 22, 9, '#fff2a8', '#ffd84a')
    c.disc(74, 120, 8, '#e8eeff')
    c.disc(77, 118, 7, '#2a2f6a')
    c.stars(30, 160, ['#ffffff'])
    c.hills(150, 4, 0.12, 0.3, '#1e2450', '#2e3670')


THEMES = {
    'candy_night': candy_night, 'kitchen': kitchen, 'cellar': cellar, 'chalk_lab': chalk_lab, 'garden': garden,
    'candy_shop': candy_shop, 'jelly_lab': jelly_lab, 'paint_studio': paint_studio, 'bowling': bowling,
    'dice_table': dice_table, 'pool_hall': pool_hall, 'crystal_cave': crystal_cave, 'roller_rink': roller_rink,
    'night_town': night_town, 'sun_moon_sky': sun_moon_sky,
}


def backdrop(theme, path, seed=7):
    c = Canvas(seed=seed)
    THEMES[theme](c)
    c.save(path)
