// Real shooting-range art for Aim Trainer's quick play (2026-12-28, "실사 느낌").
// A timber backstop under two ceiling lamps, round paper targets stapled to it and the holes that shots leave.
// Drawn per pixel like tabletop-real-art.ts, so it ships at 0 KB. Only the look lives here: target positions,
// sizes and hit areas come from aim-trainer.ts.

import { hash01, paintWood, valueNoise2 } from './tabletop-real-art';

const WALL_W = 1200;
const WALL_H = 800;
const PLANKS = 8;

/** Weathered pine in linear light: dark enough that a cream paper target stands out at the edge of vision. */
const PINE_EARLY = [0.2, 0.125, 0.066];
const PINE_LATE = [0.085, 0.048, 0.024];

/** Light on the wall at (nx, ny) in 0..1: two lamps above the frame, fading toward the floor and corners. */
export function rangeLight(nx: number, ny: number): number {
  const lamp = (cx: number) => {
    const spread = 0.17 + ny * 0.3;
    const d = (nx - cx) / spread;
    return Math.exp(-d * d) * (1.05 - ny * 0.5);
  };
  return 0.26 + 0.68 * Math.min(1, lamp(0.27) + lamp(0.73));
}

/** The timber wall, `w`×`h` RGBA. Deterministic. */
export function paintRangeWall(out: Uint8ClampedArray, w: number, h: number): void {
  for (let p = 0; p < PLANKS; p += 1) {
    const x0 = Math.round((p * w) / PLANKS);
    const pw = Math.round(((p + 1) * w) / PLANKS) - x0;
    const plank = new Uint8ClampedArray(pw * h * 4);
    const tint = 0.82 + hash01(p * 53 + 5) * 0.36;
    paintWood(plank, pw, h, {
      early: PINE_EARLY.map((c) => c * tint),
      late: PINE_LATE.map((c) => c * tint),
      lines: 46 + Math.round(hash01(p + 90) * 24),
      seed: 40 + p * 13,
      bevel: false,
      lit: false,
    });
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < pw; x += 1) {
        const i = (y * pw + x) * 4;
        const o = (y * w + x0 + x) * 4;
        // Seam: a dark gap on the left, a lit arris beside it.
        const seam = x < 2 ? 0.28 : x < 4 ? 1.22 : x > pw - 3 ? 0.7 : 1;
        const k = rangeLight((x0 + x) / w, y / h) * seam;
        out[o] = plank[i] * k * 1.04;
        out[o + 1] = plank[i + 1] * k;
        out[o + 2] = plank[i + 2] * k * 0.94;
        out[o + 3] = 255;
      }
    }
  }
}

const smooth = (edge: number, d: number, soft: number) => Math.max(0, Math.min(1, (edge - d) / soft + 0.5));

/** A round paper target filling a `d`×`d` RGBA buffer: cream stock, printed black bull, red ten. */
export function paintPaperTarget(out: Uint8ClampedArray, d: number): void {
  const c = d / 2;
  const px = 1 / c;
  for (let y = 0; y < d; y += 1) {
    for (let x = 0; x < d; x += 1) {
      const nx = (x + 0.5 - c) / c;
      const ny = (y + 0.5 - c) / c;
      const r = Math.hypot(nx, ny);
      const i = (y * d + x) * 4;
      const alpha = smooth(1 - px, r, px * 1.5);
      if (alpha <= 0) continue;
      const fibre = valueNoise2(x * 0.7, y * 0.7, 3) - 0.5;
      const wave = valueNoise2(nx * 2 + 9, ny * 2 + 9, 8) - 0.5;
      // Lamp from above; the sheet bows slightly, so its lower edge falls into shade.
      const light = 0.97 - ny * 0.1 + wave * 0.07 + fibre * 0.05 - Math.max(0, r - 0.9) * 0.9;
      const bull = smooth(0.56, r, px * 1.6);
      const ten = smooth(0.2, r, px * 1.6);
      const line = (at: number) => smooth(0.016 + px * 0.5, Math.abs(r - at), px * 1.2);
      const outer = line(0.78) * (1 - bull) * 0.55;
      const inner = line(0.38) * bull * (1 - ten) * 0.8;
      const mix = (paper: number, ink: number, red: number) => {
        let v = paper + (ink - paper) * Math.max(bull, outer);
        v += (paper - v) * inner;
        return (v + (red - v) * ten) * light;
      };
      out[i] = mix(250, 30, 208);
      out[i + 1] = mix(240, 28, 44);
      out[i + 2] = mix(217, 27, 32);
      out[i + 3] = alpha * 255;
    }
  }
}

function canvasOf(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  return ctx ? [cv, ctx] : null;
}

