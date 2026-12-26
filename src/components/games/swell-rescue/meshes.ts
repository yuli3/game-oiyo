// Swell Rescue: every solid thing on the water, lofted and turned from numbers. No model files.
// Hull frame: +z ahead, +y up, +x port, y = 0 at the waterline.
import type { GL, Vec3 } from './gl';
import { cross, normalize } from './gl';

/** Surface kinds the object shader knows (shaders.ts, material()). */
export const MAT = { paint: 0, rubber: 1, metal: 2, glass: 3, deck: 4, cloth: 5, rock: 6, lamp: 7, worn: 8, land: 9, chevron: 10, livery: 11 } as const;
type Rgb = readonly [number, number, number];
const hex = (h: number): Rgb => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255].map((v) => Math.pow(v, 2.2)) as unknown as Rgb;
const C = {
  orange: hex(0xf0561f), ivory: hex(0xf1ebdc), black: hex(0x17191c), grey: hex(0x8d9498), deck: hex(0x5f6a6c), teal: hex(0x0f6f78), bottom: hex(0x232a33), steel: hex(0xb9bfc4),
  glass: hex(0x0c1820), yellow: hex(0xf3c02c), red: hex(0xc7281f), green: hex(0x1d8f55), skin: hex(0xd9a27c), navy: hex(0x1b2a44), blue: hex(0x2b5f94), rust: hex(0x7a3b1e), white: hex(0xf7f7f3), wood: hex(0x8a6542),
};

export class Builder {
  readonly data: number[] = [];
  readonly index: number[] = [];
  private get n() { return this.data.length / 10; }
  private vertex(p: Vec3, nor: Vec3, c: Rgb, m: number) { this.data.push(p[0], p[1], p[2], nor[0], nor[1], nor[2], c[0], c[1], c[2], m); }

