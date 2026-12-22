# Build INKLIGHT's ink sprite atlases from Gemini green-screen sheets.
#
#   python3 tools/ink-atlas.py            (needs Pillow + numpy)
#
# Each sheet in store/art-trial-2026-12-21/source/ holds one creature's poses in a row on flat
# #00FF00. The script keys the green out (with despill, so no green fringe), finds each figure
# as a connected blob (loose bits such as a lantern on a string join the nearest figure), puts
# every figure on a common ground line, scales them to one cell height and packs them into one
# WebP strip per creature. It writes lantern/assets/ink/<name>.webp and lantern/src/ink-atlas.js
# with each frame's x/width in the strip.
import json, os, sys
from collections import deque
import numpy as np
from PIL import Image, ImageEnhance

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'store/art-trial-2026-12-21/source')
OUT = os.path.join(ROOT, 'lantern/assets/ink')

# name: (source sheets in order, cell height px, figures per sheet, mirror these figure indices,
#        which way the drawing faces: 'left' | 'right' | 'front')
SHEETS = json.load(open(os.path.join(SRC, 'sheets.json')))


def key(img):
    im = np.asarray(img.convert('RGB')).astype(np.float32) / 255
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    spill = g - np.maximum(r, b)
    a = np.clip(1 - (spill - 0.10) / 0.22, 0, 1)
    g2 = np.where(spill > 0, np.maximum(r, b), g)  # despill: no green left on the edges
    rgb = np.stack([r, g2, b], -1)
    # erode the soft edge by one step so a key halo never survives downscaling
    a = np.minimum(a, np.minimum.reduce([np.roll(np.roll(a, dy, 0), dx, 1) for dy in (-1, 0, 1) for dx in (-1, 0, 1)]) * 1.0 + 0.35)
    return rgb, np.clip(a, 0, 1)


def figures(a, n, S=4):
    m = a[::S, ::S] > 0.5
    lab = np.zeros(m.shape, np.int32)
    sizes, cur = {}, 0
    for y0, x0 in zip(*np.nonzero(m)):
        if lab[y0, x0]:
            continue
        cur += 1
        q = deque([(y0, x0)])
        lab[y0, x0] = cur
        c = 0
        while q:
            y, x = q.popleft()
            c += 1
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)):
                yy, xx = y + dy, x + dx
                if 0 <= yy < m.shape[0] and 0 <= xx < m.shape[1] and m[yy, xx] and not lab[yy, xx]:
                    lab[yy, xx] = cur
                    q.append((yy, xx))
        sizes[cur] = c
    big = sorted(sizes, key=lambda k: -sizes[k])[:n]
    cx = {k: np.nonzero(lab == k)[1].mean() for k in big}
    for k, c in sizes.items():
        if k in big or c < 12:
            if k not in big:
                lab[lab == k] = 0  # specks: dropped
            continue
        ys, xs = np.nonzero(lab == k)
        near = min(big, key=lambda b: abs(cx[b] - xs.mean()))
        bys, bxs = np.nonzero(lab == near)
        gap = max(bxs.min() - xs.max(), xs.min() - bxs.max(), bys.min() - ys.max(), ys.min() - bys.max(), 0)
        lab[lab == k] = near if gap < 10 else 0
    big.sort(key=lambda k: cx[k])
    return lab, big, S


def finish(im, spec, cell):
    im = im.resize((max(1, round(im.width * cell / im.height)), cell), Image.LANCZOS)
    # lift the ink a little so it still reads in the game's night wash
    rgb = ImageEnhance.Contrast(ImageEnhance.Brightness(im.convert('RGB')).enhance(spec.get('bright', 1.08))).enhance(spec.get('contrast', 1.12))
    rgb.putalpha(im.getchannel('A'))
    return rgb


def build(name, spec):
    cell = spec['cell']
    frames = []
    for sheet in spec['sheets']:
        if sheet.get('keyed'):  # already cut out: one RGBA frame per file
            for f in sheet['files']:
                im = Image.open(os.path.join(SRC, f)).convert('RGBA')
                im = im.crop(im.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox())
                frames.append(finish(im, spec, cell))
            continue
        img = Image.open(os.path.join(SRC, sheet['file']))
        rgb, a = key(img)
        lab, big, S = figures(a, sheet['n'])
        up = lambda mask: np.kron(mask.astype(np.uint8), np.ones((S, S), np.uint8))[: a.shape[0], : a.shape[1]]
        boxes = []
        for k in big:
            ys, xs = np.nonzero(lab == k)
            boxes.append((xs.min() * S, ys.min() * S, (xs.max() + 1) * S, (ys.max() + 1) * S, k))
        top = min(b[1] for b in boxes)
        bottom = max(b[3] for b in boxes)
        for i, (x0, y0, x1, y1, k) in enumerate(boxes):
            keep = up(lab == k)
            keep = np.maximum.reduce([np.roll(np.roll(keep, dy, 0), dx, 1) for dy in (-S, 0, S) for dx in (-S, 0, S)])
            px = np.dstack([rgb, a * keep])
            pad = 6
            crop = px[max(0, top - pad): bottom + pad, max(0, x0 - pad): x1 + pad]
            im = Image.fromarray((np.clip(crop, 0, 1) * 255).astype(np.uint8), 'RGBA')
            if i in sheet.get('mirror', []):
                im = im.transpose(Image.FLIP_LEFT_RIGHT)
            frames.append(finish(im, spec, cell))
    W = sum(f.width for f in frames) + 2 * len(frames)
    strip = Image.new('RGBA', (W, cell), (0, 0, 0, 0))
    rects, x = [], 0
    for f in frames:
        strip.alpha_composite(f, (x, 0))
        rects.append([x, f.width])
        x += f.width + 2
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, f'{name}.webp')
    strip.save(path, 'WEBP', quality=spec.get('q', 82), method=6)
    return {'file': f'assets/ink/{name}.webp', 'w': W, 'h': cell, 'rects': rects, 'anim': spec['anim'], 'faces': spec['faces'], 'fit': spec.get('fit', 1.05)}


def main():
    only = set(sys.argv[1:])
    manifest_path = os.path.join(ROOT, 'lantern/src/ink-atlas.js')
    manifest = {}
    if os.path.exists(manifest_path):
        txt = open(manifest_path).read()
        manifest = json.loads(txt[txt.index('{'): txt.rindex('}') + 1])
    for name, spec in SHEETS.items():
        if only and name not in only:
            continue
        manifest[name] = build(name, spec)
        print(name, manifest[name]['w'], 'x', manifest[name]['h'], os.path.getsize(os.path.join(OUT, name + '.webp')) // 1024, 'KB')
    with open(manifest_path, 'w') as f:
        f.write('// generated by tools/ink-atlas.py: one WebP strip per creature, frame = [x, width] in the strip\n')
        f.write('export const INK_ATLAS = ' + json.dumps(manifest, separators=(',', ':')).replace('},"', '},\n"') + ';\n')
    total = sum(os.path.getsize(os.path.join(OUT, p)) for p in os.listdir(OUT))
    print('total', total // 1024, 'KB')


main()
