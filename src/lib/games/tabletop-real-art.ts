// Real-board art for tabletop games (2026-12-28, "실사 느낌").
// CHOSEUN asked for games that look like the real thing: an omok board should read as a real kaya board and its
// stones as real slate and clam-shell stones. Nothing here is a photo: every pixel is lit per pixel from a fixed
// window light (top left), so the art ships at 0 KB and stays sharp at any size. The pieces are pure functions
// that fill RGBA buffers; the canvas glue (offscreen canvases, caching) sits at the bottom and runs only in a
// browser.
//
// Board: straight-grain (masame) kaya, the grain a set of late-wood lines whose spacing and colour wander, fine
// fibres along the grain, a few soft colour patches, a varnish sheen from the window and darker, rounded edges.
// Stones: a biconvex lens lit with a soft diffuse term, a wide matte sheen (slate) or a tighter glaze (shell), a
// warm bounce from the board on the lower rim, and for shell stones the faint curved growth bands. A separate soft
// shadow sprite is drawn under each stone, offset away from the light, so a falling stone can lift off its shadow.

export type RealStone = 'slate' | 'shell';

/** 32-bit integer hash to [0, 1). */
export function hash01(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function hash2(x: number, y: number, seed: number): number {
  return hash01(Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2246822519));
}

/** Smooth value noise on a lattice; deterministic per seed. */
export function valueNoise2(x: number, y: number, seed = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed);
  const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed);
  const d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm2(x: number, y: number, seed: number, octaves: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < octaves; o += 1) {
    sum += amp * valueNoise2(x, y, seed + o * 17);
    norm += amp;
    x *= 2.03;
    y *= 2.03;
    amp *= 0.5;
  }
  return sum / norm;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const toByte = (v: number) => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255));
/** Linear light to sRGB, close enough for art (gamma 2.2). */
const encode = (v: number) => Math.pow(clamp01(v), 1 / 2.2);
/** The same curve as a 4096-step table, straight to bytes, for the per-pixel board loop. */
const ENCODE_LUT = (() => {
  const t = new Uint8ClampedArray(4096);
  for (let k = 0; k < 4096; k += 1) t[k] = Math.round(Math.pow(k / 4095, 1 / 2.2) * 255);
  return t;
})();
const encodeByte = (v: number) => ENCODE_LUT[v <= 0 ? 0 : v >= 1 ? 4095 : (v * 4095) | 0];

// Kaya colours in linear light: early wood (pale gold) and late wood (the darker grain lines).
const KAYA_EARLY = [0.66, 0.4, 0.13];
const KAYA_LATE = [0.38, 0.19, 0.045];

/**
 * Paint a straight-grain kaya board into `out` (RGBA, w*h*4). The grain runs top to bottom, as on a real board
 * seen from the player's seat. Deterministic for a given `seed`.
 */
export function paintKayaBoard(out: Uint8ClampedArray, w: number, h: number, seed = 7): void {
  paintWood(out, w, h, { seed });
}

export interface WoodOptions {
  /** Linear-light early-wood and late-wood colours. Default: kaya. */
  early?: readonly number[];
  late?: readonly number[];
  /** Grain lines across the full width. */
  lines?: number;
  seed?: number;
  /** Bevel the outer edge (a whole board) or not (one inlaid square). */
  bevel?: boolean;
  /** Apply the window light and varnish sheen (off for a square that the whole board lights). */
  lit?: boolean;
}