  /** A smooth sheet through a grid of points. `flip` turns it inside out. */
  sheet(rows: Vec3[][], color: Rgb | ((p: Vec3) => Rgb), mat: number | ((p: Vec3) => number), o: { flip?: boolean; closed?: boolean } = {}) {
    const base = this.n;
    const h = rows.length, w = rows[0].length;
    const at = (i: number, j: number) => rows[Math.max(0, Math.min(h - 1, i))][o.closed ? (j + w - 1) % (w - 1) : Math.max(0, Math.min(w - 1, j))];
    for (let i = 0; i < h; i += 1) for (let j = 0; j < w; j += 1) {
      const p = rows[i][j];
      const du = sub(at(i, j + 1), at(i, j - 1));
      let dv = sub(at(i + 1, j), at(i - 1, j));
      let nor = cross(du, dv);
      if (Math.hypot(...nor) < 1e-9) { dv = sub(at(i + 1, j + 1), at(i - 1, j + 1)); nor = cross(sub(at(i + (i ? -1 : 1), j + 1), at(i + (i ? -1 : 1), j - 1)), dv); }
      nor = normalize(nor);
      if (o.flip) nor = [-nor[0], -nor[1], -nor[2]];
      this.vertex(p, nor, typeof color === 'function' ? color(p) : color, typeof mat === 'function' ? mat(p) : mat);
    }
    for (let i = 0; i + 1 < h; i += 1) for (let j = 0; j + 1 < w; j += 1) {
      const a = base + i * w + j, b = a + 1, c = a + w, d = c + 1;
      if (o.flip) this.index.push(a, c, b, b, c, d); else this.index.push(a, b, c, b, d, c);
    }
  }

  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, color: Rgb, mat: number) {
    const nor = normalize(cross(sub(b, a), sub(d, a)));
    const base = this.n;
    for (const p of [a, b, c, d]) this.vertex(p, nor, color, mat);
    this.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  /** Flat-sided solid between two outlines (counter-clockwise seen from above). */
  band(low: Vec3[], high: Vec3[], color: Rgb, mat: number, capped = false) {
    const n = low.length;
    for (let i = 0; i < n; i += 1) { const j = (i + 1) % n; this.quad(low[i], low[j], high[j], high[i], color, mat); }
    if (capped) this.fan(high, color, mat);
  }
  fan(ring: Vec3[], color: Rgb, mat: number) {
    const nor = normalize(cross(sub(ring[1], ring[0]), sub(ring[2], ring[0])));
    const base = this.n;
    for (const p of ring) this.vertex(p, nor, color, mat);
    for (let i = 1; i + 1 < ring.length; i += 1) this.index.push(base, base + i, base + i + 1);
  }

  /** Box with softened upright edges. */
  box(c: Vec3, s: Vec3, color: Rgb, mat: number, bevel = 0.06) {
    const ring = (y: number, inset: number) => outline(c[0], c[2], s[0] / 2 - inset, s[2] / 2 - inset, bevel, c[1] + y);
    const h = s[1] / 2;
    const b = Math.min(bevel, h);
    this.band(ring(-h, 0), ring(h - b, 0), color, mat);
    this.band(ring(h - b, 0), ring(h, b), color, mat, true);
  }

  tube(points: Vec3[], r: number, color: Rgb, mat: number, sides = 8) {
    const rows: Vec3[][] = points.map((p, i) => {
      const d = normalize(sub(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)]));
      const a = normalize(cross(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d));
      const b = cross(d, a);
      return Array.from({ length: sides + 1 }, (_, k) => {
        const t = (k / sides) * Math.PI * 2;
        return [p[0] + (a[0] * Math.cos(t) + b[0] * Math.sin(t)) * r, p[1] + (a[1] * Math.cos(t) + b[1] * Math.sin(t)) * r, p[2] + (a[2] * Math.cos(t) + b[2] * Math.sin(t)) * r] as Vec3;
      });
    });
    this.sheet(rows, color, mat, { closed: true });
  }

  /** Turned shape: [radius, y] pairs from bottom to top. */
  lathe(c: Vec3, profile: readonly (readonly [number, number])[], color: Rgb | ((p: Vec3) => Rgb), mat: number, sides = 20, squash: Vec3 = [1, 1, 1]) {
    this.sheet(profile.map(([r, y]) => Array.from({ length: sides + 1 }, (_, k) => {
      const t = (k / sides) * Math.PI * 2;
      return [c[0] + Math.cos(t) * r * squash[0], c[1] + y * squash[1], c[2] - Math.sin(t) * r * squash[2]] as Vec3;
    })), color, mat, { closed: true });
  }
  ball(c: Vec3, r: number, color: Rgb, mat: number, squash: Vec3 = [1, 1, 1], sides = 16) {
    this.lathe(c, Array.from({ length: 11 }, (_, i) => { const t = (i / 10 - 0.5) * Math.PI; return [Math.max(0.001, Math.cos(t) * r), Math.sin(t) * r] as const; }), color, mat, sides, squash);
  }
  ring(c: Vec3, big: number, small: number, axis: 'x' | 'y', color: Rgb | ((a: number) => Rgb), mat: number, sides = 24) {
    const rows: Vec3[][] = [];
    for (let i = 0; i <= sides; i += 1) {
      const a = (i / sides) * Math.PI * 2;
      rows.push(Array.from({ length: 9 }, (_, k) => {
        const t = (k / 8) * Math.PI * 2;
        const r = big + Math.cos(t) * small, y = Math.sin(t) * small;
        return axis === 'y' ? [c[0] + Math.cos(a) * r, c[1] + y, c[2] + Math.sin(a) * r] as Vec3 : [c[0] + y, c[1] + Math.cos(a) * r, c[2] - Math.sin(a) * r] as Vec3;
      }));
    }
    const col = typeof color === 'function' ? (p: Vec3) => color(axis === 'y' ? Math.atan2(p[2] - c[2], p[0] - c[0]) : Math.atan2(p[2] - c[2], p[1] - c[1])) : color;
    this.sheet(rows, col, mat, { closed: true, flip: axis === 'y' });
  }
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** Rectangle with cut corners, counter-clockwise from above. */
function outline(x: number, z: number, hw: number, hl: number, b: number, y: number, front = hl): Vec3[] {
  return [[x + hw, y, z - hl + b], [x + hw - b, y, z - hl], [x - hw + b, y, z - hl], [x - hw, y, z - hl + b], [x - hw, y, z + front - b], [x - hw + b, y, z + front], [x + hw - b, y, z + front], [x + hw, y, z + front - b]];
}
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

interface HullShape { length: number; beam: number; draught: number; side: number; sheer: number; rake: number; topsides: Rgb; stripe: Rgb; bottom: Rgb; deck: Rgb; worn: boolean }
/** Half width of the deck edge at u (stern 0 .. bow 1). */
const planform = (u: number) => (u < 0.5 ? 0.93 + 0.07 * smooth(0, 0.4, u) : Math.pow(Math.max(0, 1 - Math.pow((u - 0.5) / 0.5, 2.5)), 0.72));

