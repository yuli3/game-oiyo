// Bakes key art (1200×630 WebP) for the forty-second batch (games 310–312) of originals (2026-11-30)
// (ten-pairs, petal-rings, cone-catch) from the games' own pixel art, plus a title strip.
//   npx tsx scripts/build-2026-11-30c-keyart.ts
// Outputs: public/games/<slug>-keyart.webp
import { DIGIT_INK, PENCIL_ART, TILE } from "../src/lib/games/ten-pairs-art";
import { BEE_ART, MIDDLE_ART, PETAL_COLORS } from "../src/lib/games/petal-rings-art";
import { CHILLI_ART, CONE_ART, SPOUT_ART, scoopArt } from "../src/lib/games/cone-catch-art";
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




function textSvg(items: Array<[string, number, number, string, number]>): Buffer {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">` + items.map(([t, x, y, fill, size]) => `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-family="sans-serif" font-size="${size}" font-weight="800" fill="${fill}">${t}</text>`).join("") + `</svg>`);
}

async function ten(): Promise<void> {
  const r = new Raster();
  r.rect(0, 0, W, H, "#f8f9fa");
  for (let x = 0; x < W; x += 30) r.rect(x, 0, 2, H, "#e7f5ff");
  for (let y = 0; y < H; y += 30) r.rect(0, y, W, 2, "#e7f5ff");
  // a 7 × 4 patch of the grid, a few pairs crossed out, one pair picked
  const digits = [3, 7, 5, 5, 2, 8, 1, 9, 4, 6, 6, 3, 2, 7, 1, 9, 8, 2, 4, 5, 5, 6, 4, 3, 7, 8, 2, 1];
  const gone = new Set([2, 3, 7, 15]);
  const pick = new Set([9, 10]);
  const cell = 76;
  const ox = 334;
  const oy = 160;
  const labels: Array<[string, number, number, string, number]> = [];
  digits.forEach((d, i) => {
    const x = ox + (i % 7) * cell;
    const y = oy + Math.floor(i / 7) * cell;
    r.rect(x + 4, y + 4, cell - 8, cell - 8, gone.has(i) ? TILE.gone : pick.has(i) ? TILE.pick : TILE.face);
    r.rect(x + 4, y + 4, cell - 8, 4, gone.has(i) ? TILE.goneInk : TILE.edge);
    r.rect(x + 4, y + cell - 8, cell - 8, 4, gone.has(i) ? TILE.goneInk : TILE.edge);
    labels.push([String(d), x + cell / 2, y + cell / 2 + 2, gone.has(i) ? TILE.goneInk : DIGIT_INK[d], 44]);
  });
  r.sprite(PENCIL_ART, 960, 520, 9);
  const title = titleSvg("10 짝꿍 · Ten Pairs", "Same or makes ten: cross them out and clear the grid", 600, 80, "#1971c2");
  await sharp(Buffer.from(r.data.buffer), { raw: { width: W, height: H, channels: 4 } })
    .composite([{ input: textSvg(labels) }, { input: title }])
    .webp({ quality: 90 })
    .toFile(join(root, "public/games/ten-pairs-keyart.webp"));
  console.log("ten-pairs");
}

async function petals(): Promise<void> {
  const r = new Raster();
  r.rect(0, 0, W, H, "#ebfbee");
  for (let y = 0; y < H; y += 36) for (let x = (y / 36) % 2 ? 0 : 36; x < W; x += 72) r.rect(x + 12, y + 12, 10, 10, "#d3f9d8");
  // four rings of eight petals, the outer one a petal out of line
  const cx = 600;
  const cy = 370;
  const pattern = [0, 1, 2, 3, 0, 2, 1, 3];
  for (let ring = 3; ring >= 0; ring--) {
    const r0 = 70 + ring * 50;
    const r1 = r0 + 46;
    const off = ring === 3 ? 0.5 : 0;
    for (let y = -r1; y <= r1; y += 4) for (let x = -r1; x <= r1; x += 4) {
      const d = Math.hypot(x, y);
      if (d < r0 || d > r1) continue;
      const a = (Math.atan2(y, x) + Math.PI / 2 + Math.PI * 2) % (Math.PI * 2);
      const k = a / (Math.PI / 4) - off;
      const idx = ((Math.floor(k + 0.5) % 8) + 8) % 8;
      const frac = Math.abs(k + 0.5 - Math.floor(k + 0.5) - 0.5);
      if (frac > 0.44) continue;
      r.rect(cx + x - 2, cy + y - 2, 4, 4, PETAL_COLORS[pattern[idx]]);
    }
  }
  r.sprite(MIDDLE_ART, cx, cy, 16);
  r.sprite(BEE_ART, 930, 180, 8);
  await save("petal-rings", r, titleSvg("꽃잎 맞추기 · Petal Rings", "Turn the rings till every line of petals matches", 600, 70, "#2b8a3e"));
}

async function cone(): Promise<void> {
  const r = new Raster();
  r.rect(0, 0, W, H, "#fff0f6");
  for (let x = 0; x < W; x += 60) r.rect(x, 0, 28, H, "#ffdeeb");
  r.rect(0, 0, W, 120, "#dee2e6");
  r.rect(0, 112, W, 10, "#adb5bd");
  for (let x = 120; x < W; x += 240) r.sprite(SPOUT_ART, x, 140, 6);
  r.rect(0, 560, W, 70, "#c08457");
  // three scoops stacked on the cone, two more on the way, and a chilli to dodge
  const cx = 600;
  for (let i = 0; i < 3; i++) r.sprite(scoopArt([0, 2, 3][i]), cx, 450 - i * 52, 9);
  r.sprite(CONE_ART, cx, 530, 9);
  r.sprite(scoopArt(4), 420, 250, 9);
  r.sprite(scoopArt(1), 780, 210, 9);
  r.sprite(CHILLI_ART, 900, 330, 9);
  await save("cone-catch", r, titleSvg("콘 받기 · Cone Catch", "Stack the order, scoop by scoop, and dodge the chillies", 600, 70, "#c2255c"));
}

await ten();
await petals();
await cone();