/** Straight-grain wood lit from the top-left window, into an RGBA buffer; the grain runs top to bottom. */
export function paintWood(out: Uint8ClampedArray, w: number, h: number, opts: WoodOptions = {}): void {
  const early = opts.early ?? KAYA_EARLY;
  const lateC = opts.late ?? KAYA_LATE;
  const seed = opts.seed ?? 7;
  const withBevel = opts.bevel ?? true;
  const lit = opts.lit ?? true;
  const s = Math.max(w, h);
  // Grain lines across the board, their spacing stretched by low-frequency noise.
  const lines = opts.lines ?? 54;
  // Low-frequency fields (grain wander, colour patches) on a coarse grid, read back bilinearly: a few hundred
  // noise calls instead of millions, so a 1024 px board paints in well under a second on a phone.
  const step = 8;
  const gw = Math.ceil(w / step) + 2;
  const gh = Math.ceil(h / step) + 2;
  const warpGrid = new Float32Array(gw * gh);
  const patchGrid = new Float32Array(gw * gh);
  const sheenGrid = new Float32Array(gw * gh);
  for (let gy = 0; gy < gh; gy += 1) {
    for (let gx = 0; gx < gw; gx += 1) {
      const nx = (gx * step) / s;
      const ny = (gy * step) / s;
      warpGrid[gy * gw + gx] = (fbm2(nx * 1.6, ny * 0.9, seed, 3) - 0.5) * 0.06 + (valueNoise2(nx * 0.7, ny * 3.5, seed + 5) - 0.5) * 0.012;
      patchGrid[gy * gw + gx] = fbm2(nx * 2.2, ny * 2.2, seed + 11, 3) - 0.5;
      const sheenD = nx * 0.7 + ny * 0.3 - 0.32;
      sheenGrid[gy * gw + gx] = Math.exp(-(sheenD * sheenD) / 0.02) * 0.07;
    }
  }
  const colShift = new Float32Array(w);
  for (let x = 0; x < w; x += 1) colShift[x] = fbm2((x / s) * 3, 0.5, seed + 9, 2) * 6;
  const lineWidth = new Float32Array(256);
  const lineDark = new Float32Array(256);
  for (let k = 0; k < 256; k += 1) {
    lineWidth[k] = 0.1 + hash01(k * 31 + seed) * 0.3;
    lineDark[k] = 0.35 + hash01(k * 7 + seed) * 0.65;
  }
  const sample = (grid: Float32Array, x: number, y: number) => {
    const fx = x / step;
    const fy = y / step;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;
    const i0 = y0 * gw + x0;
    const top = grid[i0] + (grid[i0 + 1] - grid[i0]) * tx;
    const bottom = grid[i0 + gw] + (grid[i0 + gw + 1] - grid[i0 + gw]) * tx;
    return top + (bottom - top) * ty;
  };
  for (let y = 0; y < h; y += 1) {
    const ny = y / s;
    for (let x = 0; x < w; x += 1) {
      const nx = x / s;
      const u = (nx + sample(warpGrid, x, y)) * lines + colShift[x];
      const lineId = Math.floor(u);
      const f = u - lineId;
      // Late wood: a sharp-ish dark band at the end of each year, its width and darkness varying per line.
      const li = lineId & 255;
      const width = lineWidth[li];
      const t = clamp01((f - (1 - width)) / width);
      const late = t * t * lineDark[li];
      // Fine fibres along the grain and the odd pore.
      const fibre = valueNoise2(nx * 900, ny * 22, seed + 3) - 0.5;
      const pore = hash2(x, y >> 3, seed + 4);
      const patch = sample(patchGrid, x, y);
      let r = early[0] + (lateC[0] - early[0]) * late;
      let g = early[1] + (lateC[1] - early[1]) * late;
      let b = early[2] + (lateC[2] - early[2]) * late;
      const tone = 1 + patch * 0.16 + fibre * 0.05 - (pore > 0.985 ? 0.05 : 0);
      r *= tone;
      g *= tone * (1 - patch * 0.04);
      b *= tone * (1 - patch * 0.1);
      // Window light from the top left, falling off across the board, and a broad varnish sheen.
      const light = lit ? 0.84 + 0.22 * (1 - (nx * 0.55 + ny * 0.45)) : 1;
      const sheen = lit ? sample(sheenGrid, x, y) * (0.6 + fibre) : 0;
      // Darker, rounded edges (the bevel a real board has), a few pixels wide.
      const edge = Math.min(x, y, w - 1 - x, h - 1 - y) / s;
      const bevel = withBevel && edge < 0.012 ? 0.62 + 0.38 * Math.pow(edge / 0.012, 0.6) : 1;
      const k = light * bevel;
      const i = (y * w + x) * 4;
      out[i] = encodeByte(r * k + sheen);
      out[i + 1] = encodeByte(g * k + sheen * 0.92);
      out[i + 2] = encodeByte(b * k + sheen * 0.75);
      out[i + 3] = 255;
    }
  }
}

/**
 * Green baize, as on a tournament reversi board: fine fibre noise, a faint nap and the same window light.
 */
export function paintFelt(out: Uint8ClampedArray, w: number, h: number, seed = 21): void {
  const s = Math.max(w, h);
  for (let y = 0; y < h; y += 1) {
    const ny = y / s;
    for (let x = 0; x < w; x += 1) {
      const nx = x / s;
      const fibre = hash2(x, y, seed) - 0.5;
      const nap = valueNoise2(nx * 160, ny * 160, seed + 1) - 0.5;
      const cloud = valueNoise2(nx * 6, ny * 6, seed + 2) - 0.5;
      const light = 0.82 + 0.26 * (1 - (nx * 0.55 + ny * 0.45));
      const k = light * (1 + fibre * 0.16 + nap * 0.12 + cloud * 0.08);
      const i = (y * w + x) * 4;
      out[i] = encodeByte(0.018 * k);
      out[i + 1] = encodeByte(0.15 * k);
      out[i + 2] = encodeByte(0.06 * k);
      out[i + 3] = 255;
    }
  }
}