function hull(b: Builder, h: HullShape) {
  const N = 44;
  const zAt = (u: number, y: number) => (u - 0.5) * h.length + smooth(0.75, 1, u) * (y / h.side) * h.rake;
  const sheer = (u: number) => h.side + h.sheer * Math.pow(Math.max(0, (u - 0.35) / 0.65), 2);
  const section = (u: number): Vec3[] => {
    const deckHalf = Math.max(0.03, planform(u)) * h.beam / 2;
    const chineHalf = deckHalf * (0.9 - 0.34 * smooth(0.55, 1, u));
    const lift = smooth(0.6, 1.02, u);
    const keel = -h.draught * (1 - 0.75 * lift * lift);
    const chineY = -h.draught * 0.32 + lift * h.draught * 1.05;
    const top = sheer(u);
    const pts: Vec3[] = [];
    const put = (x: number, y: number) => pts.push([x, y, zAt(u, y)]);
    for (let i = 0; i <= 6; i += 1) { const t = i / 6; put(chineHalf * t, keel + (chineY - keel) * Math.pow(t, 1.25)); }
    put(chineHalf + 0.07, chineY + 0.03);
    for (let i = 1; i <= 8; i += 1) { const t = i / 8; put(chineHalf + 0.05 + (deckHalf - chineHalf) * Math.pow(t, 0.75 + lift * 0.9), chineY + 0.06 + (top - chineY - 0.06) * t); }
    return pts;
  };
  const rows = Array.from({ length: N + 1 }, (_, i) => section(i / N));
  const paint = (p: Vec3): Rgb => {
    if (p[1] < 0.12) return h.bottom;
    const u = p[2] / h.length + 0.5;
    const top = sheer(u);
    return p[1] > top - 0.62 * (h.side / 1.25) && p[1] < top - 0.3 * (h.side / 1.25) ? h.stripe : h.topsides;
  };
  // The lifeboat's bands are drawn per pixel in the shader, so their edges stay crisp on a coarse hull.
  const mat = h.worn ? MAT.worn : MAT.livery;
  b.sheet(rows, h.worn ? paint : h.topsides, mat);
  b.sheet(rows.map((r) => r.map((p) => [-p[0], p[1], p[2]] as Vec3)), h.worn ? paint : h.topsides, mat, { flip: true });
  // Transom.
  const stern = rows[0];
  for (let i = 0; i + 1 < stern.length; i += 1) {
    const [p, q] = [stern[i], stern[i + 1]];
    b.quad([-p[0], p[1], p[2]], [p[0], p[1], p[2]], [q[0], q[1], q[2]], [-q[0], q[1], q[2]], p[1] < 0.1 ? h.bottom : h.topsides, h.worn ? mat : MAT.chevron);
  }
  // Deck, a little below the sheer, with a camber.
  const edge = rows.map((r) => r[r.length - 1]);
  b.sheet(edge.map((e) => Array.from({ length: 9 }, (_, k) => { const s = (k / 8) * 2 - 1; return [e[0] * s, e[1] - 0.14 + (1 - s * s) * 0.05, e[2]] as Vec3; })), h.deck, MAT.deck, { flip: true });
  // Rubber fender all round.
  const fender = (s: number) => edge.filter((_, i) => i % 2 === 0).map((e) => [e[0] * s, e[1] - 0.06, e[2]] as Vec3);
  b.tube(fender(1), 0.13, C.black, MAT.rubber, 10);
  b.tube(fender(-1), 0.13, C.black, MAT.rubber, 10);
  const nose = edge[edge.length - 1];
  b.ball([0, nose[1] - 0.06, nose[2]], 0.17, C.black, MAT.rubber);
  b.tube([[-edge[0][0], edge[0][1] - 0.06, edge[0][2]], [0, edge[0][1] - 0.06, edge[0][2] - 0.04], [edge[0][0], edge[0][1] - 0.06, edge[0][2]]], 0.13, C.black, MAT.rubber, 10);
  return { edge, sheer };
}

function rail(b: Builder, pts: Vec3[], height: number, color: Rgb) {
  const top = pts.map((p) => [p[0], p[1] + height, p[2]] as Vec3);
  b.tube(top, 0.028, color, MAT.metal, 6);
  b.tube(pts.map((p) => [p[0], p[1] + height * 0.55, p[2]] as Vec3), 0.018, color, MAT.metal, 6);
  pts.forEach((p, i) => b.tube([p, top[i]], 0.024, color, MAT.metal, 6));
}

/** Deck house from outlines at rising heights: walls, a row of dark windows with posts, roof. */
function house(b: Builder, o: { z: number; back: number; front: number; half: number; base: number; sill: number; head: number; roof: number; lean: number; tuck: number; wall: Rgb; trim: Rgb; top: Rgb; mat: number }) {
  const lvl = (y: number, half: number, front: number, back = o.back) => outline(0, o.z, half, back, 0.22, y, front);
  const sill = lvl(o.sill, o.half - o.tuck * 0.4, o.front - 0.1);
  const head = lvl(o.head, o.half - o.tuck, o.front - o.lean);
  b.band(lvl(o.base, o.half, o.front), lvl(o.sill - 0.22, o.half - o.tuck * 0.35, o.front - 0.06), o.wall, o.mat);
  b.band(lvl(o.sill - 0.22, o.half - o.tuck * 0.35, o.front - 0.06), sill, o.trim, o.mat);
  b.band(sill, head, C.glass, MAT.glass);
  const post = (a: Vec3, c: Vec3, r: number) => b.tube([a, c], r, o.wall, o.mat, 6);
  sill.forEach((p, i) => post(p, head[i], 0.055));
  // Posts dividing the long panes.
  const mid = (p: Vec3, q: Vec3, t: number): Vec3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  for (const [i, j, parts] of [[3, 4, 3], [7, 0, 3], [5, 6, 3], [1, 2, 2]] as const) for (let k = 1; k < parts; k += 1) post(mid(sill[i], sill[j], k / parts), mid(head[i], head[j], k / parts), 0.045);
  const eave = lvl(o.head, o.half - o.tuck + 0.14, o.front - o.lean + 0.3, o.back + 0.12);
  const rim = eave.map((p) => [p[0], p[1] + 0.12, p[2]] as Vec3);
  b.fan([...eave].reverse(), o.top, o.mat);
  b.band(eave, rim, o.top, o.mat);
  b.band(rim, lvl(o.roof, o.half - o.tuck - 0.18, o.front - o.lean - 0.1, o.back - 0.2), o.top, o.mat, true);
}