function drawHole(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, seed: number): void {
  const ragged = (radius: number, wobble: number, salt: number) => {
    ctx.beginPath();
    for (let k = 0; k < 14; k += 1) {
      const a = (k / 14) * Math.PI * 2;
      const rr = radius * (1 - wobble / 2 + hash01(seed * 97 + k * 7 + salt) * wobble);
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
  };
  // Raw, splintered wood around the hole, longer along the grain, then the hole and its lit lower lip.
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(0.8, 1.25);
  ctx.translate(-x, -y);
  ctx.fillStyle = 'rgba(196, 150, 96, 0.85)';
  ragged(r * 1.9, 0.9, 1);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(40, 22, 10, 0.75)';
  ragged(r * 1.25, 0.4, 2);
  ctx.fill();
  ctx.fillStyle = '#060403';
  ragged(r, 0.25, 3);
  ctx.fill();
  ctx.strokeStyle = 'rgba(236, 200, 148, 0.7)';
  ctx.lineWidth = Math.max(0.6, r * 0.22);
  ctx.beginPath();
  ctx.arc(x, y, r * 1.12, Math.PI * 0.2, Math.PI * 0.8);
  ctx.stroke();
}

const HOLE_VARIANTS = 6;
const HOLE_SPRITE = 64;
let wall: HTMLCanvasElement | null | undefined;
const targets = new Map<number, HTMLCanvasElement | null>();
const holes: (HTMLCanvasElement | null)[] = [];

/** The wall texture, painted once per page. Call it before play starts: the first call takes a moment. */
export function rangeWallCanvas(): HTMLCanvasElement | null {
  if (wall !== undefined) return wall;
  const made = canvasOf(WALL_W, WALL_H);
  if (!made) return (wall = null);
  const [cv, ctx] = made;
  const img = ctx.createImageData(WALL_W, WALL_H);
  paintRangeWall(img.data, WALL_W, WALL_H);
  ctx.putImageData(img, 0, 0);
  // Holes from earlier shooters, small and dull so that none reads as a target, and two rows of nails.
  ctx.globalAlpha = 0.45;
  for (let k = 0; k < 26; k += 1) {
    drawHole(ctx, WALL_W * (0.06 + hash01(k * 11 + 2) * 0.88), WALL_H * (0.1 + hash01(k * 17 + 4) * 0.8), 2.4, k + 50);
  }
  ctx.globalAlpha = 1;
  for (let p = 0; p < PLANKS; p += 1) {
    for (const ny of [0.06, 0.94]) {
      const x = ((p + 0.5) * WALL_W) / PLANKS;
      const y = ny * WALL_H;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.fillRect(x - 3, y - 1, 7, 6);
      ctx.fillStyle = 'rgb(118, 112, 104)';
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return (wall = cv);
}

function targetCanvas(diameterPx: number): HTMLCanvasElement | null {
  const d = Math.max(24, Math.min(512, Math.ceil(diameterPx / 8) * 8));
  if (!targets.has(d)) {
    const made = canvasOf(d, d);
    if (made) {
      const img = made[1].createImageData(d, d);
      paintPaperTarget(img.data, d);
      made[1].putImageData(img, 0, 0);
    }
    targets.set(d, made ? made[0] : null);
  }
  return targets.get(d) ?? null;
}

/** Draws the wall over the whole field, with a margin so that the recoil shake never shows an edge. */
export function drawRangeWall(ctx: CanvasRenderingContext2D, width: number, height: number, lightsOut: boolean): void {
  const cv = rangeWallCanvas();
  ctx.fillStyle = '#1b120b';
  ctx.fillRect(-16, -16, width + 32, height + 32);
  if (cv) {
    const k = Math.max((width + 32) / WALL_W, (height + 32) / WALL_H);
    ctx.drawImage(cv, (width - WALL_W * k) / 2, (height - WALL_H * k) / 2, WALL_W * k, WALL_H * k);
  }
  if (lightsOut) {
    ctx.fillStyle = 'rgba(3, 4, 8, 0.93)';
    ctx.fillRect(-16, -16, width + 32, height + 32);
  }
}

/** Draws one paper target of radius `r` with its shadow on the wall and the staple that holds it. */
export function drawPaperTarget(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, density = 2): void {
  const cv = targetCanvas(r * 2 * density);
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
  ctx.shadowBlur = r * 0.35 * density;
  ctx.shadowOffsetY = r * 0.2 * density;
  if (cv) {
    ctx.drawImage(cv, x - r, y - r, r * 2, r * 2);
  } else {
    ctx.fillStyle = '#f6ecd4';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = '#8d9096';
  ctx.fillRect(x - r * 0.13, y - r * 0.9, r * 0.26, Math.max(1, r * 0.06));
}

export interface BulletHole {
  /** Position in % of the field, like the targets, so a resize keeps holes in place. */
  x: number;
  y: number;
  seed: number;
}

/** Only the newest holes stay, so a long round neither slows down nor turns the wall black. */
export const MAX_HOLES = 40;

export function addBulletHole(list: BulletHole[], hole: BulletHole): BulletHole[] {
  return [...list, hole].slice(-MAX_HOLES);
}

export function drawBulletHoles(ctx: CanvasRenderingContext2D, list: BulletHole[], width: number, height: number): void {
  for (const h of list) {
    const v = Math.abs(h.seed) % HOLE_VARIANTS;
    if (holes[v] === undefined) {
      const made = canvasOf(HOLE_SPRITE, HOLE_SPRITE);
      if (made) drawHole(made[1], HOLE_SPRITE / 2, HOLE_SPRITE / 2, 11, v + 1);
      holes[v] = made ? made[0] : null;
    }
    const cv = holes[v];
    if (cv) ctx.drawImage(cv, (h.x / 100) * width - 11, (h.y / 100) * height - 11, 22, 22);
  }
}
