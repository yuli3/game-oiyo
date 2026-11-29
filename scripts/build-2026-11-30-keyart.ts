// Bakes key art (1200×630 WebP) for the fortieth batch (games 304–306) of originals (2026-11-30)
// (lawn-glide, fizz-fill, cog-clock) from the games' own pixel art, plus a title strip.
//   npx tsx scripts/build-2026-11-30-keyart.ts
// Outputs: public/games/<slug>-keyart.webp
import { BED_ART, GRASS, HEDGE_ART, MOWER_ART } from "../src/lib/games/lawn-glide-art";
import { BUBBLE_ART, STRAW_ART, TAP_ART } from "../src/lib/games/fizz-fill-art";
import { BOLT_ART, GEAR_COLORS, HAND_ART, KEY_ART } from "../src/lib/games/cog-clock-art";
import { DRINKS } from "../src/lib/games/fizz-fill";
import sharp from "sharp";
import { join } from "node:path";
import { parseHex, spritePixels, type PixelArt } from "../src/lib/games/pixel-kit";

const root = join(import.meta.dirname, "..");
const W = 1200;
const H = 630;

class Raster {
  data = new Uint8ClampedArray(W * H * 4);
  put(x: number, y: number, hex: string, alpha = 1): void {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const c = parseHex(hex);
    const i = (y * W + x) * 4;
    const a = (c.a / 255) * alpha;
    this.data[i] = this.data[i] * (1 - a) + c.r * a;
    this.data[i + 1] = this.data[i + 1] * (1 - a) + c.g * a;
    this.data[i + 2] = this.data[i + 2] * (1 - a) + c.b * a;
    this.data[i + 3] = 255;
  }
  rect(x: number, y: number, w: number, h: number, hex: string, alpha = 1): void {
    x = Math.round(x);
    y = Math.round(y);
    w = Math.round(w);
    h = Math.round(h);
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) this.put(xx, yy, hex, alpha);
  }
  sprite(art: PixelArt, cx: number, cy: number, scale: number, flip = false): void {
    const { width, height, data } = spritePixels(art);
    const x0 = Math.round(cx - (width * scale) / 2);
    const y0 = Math.round(cy - (height * scale) / 2);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const sx = flip ? width - 1 - x : x;
      const j = (y * width + sx) * 4;
      if (!data[j + 3]) continue;
      const hex = `#${[data[j], data[j + 1], data[j + 2]].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
      this.rect(x0 + x * scale, y0 + y * scale, scale, scale, hex);
    }
  }
  line(x0: number, y0: number, x1: number, y1: number, hex: string, size: number): void {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / size);
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const x = Math.round((x0 + (x1 - x0) * t) / size) * size;
      const y = Math.round((y0 + (y1 - y0) * t) / size) * size;
      this.rect(x, y, size, size, hex);
    }
  }
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
function titleSvg(main: string, sub: string, x: number, y: number, fill: string, anchor = "middle"): Buffer {
  const size = Math.min(76, Math.floor(1700 / Math.max(10, main.length)));
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">` +
      `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="sans-serif" font-size="${size}" font-weight="800" fill="${fill}" stroke="rgba(0,0,0,.45)" stroke-width="4" paint-order="stroke">${esc(main)}</text>` +
      `<text x="${x}" y="${y + 52}" text-anchor="${anchor}" font-family="sans-serif" font-size="30" font-weight="700" fill="${fill}" stroke="rgba(0,0,0,.35)" stroke-width="3" paint-order="stroke">${esc(sub)}</text>` +
      `</svg>`,
  );
}

async function save(slug: string, r: Raster, overlay: Buffer): Promise<void> {
  await sharp(Buffer.from(r.data.buffer), { raw: { width: W, height: H, channels: 4 } })
    .composite([{ input: overlay }])
    .webp({ quality: 90 })
    .toFile(join(root, `public/games/${slug}-keyart.webp`));
  console.log(slug);
}




function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const disc = (r: Raster, cx: number, cy: number, rad: number, hex: string) => {
  for (let y = -rad; y <= rad; y += 4) for (let x = -rad; x <= rad; x += 4) if (Math.hypot(x, y) <= rad) r.rect(cx + x - 2, cy + y - 2, 4, 4, hex);
};


async function lawn(): Promise<void> {
  const r = new Raster();
  r.rect(0, 0, W, H, "#2b8a3e");
  // a 9 × 5 lawn half mowed in stripes, hedges around, the mower gliding along a row
  const cell = 64;
  const ox = 312;
  const oy = 150;
  const walls = new Set([4, 13, 20, 29, 33, 40]);
  for (let i = 0; i < 45; i++) {
    const x = ox + (i % 9) * cell;
    const y = oy + Math.floor(i / 9) * cell;
    if (walls.has(i)) {
      r.sprite(i % 2 ? BED_ART : HEDGE_ART, x + cell / 2, y + cell / 2, 8);
      continue;
    }
    const cut = i < 18 || (i >= 27 && i < 31);
    r.rect(x, y, cell, cell, cut ? (Math.floor(i / 9) % 2 ? GRASS.cut : GRASS.cutStripe) : (i % 2 ? GRASS.tall : GRASS.tallDark));
    if (!cut) for (let k = 0; k < 4; k++) r.rect(x + 8 + ((k * 13 + i * 5) % 44), y + 10 + ((k * 9) % 36), 4, 10, "#40c057");
  }
  r.sprite(MOWER_ART, ox + 4 * cell - 8, oy + 3 * cell + cell / 2, 7);
  for (let k = 0; k < 6; k++) r.rect(ox + 3 * cell - 30 - k * 22, oy + 3 * cell + 24 + ((k * 7) % 14), 8, 4, "#d3f9d8");
  await save("lawn-glide", r, titleSvg("잔디 미끄럼 · Lawn Glide", "One push and it's off: mow the whole lawn in stripes", 600, 80, "#fff"));
}