/** A person: `raised` arms wave, otherwise they stand at rest. Feet at the origin. */
function person(b: Builder, at: Vec3, jacket: Rgb, trousers: Rgb, helmet: Rgb, raised: boolean, half = false) {
  const [x, y, z] = at;
  const base = half ? -0.95 : 0;
  if (!half) for (const s of [-1, 1]) {
    b.tube([[x + s * 0.11, y + 0.08, z], [x + s * 0.12, y + 0.48, z + 0.02], [x + s * 0.1, y + 0.9, z]], 0.085, trousers, MAT.cloth, 9);
    b.ball([x + s * 0.12, y + 0.06, z + 0.05], 0.1, C.black, MAT.rubber, [0.9, 0.7, 1.5], 10);
  }
  b.lathe([x, y + base, z], [[0.14, 0.82], [0.2, 0.9], [0.21, 1.1], [0.24, 1.32], [0.21, 1.44], [0.08, 1.5]], jacket, MAT.cloth, 14, [1, 1, 0.72]);
  // The float collar of the life jacket.
  b.ring([x, y + base + 1.4, z + 0.02], 0.15, 0.075, 'y', C.yellow, MAT.cloth, 14);
  b.box([x, y + base + 1.18, z + 0.17], [0.32, 0.34, 0.1], C.yellow, MAT.cloth, 0.04);
  b.ball([x, y + base + 1.64, z], 0.115, C.skin, MAT.cloth, [0.95, 1.1, 1], 12);
  b.ball([x, y + base + 1.7, z - 0.02], 0.135, helmet, MAT.paint, [1, 0.82, 1.05], 12);
  for (const s of [-1, 1]) {
    const shoulder: Vec3 = [x + s * 0.24, y + base + 1.38, z];
    const elbow: Vec3 = raised ? [x + s * 0.44, y + base + 1.6, z + 0.03] : [x + s * 0.33, y + base + 1.12, z + 0.05];
    const hand: Vec3 = raised ? [x + s * 0.4, y + base + 1.95, z + 0.06] : [x + s * 0.25, y + base + 0.95, z + 0.24];
    b.tube([shoulder, elbow, hand], 0.062, jacket, MAT.cloth, 8);
    b.ball(hand, 0.062, C.skin, MAT.cloth, [1, 1, 1], 8);
  }
}

