"""Bake real-terrain height grids and gate courses for Peak Ski (2026-12-01).

Source: AWS Terrain Tiles (terrarium PNG, Mapzen; SRTM / EU-DEM underneath, about 30 m).
Output per map:
  public/games/peak-ski/<id>.png      main height grid, decimetres, R = high byte, G = low byte
  public/games/peak-ski/<id>-far.png  low-res surrounding ranges for the horizon
  src/lib/games/peak-ski/courses.json gate courses traced over the grid (least-cost descent)
Run:  python3 scripts/peak-ski/bake.py
Changing a box or grid size changes every course, so re-run and commit all outputs together.
"""
import heapq, io, json, math, os, urllib.request
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), "..", "..")
CACHE = {}

def tile(z, x, y):
    k = (z, x, y)
    if k not in CACHE:
        u = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
        a = np.asarray(Image.open(io.BytesIO(urllib.request.urlopen(u).read())).convert("RGB")).astype(np.float64)
        CACHE[k] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    return CACHE[k]

def px(lat, lon, z):
    n = 2 ** z
    x = (lon + 180) / 360 * n
    y = (1 - math.log(math.tan(math.radians(lat)) + 1 / math.cos(math.radians(lat))) / math.pi) / 2 * n
    return x * 256, y * 256

def box_blur(a, r):
    if r < 1:
        return a
    for axis in (0, 1):
        pad = [(0, 0), (0, 0)]
        pad[axis] = (r + 1, r)
        c = np.cumsum(np.pad(a, pad, mode="edge"), axis=axis)
        n = a.shape[axis]
        hi = np.take(c, range(2 * r + 1, 2 * r + 1 + n), axis=axis)
        lo = np.take(c, range(0, n), axis=axis)
        a = (hi - lo) / (2 * r + 1)
    return a