async function fizz(): Promise<void> {
  const r = new Raster();
  r.rect(0, 0, W, H, "#fff4e6");
  for (let y = 0; y < 470; y += 30) for (let x = (y / 30) % 2 ? 0 : 30; x < W; x += 60) r.rect(x, y, 30, 30, "#ffe8cc");
  r.rect(0, 470, W, 160, "#c08457");
  r.rect(0, 470, W, 10, "#a9673f");
  // three glasses: one served with a straw, one being poured with foam on top, one waiting
  const glass = (gx: number, d: number, level: number, foam: number, line: number) => {
    r.rect(gx, 230, 150, 240, "#e7f5ff", 0.6);
    r.rect(gx + 8, 470 - level * 240, 134, level * 240, DRINKS[d].liquid);
    r.rect(gx + 8, 470 - (level + foam) * 240, 134, foam * 240, DRINKS[d].foam);
    r.rect(gx - 12, 470 - line * 240 - 3, 174, 6, "#e8590c");
    r.rect(gx, 230, 6, 240, "#868e96");
    r.rect(gx + 144, 230, 6, 240, "#868e96");
    r.rect(gx, 464, 150, 6, "#868e96");
    for (let k = 0; k < 5; k++) if (level > 0.1) r.sprite(BUBBLE_ART, gx + 25 + ((k * 31) % 100), 470 - ((k * 0.17 + 0.1) % 1) * level * 240, 3);
  };
  glass(250, 2, 0.74, 0, 0.74);
  r.sprite(STRAW_ART, 370, 215, 6);
  glass(525, 1, 0.5, 0.22, 0.78);
  glass(800, 0, 0, 0, 0.62);
  r.sprite(TAP_ART, 600, 178, 9);
  r.rect(596, 220, 10, 470 - 0.72 * 240 - 220, DRINKS[1].liquid);
  await save("fizz-fill", r, titleSvg("탄산 가득 · Fizz Fill", "Stop just before the foam spills, right on the line", 600, 70, "#d9480f"));
}

function gear(r: Raster, cx: number, cy: number, rad: number, hex: string, phase: number): void {
  for (let y = -rad; y <= rad; y += 4) for (let x = -rad; x <= rad; x += 4) {
    const d = Math.hypot(x, y);
    const a = Math.atan2(y, x) + phase;
    const tooth = Math.cos(a * 10) > 0.2 ? rad : rad * 0.8;
    if (d <= tooth && d > rad * 0.26) r.rect(cx + x - 2, cy + y - 2, 4, 4, hex);
  }
  for (let y = -rad; y <= rad; y += 4) for (let x = -rad; x <= rad; x += 4) if (Math.hypot(x, y) <= rad * 0.26) r.rect(cx + x - 2, cy + y - 2, 4, 4, "#3b2414");
}

async function cog(): Promise<void> {
  const r = new Raster();
  r.rect(0, 0, W, H, "#7c4a2d");
  for (let y = 0; y < H; y += 24) r.rect(0, y, W, 9, "#8d5a3b");
  // a train of gears on hex pegs from the spring to two hands
  const cell = 92;
  const row = cell * 0.866;
  const at = (x: number, y: number): [number, number] => [250 + (x + (y % 2 ? 0.5 : 0)) * cell, 190 + y * row];
  for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) disc(r, ...at(x, y), 6, "#5c3a24");
  const train: Array<[number, number, string]> = [[0, 1, GEAR_COLORS.spring], [1, 1, GEAR_COLORS.brass], [2, 1, GEAR_COLORS.brass], [3, 1, GEAR_COLORS.brass], [4, 0, GEAR_COLORS.hand], [4, 2, GEAR_COLORS.brass], [4, 3, GEAR_COLORS.hand], [6, 2, GEAR_COLORS.fixed]];
  train.forEach(([x, y, c], k) => gear(r, ...at(x, y), 48, c, k * 0.3));
  r.sprite(KEY_ART, ...at(0, 1), 6);
  r.sprite(HAND_ART, ...at(4, 3), 6);
  r.sprite(HAND_ART, ...at(4, 0), 6);
  r.sprite(BOLT_ART, ...at(6, 2), 6);
  await save("cog-clock", r, titleSvg("톱니 시계 · Cog Clock", "A few gears and the stopped clock ticks again", 600, 80, "#ffd43b"));
}

await lawn();
await fizz();
await cog();
