// Peak Ski (2026-12-01): real elevation grids baked by scripts/peak-ski/bake.py.
// World axes: x east, z south, y up, origin at the map centre. Row 0 of a grid is the northern edge.

export type Vec3 = [number, number, number];

export class Heightfield {
  readonly cell: number;
  readonly min: number;
  readonly max: number;

  constructor(readonly n: number, readonly size: number, readonly h: Float32Array) {
    this.cell = size / (n - 1);
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < h.length; i++) { const v = h[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
    this.min = lo; this.max = hi;
  }

  inside(x: number, z: number, margin = 0): boolean {
    const half = this.size / 2 - margin;
    return x > -half && x < half && z > -half && z < half;
  }

  cellAt(r: number, c: number): number {
    const n = this.n;
    return this.h[(r < 0 ? 0 : r >= n ? n - 1 : r) * n + (c < 0 ? 0 : c >= n ? n - 1 : c)];
  }

  /**
   * Height in metres. Catmull-Rom across the 4x4 neighbourhood: bilinear leaves a crease at
   * every cell edge, and at 30 to 100 km/h those creases read as a washboard under the skis.
   */
  heightAt(x: number, z: number): number {
    const gc = (x + this.size / 2) / this.cell, gr = (z + this.size / 2) / this.cell;
    const c = Math.floor(gc), r = Math.floor(gr), fc = gc - c, fr = gr - r;
    const wc = cubic(fc, WC), wr = cubic(fr, WR);
    let sum = 0;
    for (let j = 0; j < 4; j++) {
      let row = 0;
      for (let i = 0; i < 4; i++) row += this.cellAt(r + j - 1, c + i - 1) * wc[i];
      sum += row * wr[j];
    }
    return sum;
  }

  /**
   * Height of the drawn base mesh, which samples every `stride`-th grid point and splits each quad along
   * the (c, r+1)-(c+1, r) diagonal. The close-up patch blends to this at its rim so the two never gap.
   */
  meshHeightAt(x: number, z: number, stride = 1): number {
    const gc = (x + this.size / 2) / (this.cell * stride), gr = (z + this.size / 2) / (this.cell * stride);
    const c = Math.floor(gc), r = Math.floor(gr), fc = gc - c, fr = gr - r;
    const h00 = this.cellAt(r * stride, c * stride), h10 = this.cellAt(r * stride, (c + 1) * stride);
    const h01 = this.cellAt((r + 1) * stride, c * stride), h11 = this.cellAt((r + 1) * stride, (c + 1) * stride);
    return fc + fr <= 1 ? h00 + (h10 - h00) * fc + (h01 - h00) * fr : h11 + (h01 - h11) * (1 - fc) + (h10 - h11) * (1 - fr);
  }

  /** A grid `k` times finer, filled by the same Catmull-Rom surface (for a sharper shadow bake). */
  upsample(k: number): Heightfield {
    const m = (this.n - 1) * k + 1, out = new Float32Array(m * m), half = this.size / 2, step = this.size / (m - 1);
    for (let r = 0; r < m; r++) for (let c = 0; c < m; c++) out[r * m + c] = r % k === 0 && c % k === 0 ? this.h[(r / k) * this.n + c / k] : this.heightAt(c * step - half, r * step - half);
    return new Heightfield(m, this.size, out);
  }

  /** Slope as (dh/dx, dh/dz). */
  gradient(x: number, z: number): [number, number] {
    const d = this.cell * 0.25;
    return [(this.heightAt(x + d, z) - this.heightAt(x - d, z)) / (2 * d), (this.heightAt(x, z + d) - this.heightAt(x, z - d)) / (2 * d)];
  }

  normalAt(x: number, z: number): Vec3 {
    const [gx, gz] = this.gradient(x, z);
    const l = Math.hypot(gx, 1, gz);
    return [-gx / l, 1 / l, -gz / l];
  }
}

type W4 = [number, number, number, number];
const WC: W4 = [0, 0, 0, 0], WR: W4 = [0, 0, 0, 0];
function cubic(t: number, w: W4): W4 {
  const t2 = t * t, t3 = t2 * t;
  w[0] = -0.5 * t3 + t2 - 0.5 * t;
  w[1] = 1.5 * t3 - 2.5 * t2 + 1;
  w[2] = -1.5 * t3 + 2 * t2 + 0.5 * t;
  w[3] = 0.5 * t3 - 0.5 * t2;
  return w;
}

/** Height PNGs store decimetres: red is the high byte, green the low byte. */
export function decodeHeights(rgba: ArrayLike<number>, n: number): Float32Array {
  const h = new Float32Array(n * n);
  for (let i = 0; i < h.length; i++) h[i] = (rgba[i * 4] * 256 + rgba[i * 4 + 1]) / 10;
  return h;
}

/**
 * One RGBA8 texel per grid cell for the terrain shader:
 * R, G = normal x and z, B = sunlight reaching the cell (0 in a mountain's shadow, soft at the edge),
 * A = openness (1 on ridges, lower in bowls and gullies).
 * Shadows are marched across the height grid towards the sun once at load; a real-time shadow map
 * cannot cover 14 km of relief at a usable resolution. `rowFrom`/`rowTo` let the caller bake in slices
 * between frames so the loading bar keeps moving.
 */
export function bakeLightMap(hf: Heightfield, sun: Vec3, maxSteps = 140, out = new Uint8Array(hf.n * hf.n * 4), rowFrom = 0, rowTo = hf.n): Uint8Array {
  const { n, cell, h } = hf;
  const flat = Math.hypot(sun[0], sun[2]) || 1e-6;
  const dc = sun[0] / flat, dr = sun[2] / flat; // grid step towards the sun (col = x, row = z)
  const rise = (sun[1] / flat) * cell; // ray climb per step
  for (let r = rowFrom; r < rowTo; r++) {
    for (let c = 0; c < n; c++) {
      const i = r * n + c, h0 = h[i];
      const gx = (hf.cellAt(r, c + 1) - hf.cellAt(r, c - 1)) / (2 * cell);
      const gz = (hf.cellAt(r + 1, c) - hf.cellAt(r - 1, c)) / (2 * cell);
      const l = Math.hypot(gx, 1, gz);
      out[i * 4] = Math.round((-gx / l * 0.5 + 0.5) * 255);
      out[i * 4 + 1] = Math.round((-gz / l * 0.5 + 0.5) * 255);
      // Soft shadow: the smallest clearance angle between the sun ray and the terrain along the way.
      let lit = 1;
      for (let s = 1; s <= maxSteps; s++) {
        const cc = c + dc * s, rr = r + dr * s;
        if (cc < 0 || rr < 0 || cc > n - 1 || rr > n - 1) break;
        const ray = h0 + 1.5 + rise * s;
        if (ray > hf.max) break;
        const c0 = cc | 0, r0 = rr | 0, fc = cc - c0, fr = rr - r0;
        const c1 = c0 + 1 < n ? c0 + 1 : c0, r1 = r0 + 1 < n ? r0 + 1 : r0;
        const th = (h[r0 * n + c0] * (1 - fc) + h[r0 * n + c1] * fc) * (1 - fr) + (h[r1 * n + c0] * (1 - fc) + h[r1 * n + c1] * fc) * fr;
        const clear = (ray - th) / (s * cell); // radians-ish of clearance
        const k = clear * 14 + 0.5;
        if (k < lit) { lit = k; if (lit <= 0) { lit = 0; break; } }
      }
      out[i * 4 + 2] = Math.round(Math.max(0, Math.min(1, lit)) * 255);
      // Openness from two ring radii.
      let ao = 0;
      for (const rad of [3, 9]) {
        let m = 0;
        for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; m += hf.cellAt(Math.round(r + Math.sin(a) * rad), Math.round(c + Math.cos(a) * rad)); }
        ao += (h0 - m / 8) / (rad * cell);
      }
      out[i * 4 + 3] = Math.round(Math.max(0.35, Math.min(1, 0.82 + ao * 0.9)) * 255);
    }
  }
  return out;
}