function lifeboat(b: Builder) {
  const { edge } = hull(b, { length: 14, beam: 4.5, draught: 1, side: 1.25, sheer: 0.62, rake: 0.95, topsides: C.orange, stripe: C.ivory, bottom: C.bottom, deck: C.deck, worn: false });
  house(b, { z: 0.4, back: 2.5, front: 2.9, half: 1.62, base: 1.1, sill: 2.18, head: 3.02, roof: 3.36, lean: 0.75, tuck: 0.24, wall: C.ivory, trim: C.teal, top: C.orange, mat: MAT.paint });
  // Low trunk ahead of the wheelhouse, with a hatch.
  b.band(outline(0, 3.9, 1.15, 0.9, 0.25, 1.15, 1.5), outline(0, 3.9, 0.95, 0.9, 0.25, 1.62, 1.15), C.ivory, MAT.paint, true);
  b.box([0, 1.68, 4.1], [0.75, 0.12, 0.75], C.grey, MAT.metal, 0.05);
  // Mast: two legs, crosstree, radar, lamps, aerials.
  for (const s of [-1, 1]) {
    b.tube([[s * 0.85, 3.3, -0.9], [s * 0.42, 4.75, -1.25]], 0.055, C.steel, MAT.metal, 8);
    b.tube([[s * 1.1, 3.3, -1.7], [s * 1.12, 5.4, -1.9]], 0.014, C.white, MAT.paint, 5);
    b.lathe([s * 0.42, 4.78, -1.25], [[0.07, 0], [0.075, 0.1], [0.02, 0.17]], s > 0 ? C.red : C.green, MAT.lamp, 10);
    b.tube([[s * 0.55, 3.38, 1.75], [s * 0.55, 3.62, 1.75]], 0.035, C.steel, MAT.metal, 6);
    b.lathe([s * 0.55, 3.58, 1.72], [[0.15, 0], [0.17, 0.12], [0.12, 0.24]], C.steel, MAT.metal, 14);
    b.ball([s * 0.55, 3.7, 1.86], 0.12, C.white, MAT.lamp, [1, 1, 0.5], 12);
    // Life raft drums and life rings.
    b.lathe([s * 1.02, 3.36, -1.35], [[0.2, 0], [0.24, 0.05], [0.24, 0.5], [0.2, 0.56], [0.001, 0.57]], C.white, MAT.paint, 14);
    b.ring([s * 1.66, 1.72, -1.2], 0.3, 0.075, 'x', (a) => (Math.sin(a * 4) > 0.45 ? C.white : C.orange), MAT.cloth);
    b.box([s * 1.2, 1.32, -3.4], [0.55, 0.42, 1.1], C.ivory, MAT.paint, 0.08);
  }
  b.tube([[-0.6, 4.7, -1.24], [0.6, 4.7, -1.24]], 0.05, C.steel, MAT.metal, 8);
  b.tube([[0, 4.7, -1.24], [0, 5.35, -1.24]], 0.04, C.steel, MAT.metal, 8);
  b.lathe([0, 5.35, -1.24], [[0.07, 0], [0.08, 0.14], [0.02, 0.2]], C.white, MAT.lamp, 10);
  b.lathe([0, 4.72, -1.0], [[0.12, 0], [0.13, 0.14], [0.05, 0.16]], C.white, MAT.paint, 12);
  b.box([0, 4.95, -1.0], [1.35, 0.13, 0.16], C.white, MAT.paint, 0.05);
  // Tow post and winch aft, rails forward, grab rails aft.
  b.tube([[0, 1.1, -5.35], [0, 1.95, -5.35]], 0.09, C.steel, MAT.metal, 10);
  b.tube([[-0.45, 1.72, -5.35], [0.45, 1.72, -5.35]], 0.06, C.steel, MAT.metal, 8);
  b.tube([[-0.5, 1.45, -4.3], [0.5, 1.45, -4.3]], 0.24, C.yellow, MAT.cloth, 14);
  for (const s of [-1, 1]) b.box([s * 0.56, 1.42, -4.3], [0.1, 0.62, 0.62], C.teal, MAT.paint, 0.05);
  const run = (from: number, to: number, s: number) => edge.filter((_, i) => i >= from && i <= to && (i - from) % 3 === 0).map((e) => [e[0] * s * 0.94, e[1] - 0.06, e[2] - (from > 20 ? 0.12 : 0)] as Vec3);
  rail(b, run(27, 42, 1), 0.85, C.steel);
  rail(b, run(27, 42, -1), 0.85, C.steel);
  rail(b, run(1, 13, 1), 0.72, C.steel);
  rail(b, run(1, 13, -1), 0.72, C.steel);
  person(b, [-0.75, 1.12, -3.0], C.orange, C.navy, C.white, false);
}

function trawler(b: Builder) {
  const { edge } = hull(b, { length: 19, beam: 5.8, draught: 1.9, side: 1.5, sheer: 1.25, rake: 1.5, topsides: C.blue, stripe: C.white, bottom: C.rust, deck: C.wood, worn: true });
  house(b, { z: -4.6, back: 2.3, front: 2.1, half: 1.85, base: 1.35, sill: 2.75, head: 3.65, roof: 3.95, lean: 0.25, tuck: 0.15, wall: C.white, trim: C.white, top: C.blue, mat: MAT.worn });
  b.tube([[0, 1.3, 1.6], [0, 7.2, 1.3]], 0.13, C.yellow, MAT.worn, 10);
  b.tube([[0, 2.6, 1.7], [1.2, 5.6, 6]], 0.08, C.yellow, MAT.worn, 8);
  b.tube([[0, 7, 1.3], [1.2, 5.6, 6]], 0.02, C.black, MAT.metal, 5);
  b.tube([[0, 7, 1.3], [0, 3.9, -3.4]], 0.02, C.black, MAT.metal, 5);
  b.tube([[0, 7, 1.3], [0, 2.7, 9.6]], 0.02, C.black, MAT.metal, 5);
  b.tube([[0, 3.9, -6], [0, 5.6, -6.1]], 0.05, C.steel, MAT.metal, 8);
  b.lathe([0, 5.6, -6.1], [[0.09, 0], [0.1, 0.16], [0.02, 0.22]], C.red, MAT.lamp, 10);
  b.lathe([-1.2, 3.9, -5.6], [[0.32, 0], [0.32, 1.1], [0.26, 1.12]], C.black, MAT.worn, 12);
  b.box([0, 1.75, 4.4], [2.2, 0.75, 2.2], C.ivory, MAT.worn, 0.1);
  b.box([0, 2.18, 4.4], [2.4, 0.12, 2.4], C.wood, MAT.deck, 0.05);
  for (const [x, z, c] of [[1.5, -0.6, C.green], [1.5, 0.3, C.red], [-1.6, -0.2, C.yellow], [-1.6, 0.7, C.green], [1.5, -0.15, C.yellow]] as const) b.box([x, 1.72, z], [0.75, 0.42, 0.8], c, MAT.worn, 0.05);
  b.ball([-1.3, 1.75, 2.0], 0.85, C.teal, MAT.cloth, [1, 0.5, 1.2], 14);
  const run = (s: number) => edge.filter((_, i) => i >= 26 && i <= 42 && (i - 26) % 4 === 0).map((e) => [e[0] * s * 0.95, e[1] - 0.06, e[2] - 0.15] as Vec3);
  rail(b, run(1), 0.8, C.white);
  rail(b, run(-1), 0.8, C.white);
  person(b, [0.5, 1.45, 7.0], C.yellow, C.navy, C.red, true);
}