def grid(lat, lon, size_m, n, z):
    dlat = size_m / 2 / 111320
    dlon = size_m / 2 / (111320 * math.cos(math.radians(lat)))
    x0, y0 = px(lat + dlat, lon - dlon, z)
    x1, y1 = px(lat - dlat, lon + dlon, z)
    tx0, ty0, tx1, ty1 = int(x0 // 256) - 1, int(y0 // 256) - 1, int(x1 // 256) + 1, int(y1 // 256) + 1
    big = np.zeros(((ty1 - ty0 + 1) * 256, (tx1 - tx0 + 1) * 256))
    for ty in range(ty0, ty1 + 1):
        for tx in range(tx0, tx1 + 1):
            big[(ty - ty0) * 256:(ty - ty0 + 1) * 256, (tx - tx0) * 256:(tx - tx0 + 1) * 256] = tile(z, tx, ty)
    step = (x1 - x0) / (n - 1)
    big = box_blur(big, int(step // 2))  # area average so a coarse grid does not alias
    xs = np.linspace(x0 - tx0 * 256, x1 - tx0 * 256, n)
    ys = np.linspace(y0 - ty0 * 256, y1 - ty0 * 256, n)
    xi, yi = np.floor(xs).astype(int), np.floor(ys).astype(int)
    fx, fy = (xs - xi)[None, :], (ys - yi)[:, None]
    a = big[np.ix_(yi, xi)]; b = big[np.ix_(yi, xi + 1)]; c = big[np.ix_(yi + 1, xi)]; d = big[np.ix_(yi + 1, xi + 1)]
    return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy

def save_png(g, path):
    v = np.clip(np.round(g * 10), 0, 65535).astype(np.uint16)
    rgb = np.zeros(g.shape + (3,), np.uint8)
    rgb[..., 0] = v >> 8
    rgb[..., 1] = v & 255
    Image.fromarray(rgb, "RGB").save(path, optimize=True)

def to_rc(m, lat, lon):
    dlat = m["size"] / 2 / 111320
    dlon = m["size"] / 2 / (111320 * math.cos(math.radians(m["lat"])))
    r = (m["lat"] + dlat - lat) / (2 * dlat) * (m["n"] - 1)
    c = (lon - (m["lon"] - dlon)) / (2 * dlon) * (m["n"] - 1)
    return int(round(r)), int(round(c))

def trace(g, cell, start, goal):
    """Least-cost ski line: downhill is cheap, climbing and cliffs are expensive."""
    n = g.shape[0]
    dist = np.full(g.shape, np.inf)
    prev = {}
    dist[start] = 0
    pq = [(0.0, start)]
    nb = [(-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)]
    while pq:
        d, (r, c) = heapq.heappop(pq)
        if (r, c) == goal:
            break
        if d > dist[r, c]:
            continue
        for dr, dc in nb:
            rr, cc = r + dr, c + dc
            if not (2 <= rr < n - 2 and 2 <= cc < n - 2):
                continue
            run = cell * math.hypot(dr, dc)
            s = (g[rr, cc] - g[r, c]) / run
            cost = run * (1 + 60 * max(0, s) + 25 * max(0, -s - 0.62) ** 2 * 10 + 0.6 * max(0, 0.05 + s))
            nd = d + cost
            if nd < dist[rr, cc]:
                dist[rr, cc] = nd
                prev[(rr, cc)] = (r, c)
                heapq.heappush(pq, (nd, (rr, cc)))
    path = [goal]
    while path[-1] != start:
        path.append(prev[path[-1]])
    return path[::-1]

def smooth(pts, passes=6):
    p = np.array(pts, float)
    for _ in range(passes):
        q = p.copy()
        q[1:-1] = (p[:-2] + 2 * p[1:-1] + p[2:]) / 4
        p = q
    return p

def course(m, g, spec):
    n, size = m["n"], m["size"]
    cell = size / (n - 1)
    way = [to_rc(m, *ll) for ll in spec["via"]]
    rc = []
    for a, b in zip(way, way[1:]):
        seg = trace(g, cell, a, b)
        rc += seg if not rc else seg[1:]
    p = smooth(rc, 10)
    xz = np.stack([p[:, 1] * cell - size / 2, p[:, 0] * cell - size / 2], 1)  # x east, z south
    seg = np.hypot(*np.diff(xz, axis=0).T)
    s = np.concatenate([[0], np.cumsum(seg)])
    total = s[-1]
    def at(d):
        i = min(len(s) - 2, max(0, int(np.searchsorted(s, d) - 1)))
        f = (d - s[i]) / max(1e-6, s[i + 1] - s[i])
        return xz[i] * (1 - f) + xz[i + 1] * f
    def h(q):
        gc, gr = (q[0] + size / 2) / cell, (q[1] + size / 2) / cell
        c0, r0 = int(gc), int(gr); fc, fr = gc - c0, gr - r0
        return g[r0, c0] * (1 - fc) * (1 - fr) + g[r0, c0 + 1] * fc * (1 - fr) + g[r0 + 1, c0] * (1 - fc) * fr + g[r0 + 1, c0 + 1] * fc * fr
    gates, d, side = [], spec.get("first", 160.0), 1
    gap = spec["gap"]
    while d < total - gap * 0.6:
        c = at(d); t = at(min(total, d + 12)) - at(max(0, d - 12)); t /= np.hypot(*t) + 1e-9
        nrm = np.array([-t[1], t[0]])
        off = spec["swing"] * side
        gates.append([round(float(c[0] + nrm[0] * off), 1), round(float(c[1] + nrm[1] * off), 1), round(float(math.atan2(t[1], t[0])), 3)])
        side = -side
        d += gap
    e = at(total); t = at(total) - at(total - 20); t /= np.hypot(*t) + 1e-9
    line = [[round(float(v[0]), 1), round(float(v[1]), 1)] for v in (at(d) for d in np.arange(0, total + 1, 40.0))]
    hs = [h(q) for q in xz]
    climbs = sum(max(0, b - a) for a, b in zip(hs, hs[1:]))
    out = {
        "id": spec["id"], "map": m["id"],
        "start": [round(float(xz[0][0]), 1), round(float(xz[0][1]), 1), round(float(math.atan2(*(at(30) - at(0))[::-1])), 3)],
        "finish": [round(float(e[0]), 1), round(float(e[1]), 1), round(float(math.atan2(t[1], t[0])), 3)],
        "gates": gates, "line": line, "gateWidth": spec["width"],
        "lengthM": int(round(total)), "dropM": int(round(hs[0] - hs[-1])), "topM": int(round(hs[0])), "par": spec["par"],
    }
    print(spec["id"], "len", int(total), "drop", int(hs[0] - hs[-1]), "from", int(hs[0]), "to", int(hs[-1]), "climb", int(climbs), "gates", len(gates))
    return out

MAPS = [
    {"id": "montblanc", "lat": 45.880, "lon": 6.890, "size": 14000, "n": 512, "z": 13, "far": 46000, "farN": 160, "farZ": 11},
    {"id": "balwang", "lat": 37.628, "lon": 128.676, "size": 7000, "n": 384, "z": 13, "far": 30000, "farN": 128, "farZ": 11},
]
COURSES = {
    "montblanc": [
        # Vallee Blanche, upper half: Aiguille du Midi, Col du Midi, Glacier du Geant, down the Geant icefall to the Salle a Manger.
        {"id": "vallee-blanche", "via": [(45.8770, 6.8880), (45.8690, 6.9000), (45.8640, 6.9230), (45.8800, 6.9370), (45.8930, 6.9365)], "gap": 200, "swing": 16, "width": 26, "par": 300},
        # North face: summit, Grand Plateau, Grands Mulets, Glacier des Bossons.
        {"id": "north-face", "via": [(45.8335, 6.8650), (45.8480, 6.8640), (45.8660, 6.8600), (45.8900, 6.8560)], "gap": 200, "swing": 15, "width": 26, "par": 205},
    ],
    "balwang": [
        # Balwangsan summit down to the Yongpyong base (Rainbow side).
        {"id": "rainbow", "via": [(37.6105, 128.6700), (37.6440, 128.6800)], "gap": 150, "swing": 13, "width": 22, "par": 225},
    ],
}

if __name__ == "__main__":
    out = []
    for m in MAPS:
        g = grid(m["lat"], m["lon"], m["size"], m["n"], m["z"])
        save_png(g, os.path.join(ROOT, "public/games/peak-ski", f"{m['id']}.png"))
        far = grid(m["lat"], m["lon"], m["far"], m["farN"], m["farZ"])
        save_png(far, os.path.join(ROOT, "public/games/peak-ski", f"{m['id']}-far.png"))
        print(m["id"], "min", int(g.min()), "max", int(g.max()), "far max", int(far.max()))
        for spec in COURSES[m["id"]]:
            out.append(course(m, g, spec))
    json.dump({"maps": [{k: m[k] for k in ("id", "size", "n", "far", "farN")} for m in MAPS], "courses": out}, open(os.path.join(ROOT, "src/lib/games/peak-ski/courses.json"), "w"), separators=(",", ":"))