/** Deterministic 0..1 hash of a grid position (tree placement, so every visit sees the same forest). */
export function hash2(a: number, b: number): number {
  let x = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263);
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

export interface Tree { x: number; z: number; y: number; s: number }

export interface ForestRule {
  /** Trees grow below this altitude (metres). */
  treeline: number;
  /** And above this one (boulders on the high glacier use it). */
  above?: number;
  /** Share of 7x7 patches that hold anything, 0..1: clumps instead of an even sprinkle. */
  patches?: number;
  /** Share of candidate spots that hold a tree, 0..1. */
  density: number;
  /** Spacing of candidate spots in metres. */
  spacing: number;
  /** Keep this many metres clear on each side of the ski line. */
  clear: number;
  /** Only plant within this distance of the ski line (keeps the count down). */
  reach: number;
  max: number;
}

/** Shortest distance from (x, z) to a polyline of [x, z] points. */
export function distanceToLine(line: readonly (readonly number[])[], x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const ax = line[i][0], az = line[i][1], bx = line[i + 1][0] - ax, bz = line[i + 1][1] - az;
    const len = bx * bx + bz * bz;
    const f = len > 0 ? Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / len)) : 0;
    const dd = (ax + bx * f - x) ** 2 + (az + bz * f - z) ** 2;
    if (dd < best) best = dd;
  }
  if (line.length === 1) best = (line[0][0] - x) ** 2 + (line[0][1] - z) ** 2;
  return Math.sqrt(best);
}

