// Bakes key art (1200×630 WebP) for the forty-first batch (games 307–309) of originals (2026-11-30)
// (candy-mobile, fair-slice, stretch-bridge) from the games' own pixel art, plus a title strip.
//   npx tsx scripts/build-2026-11-30b-keyart.ts
// Outputs: public/games/<slug>-keyart.webp
import { STAR_ART, candyArt } from "../src/lib/games/candy-mobile-art";
import { CHERRY_ART, FOOD_COLORS, KNIFE_ART } from "../src/lib/games/fair-slice-art";
import { BISCUIT, HAMSTER_ART } from "../src/lib/games/stretch-bridge-art";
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



function thick(r: Raster, x0: number, y0: number, x1: number, y1: number, hex: string, w: number): void {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2);
  for (let k = 0; k <= n; k++) r.rect(x0 + ((x1 - x0) * k) / n - w / 2, y0 + ((y1 - y0) * k) / n - w / 2, w, w, hex);
}

async function mobile(): Promise<void> {
  const r = new Raster();
  r.rect(0, 0, W, H, "#e7f5ff");
  for (let y = 0; y < H; y += 40) for (let x = (y / 40) % 2 ? 0 : 40; x < W; x += 80) r.rect(x + 14, y + 14, 12, 12, "#d0ebff");
  r.rect(0, 540, W, 90, "#ffe8cc");
  r.rect(0, 540, W, 10, "#e8b36a");
  // a two-tier mobile: two candies on the left, a small stick with two more on the right
  thick(r, 600, 160, 600, 200, "#868e96", 3);
  r.sprite(STAR_ART, 600, 156, 6);
  thick(r, 380, 200, 820, 200, "#a0662a", 10);
  const hangCandy = (x: number, y: number, w: number) => {
    thick(r, x, y, x, y + 60, "#868e96", 3);
    r.sprite(candyArt(w), x, y + 80, 4 + w);
  };
  hangCandy(420, 200, 3);
  hangCandy(530, 200, 2);
  thick(r, 780, 200, 780, 330, "#868e96", 3);
  thick(r, 690, 330, 870, 330, "#a0662a", 8);
  hangCandy(710, 330, 2);
  hangCandy(850, 330, 2);
  await save("candy-mobile", r, titleSvg("사탕 모빌 · Candy Mobile", "Hang the candies and level every stick", 600, 70, "#1c7ed6"));
}

async function slice(): Promise<void> {
  const r = new Raster();
  r.rect(0, 0, W, H, "#fff5f5");
  for (let y = 0; y < H; y += 40) for (let x = (y / 40) % 2 ? 0 : 40; x < W; x += 80) r.rect(x, y, 40, 40, "#ffe3e3");
  r.rect(240, 150, 720, 440, "#d9a35a");
  for (let y = 160; y < 590; y += 30) r.rect(240, y, 720, 4, "#c98b3e");
  // a pizza cut in two halves drifting apart, and a cherry left whole
  const [fill, rim, speck] = FOOD_COLORS[1];
  for (const side of [-1, 1]) {
    for (let y = -150; y <= 150; y += 4) for (let x = -150; x <= 150; x += 4) {
      const d = Math.hypot(x, y);
      if (d > 150 || Math.sign(x || 1) !== side) continue;
      r.rect(600 + x + side * 16 - 2, 370 + y - 2, 4, 4, d > 134 ? rim : fill);
    }
  }
  for (const [x, y] of [[-80, -40], [70, 60], [-40, 90], [90, -70], [-100, 50], [40, -20]]) r.rect(600 + x + Math.sign(x) * 16 - 8, 370 + y - 8, 16, 16, speck);
  r.sprite(CHERRY_ART, 670, 300, 8);
  for (let y = 160; y < 580; y += 22) r.rect(598, y, 4, 12, "#212529");
  r.sprite(KNIFE_ART, 1020, 210, 10);
  await save("fair-slice", r, titleSvg("반반 자르기 · Fair Slice", "Exactly half: one straight swipe, a fair cut", 600, 80, "#c92a2a"));
}

async function bridge(): Promise<void> {
  const r = new Raster();
  for (let y = 0; y < H; y += 6) r.rect(0, y, W, 6, y < 400 ? "#ffd8a8" : "#ffe3e3");
  for (const [x, y] of [[140, 170], [760, 130], [960, 230]]) r.rect(x, y, 150, 22, "#fff4e6");
  const tower = (x: number, w: number) => {
    r.rect(x, 440, w, 190, BISCUIT.side);
    for (let y = 440; y < H; y += 34) r.rect(x, y, w, 24, BISCUIT.top);
    for (let y = 448; y < H; y += 34) for (let k = x + 8; k < x + w - 6; k += 16) r.rect(k, y, 6, 6, BISCUIT.line);
  };
  tower(150, 170);
  tower(690, 110);
  r.rect(735, 440, 20, 8, BISCUIT.perfect);
  // the breadstick laid across, the hamster halfway over
  r.rect(320, 432, 425, 10, BISCUIT.stick);
  for (let x = 330; x < 740; x += 24) r.rect(x, 432, 6, 10, BISCUIT.stickTip);
  r.sprite(HAMSTER_ART, 520, 405, 7);
  await save("stretch-bridge", r, titleSvg("쭉쭉 다리 · Stretch Bridge", "Hold, grow, let go: land the stick on the next tower", 600, 80, "#d9480f"));
}

await mobile();
await slice();
await bridge();