function raft(b: Builder) {
  const orange = (a: number): Rgb => (Math.cos(a * 6) > 0.72 ? C.black : C.orange);
  b.ring([0, 0.18, 0], 1.45, 0.3, 'y', orange, MAT.cloth, 40);
  b.ring([0, 0.62, 0], 1.42, 0.27, 'y', orange, MAT.cloth, 40);
  // Canopy with a door gap.
  const rows: Vec3[][] = [];
  for (let i = 0; i <= 10; i += 1) {
    const t = (i / 10) * Math.PI * 0.5;
    rows.push(Array.from({ length: 29 }, (_, k) => { const a = 0.55 + (k / 28) * (Math.PI * 2 - 1.1) + Math.PI / 2; const r = Math.cos(t) * 1.45 * (1 + 0.03 * Math.cos(a * 8)); return [Math.cos(a) * r, 0.8 + Math.sin(t) * 1.15, Math.sin(a) * r] as Vec3; }));
  }
  const stripe = (p: Vec3): Rgb => (p[1] > 1.2 && p[1] < 1.38 ? C.white : C.red);
  b.sheet(rows, stripe, MAT.cloth, { flip: true });
  b.sheet(rows, C.orange, MAT.cloth);
  b.lathe([0, 1.93, 0], [[0.06, 0], [0.08, 0.1], [0.01, 0.17]], C.white, MAT.lamp, 10);
  person(b, [0, 0.75, 1.0], C.navy, C.navy, C.yellow, true, true);
  person(b, [0.5, 0.65, 0.55], C.teal, C.navy, C.black, false, true);
}

function swimmer(b: Builder) { person(b, [0, -0.12, 0], C.orange, C.navy, C.yellow, true, true); }

/** Somebody brought aboard: sitting low, wrapped to the chin in a foil blanket. */
function saved(b: Builder) {
  const foil = (p: Vec3): Rgb => (Math.sin(p[1] * 23 + Math.atan2(p[0], p[2]) * 7) > 0.1 ? C.yellow : C.orange);
  b.lathe([0, 0, 0], [[0.36, 0], [0.42, 0.16], [0.38, 0.42], [0.3, 0.72], [0.24, 0.9], [0.13, 1.0]], foil, MAT.cloth, 18, [1, 1, 0.92]);
  b.ball([0, 0.34, 0.24], 0.27, foil([0, 0.4, 1]), MAT.cloth, [1.15, 0.8, 1.1], 12);
  b.ball([0, 1.1, 0.02], 0.115, C.skin, MAT.cloth, [0.95, 1.1, 1], 12);
  b.ball([0, 1.16, -0.02], 0.13, C.navy, MAT.cloth, [1, 0.85, 1.05], 12);
}

function buoy(b: Builder, color: Rgb) {
  b.lathe([0, 0, 0], [[0.02, -1], [0.95, -0.7], [1.15, -0.1], [1.15, 0.45], [0.95, 0.62], [0.001, 0.64]], color, MAT.worn, 24);
  b.ring([0, 0.1, 0], 1.16, 0.09, 'y', C.black, MAT.rubber, 28);
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    b.tube([[Math.cos(a) * 0.72, 0.6, Math.sin(a) * 0.72], [Math.cos(a) * 0.26, 3.3, Math.sin(a) * 0.26]], 0.05, color, MAT.worn, 7);
  }
  for (const [y, r] of [[1.6, 0.55], [2.5, 0.4]] as const) b.ring([0, y, 0], r, 0.03, 'y', color, MAT.worn, 16);
  b.lathe([0, 3.25, 0], [[0.34, 0], [0.36, 0.08], [0.001, 0.1]], color, MAT.worn, 14);
  b.box([0, 2.05, 0], [0.62, 0.85, 0.62], color, MAT.worn, 0.12);
  b.lathe([0, 3.35, 0], [[0.13, 0], [0.16, 0.12], [0.15, 0.3], [0.03, 0.42]], C.white, MAT.lamp, 12);
}

