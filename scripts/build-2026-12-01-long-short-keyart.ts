// Bakes key art (1200×630 WebP) for long-short-arena (game 310, 2026-12-01) from the game's own
// simulated market: the coin roller-coaster stage, drawn as candles, with a title strip.
//   npx tsx scripts/build-2026-12-01-long-short-keyart.ts
// Output: public/games/long-short-arena-keyart.webp
import sharp from "sharp";
import { join } from "node:path";
import { HISTORY, LS_STAGES, TICKS, buildMarket } from "../src/lib/games/long-short";

const root = join(import.meta.dirname, "..");
const W = 1200;
const H = 630;
const market = buildMarket(LS_STAGES[3].scenario);
const candles = market.candles.coin.slice(HISTORY - 8, HISTORY + TICKS - 10);
const lo = Math.min(...candles.map((c) => c.l));
const hi = Math.max(...candles.map((c) => c.h));
const top = 70;
const bottom = 470;
const left = 60;
const right = W - 60;
const step = (right - left) / candles.length;
const y = (v: number) => bottom - ((v - lo) / (hi - lo)) * (bottom - top);

const UP = "#ef4444";
const DOWN = "#3b82f6";
let body = "";
for (let i = 1; i < 6; i++) body += `<line x1="${left}" x2="${right}" y1="${top + ((bottom - top) * i) / 6}" y2="${top + ((bottom - top) * i) / 6}" stroke="#1f2a37" stroke-width="2"/>`;
candles.forEach((c, i) => {
  const x = left + i * step + step / 2;
  const color = c.c >= c.o ? UP : DOWN;
  const bt = y(Math.max(c.o, c.c));
  const bh = Math.max(3, Math.abs(y(c.o) - y(c.c)));
  body += `<line x1="${x}" x2="${x}" y1="${y(c.h)}" y2="${y(c.l)}" stroke="${color}" stroke-width="3"/>`;
  body += `<rect x="${x - step * 0.32}" y="${bt}" width="${step * 0.64}" height="${bh}" rx="2" fill="${color}"/>`;
});
// the long entry and the liquidation line, as the game draws them
const entry = candles[10].c;
body += `<line x1="${left}" x2="${right}" y1="${y(entry)}" y2="${y(entry)}" stroke="#a78bfa" stroke-width="3" stroke-dasharray="14 10"/>`;
const arrow = (x: number, yy: number, up: boolean, color: string) =>
  `<path d="M ${x} ${yy} l 46 ${up ? 52 : -52} h -26 v ${up ? 60 : -60} h -40 v ${up ? -60 : 60} h -26 z" fill="${color}" stroke="#0b1220" stroke-width="6"/>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f172a"/><stop offset="1" stop-color="#111827"/></linearGradient></defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  ${body}
  ${arrow(1020, 110, true, UP)}
  ${arrow(1120, 250, false, DOWN)}
  <rect x="0" y="${H - 130}" width="${W}" height="130" fill="#0b1220" opacity="0.92"/>
  <text x="60" y="${H - 58}" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="66" fill="#f8fafc">LONG SHORT ARENA</text>
  <text x="62" y="${H - 22}" font-family="DejaVu Sans, sans-serif" font-size="26" fill="#94a3b8">play money · daily ranked market · 10 stages</text>
</svg>`;

await sharp(Buffer.from(svg)).webp({ quality: 82 }).toFile(join(root, "public/games/long-short-arena-keyart.webp"));
console.log("wrote public/games/long-short-arena-keyart.webp");