/** Plants a forest beside the ski line. `line` is the course centre line as [x, z] points. */
export function plantForest(hf: Heightfield, line: readonly (readonly number[])[], rule: ForestRule): Tree[] {
  const trees: (Tree & { d: number })[] = [];
  if (!line.length) return trees;
  const sp = rule.spacing;
  const seen = new Set<number>();
  const span = Math.ceil(rule.reach / sp);
  const W2 = 4096;
  for (const p of line) {
    const ci = Math.round(p[0] / sp), cj = Math.round(p[1] / sp);
    for (let j = cj - span; j <= cj + span; j++) for (let i = ci - span; i <= ci + span; i++) {
      const key = (j + W2) * (W2 * 2) + (i + W2);
      if (seen.has(key)) continue;
      seen.add(key);
      if (hash2(i, j) > rule.density) continue;
      if (rule.patches !== undefined && hash2(Math.floor(i / 7) + 31, Math.floor(j / 7) - 17) > rule.patches) continue;
      const x = (i + hash2(i + 91, j) - 0.5) * sp, z = (j + hash2(i, j + 57) - 0.5) * sp;
      if (!hf.inside(x, z, hf.cell * 2)) continue;
      const y = hf.heightAt(x, z);
      // Ragged treeline: lower by up to 180 m in patches.
      if (y > rule.treeline - hash2(Math.floor(i / 9), Math.floor(j / 9)) * 180) continue;
      if (rule.above !== undefined && y < rule.above) continue;
      if (hf.normalAt(x, z)[1] < 0.78) continue; // nothing grows on cliffs
      const d = distanceToLine(line, x, z);
      if (d < rule.clear * (0.75 + hash2(i + 13, j + 7) * 0.6) || d > rule.reach) continue;
      trees.push({ x, z, y, s: 0.7 + hash2(i + 5, j + 3) * 0.9, d });
    }
  }
  trees.sort((a, b) => a.d - b.d);
  return trees.slice(0, rule.max).map(({ x, z, y, s }) => ({ x, z, y, s }));
}

/** Bucket grid for "is there a trunk here" queries from the physics step. */
export function treeIndex(trees: readonly Tree[], bucket = 12) {
  const map = new Map<number, Tree[]>();
  const key = (i: number, j: number) => (j + 8192) * 16384 + (i + 8192);
  for (const t of trees) {
    const k = key(Math.floor(t.x / bucket), Math.floor(t.z / bucket));
    const list = map.get(k);
    if (list) list.push(t); else map.set(k, [t]);
  }
  return (x: number, z: number, radius = 0.9): Tree | null => {
    const i0 = Math.floor(x / bucket), j0 = Math.floor(z / bucket);
    for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) {
      const list = map.get(key(i, j));
      if (!list) continue;
      for (const t of list) { const r = radius * t.s; if ((t.x - x) ** 2 + (t.z - z) ** 2 < r * r) return t; }
    }
    return null;
  };
}