/** The home mark: a tall white and teal light float. */
function homeMark(b: Builder) {
  b.lathe([0, 0, 0], [[0.02, -1.4], [2, -1.1], [2.5, -0.2], [2.5, 0.7], [2.2, 0.95], [0.001, 1]], C.teal, MAT.worn, 32);
  b.ring([0, 0.25, 0], 2.52, 0.16, 'y', C.black, MAT.rubber, 36);
  b.lathe([0, 0.95, 0], [[1.1, 0], [0.85, 2.2], [0.72, 4.6], [0.95, 4.75], [0.95, 4.9], [0.001, 4.95]], (p) => (Math.floor((p[1] - 0.95) / 1.15) % 2 === 0 ? C.white : C.teal), MAT.worn, 24);
  b.lathe([0, 5.9, 0], [[0.42, 0], [0.45, 0.9], [0.55, 0.95], [0.02, 1.4]], C.glass, MAT.glass, 18);
  b.lathe([0, 5.95, 0], [[0.2, 0], [0.24, 0.5], [0.1, 0.8]], C.green, MAT.lamp, 12);
  const pts = Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return [Math.cos(a) * 2.1, 0.95, Math.sin(a) * 2.1] as Vec3; });
  rail(b, pts, 0.9, C.yellow);
}

/** One float of the barrier, lying along z, a little longer than the gap between two of them. */
function float(b: Builder) {
  const n = 9;
  b.tube(Array.from({ length: n }, (_, i) => [0, 0.16, (i / (n - 1) - 0.5) * 3.35] as Vec3), 0.25, C.orange, MAT.cloth, 9);
  for (const s of [-1, 1]) b.ball([0, 0.16, s * 1.67], 0.27, C.black, MAT.rubber, [1, 1, 0.5], 9);
  b.box([0, 0.16, 0], [0.56, 0.56, 0.2], C.ivory, MAT.cloth, 0.1);
}

/** Cargo that went over the side. */
function crate(b: Builder) {
  b.box([0, 0.2, 0], [1.9, 1.5, 2.5], C.blue, MAT.worn, 0.08);
  for (const z of [-0.8, 0.8]) b.box([0, 0.2, z], [1.98, 1.58, 0.16], C.ivory, MAT.worn, 0.05);
  b.box([0, 0.97, 0], [0.5, 0.06, 1.2], C.yellow, MAT.paint, 0.02);
}
function carton(b: Builder) {
  b.box([0, 0.1, 0], [1.4, 1.0, 1.4], C.wood, MAT.worn, 0.05);
  b.box([0, 0.12, 0], [1.46, 1.04, 0.2], C.red, MAT.worn, 0.04);
  b.box([0, 0.12, 0], [0.2, 1.04, 1.46], C.red, MAT.worn, 0.04);
}

function duck(b: Builder) {
  b.ball([0, 0.28, 0], 0.55, C.yellow, MAT.paint, [0.85, 0.72, 1.12], 22);
  b.sheet(Array.from({ length: 7 }, (_, i) => { const t = i / 6; const r = 0.3 * (1 - t) + 0.02; return Array.from({ length: 13 }, (_, k) => { const a = (k / 12) * Math.PI * 2; return [Math.cos(a) * r, 0.42 + t * 0.32 + Math.sin(a) * r * 0.6, -0.42 - t * 0.33] as Vec3; }); }), C.yellow, MAT.paint, { closed: true, flip: true });
  b.ball([0, 0.88, 0.28], 0.34, C.yellow, MAT.paint, [1, 0.98, 1], 20);
  b.ball([0, 0.83, 0.62], 0.16, C.orange, MAT.paint, [1.15, 0.42, 1.2], 14);
  for (const s of [-1, 1]) {
    b.ball([s * 0.17, 0.98, 0.54], 0.055, C.black, MAT.glass, [1, 1.2, 0.8], 10);
    b.ball([s * 0.42, 0.36, -0.08], 0.3, C.yellow, MAT.paint, [0.35, 0.6, 1.1], 14);
  }
}

const hash = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function noise3(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const f = (t: number) => t * t * (3 - 2 * t);
  const [u, v, w] = [f(x - i), f(y - j), f(z - k)];
  let r = 0;
  for (let a = 0; a < 2; a += 1) for (let b = 0; b < 2; b += 1) for (let c = 0; c < 2; c += 1) r += hash(i + a, j + b, k + c) * (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w);
  return r * 2 - 1;
}
const fbm = (x: number, y: number, z: number, o = 5) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i += 1) { s += a * noise3(x * f, y * f, z * f); a *= 0.5; f *= 2.03; } return s; };