const MAPLE_EARLY = [0.72, 0.5, 0.27];
const MAPLE_LATE = [0.56, 0.36, 0.17];
const WALNUT_EARLY = [0.13, 0.055, 0.024];
const WALNUT_LATE = [0.065, 0.026, 0.011];

/**
 * An inlaid 8x8 board: maple and walnut squares, each its own veneer with the grain turned a quarter on alternate
 * squares. Square (r, c) is dark when (r + c) is odd.
 */
export function paintInlayBoard(out: Uint8ClampedArray, n: number, cells = 8, seed = 31): void {
  const cell = Math.ceil(n / cells);
  const tile = new Uint8ClampedArray(cell * cell * 4);
  for (let r = 0; r < cells; r += 1) {
    for (let c = 0; c < cells; c += 1) {
      const dark = (r + c) % 2 === 1;
      paintWood(tile, cell, cell, {
        early: dark ? WALNUT_EARLY : MAPLE_EARLY,
        late: dark ? WALNUT_LATE : MAPLE_LATE,
        lines: 9 + Math.floor(hash01(r * 8 + c + seed) * 5),
        seed: seed + r * 13 + c * 7,
        bevel: false,
        lit: false,
      });
      const turn = (r + c) % 2 === 1;
      const x0 = c * cell;
      const y0 = r * cell;
      for (let ty = 0; ty < cell; ty += 1) {
        const y = y0 + ty;
        if (y >= n) break;
        for (let tx = 0; tx < cell; tx += 1) {
          const x = x0 + tx;
          if (x >= n) break;
          const src = turn ? (tx * cell + ty) * 4 : (ty * cell + tx) * 4;
          // board-wide window light on top of each veneer's own
          const light = 0.9 + 0.16 * (1 - ((x / n) * 0.55 + (y / n) * 0.45));
          const i = (y * n + x) * 4;
          out[i] = Math.min(255, tile[src] * light);
          out[i + 1] = Math.min(255, tile[src + 1] * light);
          out[i + 2] = Math.min(255, tile[src + 2] * light);
          out[i + 3] = 255;
        }
      }
    }
  }
}

// Fixed light: window at the top left, a little in front of the board.
const LIGHT = (() => {
  const v = [-0.48, -0.56, 0.68];
  const n = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / n, v[1] / n, v[2] / n];
})();

/**
 * Paint one stone into `out` (RGBA, d*d*4, transparent outside the stone). A go/omok stone is a biconvex lens,
 * so its surface height is a flattened dome; light and sheen follow its normal. `seed` turns the shell bands.
 */
export function paintStone(out: Uint8ClampedArray, d: number, kind: RealStone, seed = 1): void {
  const r = d / 2;
  const thick = 0.42; // dome height relative to the radius: flatter than a ball
  const bandAngle = hash01(seed * 13) * Math.PI;
  const bandCos = Math.cos(bandAngle);
  const bandSin = Math.sin(bandAngle);
  const bandFreq = 26 + hash01(seed * 5) * 10;
  // Half vector for a viewer straight above.
  const hx = LIGHT[0];
  const hy = LIGHT[1];
  const hz = LIGHT[2] + 1;
  const hn = Math.hypot(hx, hy, hz);
  for (let py = 0; py < d; py += 1) {
    for (let px = 0; px < d; px += 1) {
      const x = (px + 0.5 - r) / r;
      const y = (py + 0.5 - r) / r;
      const rr = x * x + y * y;
      const i = (py * d + px) * 4;
      const dist = Math.sqrt(rr);
      // Anti-aliased rim, one pixel wide.
      const cover = clamp01((1 - dist) * r + 0.5);
      if (cover <= 0) {
        out[i + 3] = 0;
        continue;
      }
      const q = Math.min(rr, 0.9995);
      // Height z = thick * sqrt(1 - rr); normal from its gradient.
      const root = Math.sqrt(1 - q);
      let nx = (thick * x) / root;
      let ny = (thick * y) / root;
      let nz = 1;
      const nn = Math.hypot(nx, ny, nz);
      nx /= nn;
      ny /= nn;
      nz /= nn;
      const ndl = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2];
      const ndh = Math.max(0, (nx * hx + ny * hy + nz * hz) / hn);
      const fres = Math.pow(1 - nz, 3);
      // Warm bounce light from the kaya board on the lower-right rim.
      const bounce = clamp01((nx * 0.3 + ny * 0.7) * 1.3) * Math.pow(1 - nz, 1.5);
      let cr: number;
      let cg: number;
      let cb: number;
      if (kind === 'slate') {
        // Nachi slate: near black, faintly blue, matte with an oiled sheen.
        const grainN = valueNoise2(px * 0.9, py * 0.9, seed) - 0.5;
        const base = 0.022 + grainN * 0.004;
        const diff = base * (0.25 + 0.75 * Math.max(0, ndl));
        const sheen = Math.pow(ndh, 18) * 0.16 + Math.pow(ndh, 90) * 0.12;
        const rim = fres * 0.05;
        cr = diff + sheen * 0.95 + rim * 0.8 + bounce * 0.035;
        cg = diff + sheen * 0.97 + rim * 0.85 + bounce * 0.022;
        cb = diff * 1.18 + sheen + rim + bounce * 0.01;
      } else {
        // Clam shell: warm white with faint curved growth bands and a soft glaze.
        const along = x * bandCos + y * bandSin;
        const across = -x * bandSin + y * bandCos;
        const curve = along + across * across * 0.35;
        const band = Math.sin(curve * bandFreq + valueNoise2(px * 0.08, py * 0.08, seed) * 3);
        const bandK = 1 - (band > 0.55 ? (band - 0.55) * 0.09 : 0) - (valueNoise2(px * 0.6, py * 0.6, seed + 2) - 0.5) * 0.025;
        const wrap = clamp01((ndl + 0.35) / 1.35);
        const diff = 0.78 * (0.32 + 0.68 * wrap) * bandK;
        const glaze = Math.pow(ndh, 40) * 0.35 + Math.pow(ndh, 200) * 0.4;
        const edgeDark = 1 - fres * 0.28;
        cr = diff * 0.99 * edgeDark + glaze + bounce * 0.06;
        cg = diff * 0.965 * edgeDark + glaze + bounce * 0.04;
        cb = diff * 0.9 * edgeDark + glaze * 0.98 + bounce * 0.015;
      }
      out[i] = toByte(encode(cr));
      out[i + 1] = toByte(encode(cg));
      out[i + 2] = toByte(encode(cb));
      out[i + 3] = toByte(cover);
    }
  }
}