/** A built snow jump: the ramp climbs for `len` metres along `dir` and ends in a lip at (x, z). */
export interface Kicker { x: number; z: number; dir: number; len: number; width: number; height: number }

/** Ramp height above the snow at (x, z), and its slope along the ramp direction. */
export function kickerAt(k: Kicker, x: number, z: number): [number, number] {
  const dx = Math.cos(k.dir), dz = Math.sin(k.dir), rx = x - k.x, rz = z - k.z;
  const u = rx * dx + rz * dz;
  if (u > 0 || u < -k.len) return [0, 0];
  const w = Math.abs(-rx * dz + rz * dx), half = k.width / 2;
  if (w >= half) return [0, 0];
  const e = Math.min(1, (half - w) / 1.5), side = e * e * (3 - 2 * e);
  const t = (u + k.len) / k.len;
  return [k.height * t * t * side, ((2 * k.height * t) / k.len) * side];
}

/** What the skier stands on: the mountain plus its jumps. */
export interface Ground {
  heightAt(x: number, z: number): number;
  gradient(x: number, z: number): [number, number];
}

export class Slope implements Ground {
  constructor(readonly hf: Heightfield, readonly kickers: readonly Kicker[] = []) {}

  private near(x: number, z: number): Kicker | null {
    for (const k of this.kickers) if (Math.abs(x - k.x) < k.len + k.width && Math.abs(z - k.z) < k.len + k.width) return k;
    return null;
  }

  heightAt(x: number, z: number): number {
    const k = this.near(x, z);
    return this.hf.heightAt(x, z) + (k ? kickerAt(k, x, z)[0] : 0);
  }

  gradient(x: number, z: number): [number, number] {
    const g = this.hf.gradient(x, z), k = this.near(x, z);
    if (k) { const s = kickerAt(k, x, z)[1]; g[0] += s * Math.cos(k.dir); g[1] += s * Math.sin(k.dir); }
    return g;
  }
}

/**
 * Reads an 8-bit RGB or RGBA PNG without a canvas. Browsers that add noise to canvas read-backs
 * (Brave, Firefox with fingerprint protection) would otherwise put 25 m spikes into the mountain,
 * because the red channel is the high byte of the height.
 */
export async function decodePng(buffer: ArrayBuffer): Promise<{ width: number; height: number; channels: number; data: Uint8Array }> {
  const view = new DataView(buffer), bytes = new Uint8Array(buffer);
  let at = 8, width = 0, height = 0, channels = 0;
  const parts: Uint8Array[] = [];
  while (at < bytes.length) {
    const len = view.getUint32(at), type = String.fromCharCode(bytes[at + 4], bytes[at + 5], bytes[at + 6], bytes[at + 7]);
    if (type === 'IHDR') {
      width = view.getUint32(at + 8); height = view.getUint32(at + 12);
      const depth = bytes[at + 16], colour = bytes[at + 17], interlace = bytes[at + 20];
      channels = colour === 2 ? 3 : colour === 6 ? 4 : 0;
      if (depth !== 8 || !channels || interlace) throw new Error('unsupported PNG');
    } else if (type === 'IDAT') parts.push(bytes.subarray(at + 8, at + 8 + len));
    else if (type === 'IEND') break;
    at += 12 + len;
  }
  const stream = new Blob(parts as BlobPart[]).stream().pipeThrough(new DecompressionStream('deflate'));
  const raw = new Uint8Array(await new Response(stream).arrayBuffer());
  const stride = width * channels, data = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? data[dst + i - channels] : 0, b = y ? data[dst + i - stride] : 0, c = y && i >= channels ? data[dst + i - stride - channels] : 0;
      let v = raw[src + i];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      data[dst + i] = v;
    }
  }
  return { width, height, channels, data };
}

/** Heights from a decoded height PNG (see decodeHeights), whatever its channel count. */
export function heightsFromPng(png: { width: number; height: number; channels: number; data: Uint8Array }): Float32Array {
  const h = new Float32Array(png.width * png.height);
  for (let i = 0; i < h.length; i++) h[i] = (png.data[i * png.channels] * 256 + png.data[i * png.channels + 1]) / 10;
  return h;
}