/** Sea stack of radius 1 at the waterline. */
function rock(b: Builder, seed: number) {
  const rows: Vec3[][] = [];
  const S = 56;
  for (let i = 0; i <= 34; i += 1) {
    const t = i / 34;
    rows.push(Array.from({ length: S + 1 }, (_, k) => {
      const a = ((k % S) / S) * Math.PI * 2;
      const lift = -0.45 + t * 1.4;
      const taper = Math.sqrt(Math.max(0, 1 - Math.pow(t, 2.6)));
      const c = Math.cos(a), s = Math.sin(a);
      const n = fbm(c * 1.4 + seed, lift * 1.6, s * 1.4 + seed * 2, 5);
      const ledge = Math.sin((lift + fbm(c + seed, 3, s) * 0.5) * 17) * 0.028;
      const r = taper * (1.02 + n * 0.62 + ledge) * (t < 0.33 ? 1.08 : 1);
      return [c * r, lift * (0.95 + 0.55 * fbm(c * 0.9 + seed, 9, s * 0.9, 2)) + n * 0.1, -s * r] as Vec3;
    }));
  }
  b.sheet(rows, C.grey, MAT.rock, { closed: true });
}

/** A headland of radius 1, for the skyline. */
function island(b: Builder, seed: number) {
  const N = 90;
  const rows: Vec3[][] = [];
  for (let i = 0; i <= N; i += 1) rows.push(Array.from({ length: N + 1 }, (_, k) => {
    const x = (k / N) * 2 - 1, z = (i / N) * 2 - 1;
    const d = Math.hypot(x, z * 1.25) + fbm(x * 1.6 + seed, 1, z * 1.6, 3) * 0.55;
    const edge = smooth(0.95, 0.5, d);
    const ridge = 1 - Math.abs(fbm(x * 2.2 + seed, 4, z * 2.2, 5)) * 1.7;
    const y = edge * (0.05 + 0.24 * ridge * smooth(0.95, 0.1, d)) + smooth(0.78, 0.7, d) * 0.045 - 0.03;
    return [x, y, z] as Vec3;
  }));
  b.sheet(rows, C.green, MAT.land, { flip: true });
}
function lighthouse(b: Builder) {
  b.lathe([0, 0, 0], [[3.4, -4], [3.1, 1], [2.5, 9], [2, 17], [2.7, 17.4], [2.7, 18], [0.001, 18.1]], (p) => (p[1] > 6 && p[1] < 11.5 ? C.red : C.white), MAT.worn, 28);
  b.lathe([0, 18, 0], [[1.4, 0], [1.4, 2.8], [1.8, 2.9], [0.05, 4.4]], C.glass, MAT.glass, 20);
  b.lathe([0, 18.2, 0], [[0.7, 0], [0.8, 1.2], [0.5, 2.3]], C.white, MAT.lamp, 14);
  b.box([5, 1.6, 0], [6, 5, 5], C.white, MAT.worn, 0.2);
  b.box([5, 4.5, 0], [6.6, 0.9, 5.6], C.red, MAT.worn, 0.3);
}

export type MeshName = 'lifeboat' | 'trawler' | 'raft' | 'swimmer' | 'saved' | 'buoyRed' | 'buoyGreen' | 'buoyPost' | 'float' | 'crate' | 'carton' | 'home' | 'duck' | 'rock0' | 'rock1' | 'rock2' | 'island0' | 'island1' | 'lighthouse';
const MAKERS: Record<MeshName, (b: Builder) => void> = {
  lifeboat, trawler, raft, swimmer, saved, home: homeMark, duck, lighthouse, float, crate, carton,
  buoyRed: (b) => buoy(b, C.red), buoyGreen: (b) => buoy(b, C.green), buoyPost: (b) => buoy(b, C.yellow),
  rock0: (b) => rock(b, 1.7), rock1: (b) => rock(b, 5.2), rock2: (b) => rock(b, 9.4), island0: (b) => island(b, 2.3), island1: (b) => island(b, 7.9),
};

export function buildMesh(name: MeshName): Builder { const b = new Builder(); MAKERS[name](b); return b; }

export interface Mesh { vao: WebGLVertexArrayObject; count: number; buffers: WebGLBuffer[] }
export function upload(gl: GL, b: Builder): Mesh {
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  const v = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, v);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(b.data), gl.STATIC_DRAW);
  const i = gl.createBuffer()!;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, i);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(b.index), gl.STATIC_DRAW);
  [[3, 0], [3, 12], [3, 24], [1, 36]].forEach(([size, offset], k) => { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, size, gl.FLOAT, false, 40, offset); });
  gl.bindVertexArray(null);
  return { vao, count: b.index.length, buffers: [v, i] };
}