/**
 * A soft shadow blob for a stone of radius `r` px, in a square of side `d` (about 2.4 r). Dark contact core plus
 * a wide penumbra. Drawn offset away from the light.
 */
export function paintStoneShadow(out: Uint8ClampedArray, d: number, r: number): void {
  const c = d / 2;
  for (let py = 0; py < d; py += 1) {
    for (let px = 0; px < d; px += 1) {
      const dist = Math.hypot(px + 0.5 - c, py + 0.5 - c) / r;
      const core = clamp01((1.02 - dist) / 0.14) * 0.42;
      const pen = Math.exp(-Math.pow(Math.max(0, dist - 0.55) / 0.42, 2)) * 0.36;
      const a = Math.max(core, pen);
      const i = (py * d + px) * 4;
      out[i] = 18;
      out[i + 1] = 10;
      out[i + 2] = 3;
      out[i + 3] = toByte(a);
    }
  }
}

// ─── Canvas glue (browser only) ─────────────────────────────────────────────────────────────────────────────

function canvasOf(w: number, h: number, paint: (data: Uint8ClampedArray) => void): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(w, h);
  paint(img.data);
  ctx.putImageData(img, 0, 0);
  return cv;
}

const boardCache = new Map<number, HTMLCanvasElement | null>();
const spriteCache = new Map<string, HTMLCanvasElement | null>();

/** Kaya board texture (drawn scaled to the board): 512 or 1024 px, cached, so resizing never repaints it. */
export function kayaBoardCanvas(px: number): HTMLCanvasElement | null {
  const size = px > 640 ? 1024 : 512;
  if (!boardCache.has(size)) boardCache.set(size, canvasOf(size, size, (data) => paintKayaBoard(data, size, size)));
  return boardCache.get(size) ?? null;
}

/** Stone sprite `d` px wide; four variants per colour so neighbouring shell stones show different bands. */
export function stoneCanvas(kind: RealStone, d: number, variant = 0): HTMLCanvasElement | null {
  const size = Math.max(8, Math.min(512, Math.round(d)));
  const v = kind === 'shell' ? variant & 3 : 0;
  const key = `${kind}:${size}:${v}`;
  if (!spriteCache.has(key)) spriteCache.set(key, canvasOf(size, size, (data) => paintStone(data, size, kind, v + 1)));
  return spriteCache.get(key) ?? null;
}

/** Shadow sprite for a stone of radius `r` px; its side is returned with it. */
export function stoneShadowCanvas(r: number): { canvas: HTMLCanvasElement | null; side: number } {
  const rr = Math.max(4, Math.min(256, Math.round(r)));
  const side = Math.ceil(rr * 2.4);
  const key = `shadow:${rr}`;
  if (!spriteCache.has(key)) spriteCache.set(key, canvasOf(side, side, (data) => paintStoneShadow(data, side, rr)));
  return { canvas: spriteCache.get(key) ?? null, side };
}
