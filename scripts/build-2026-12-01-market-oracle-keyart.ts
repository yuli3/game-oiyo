// Bakes key art (1200×630 WebP) for market-oracle (game 312, 2026-12-01): a pre-market chart
// that stops at "today", then a hidden tomorrow with an up and a down call.
//   npx tsx scripts/build-2026-12-01-market-oracle-keyart.ts
// Output: public/games/market-oracle-keyart.webp
import sharp from "sharp";
import { join } from "node:path";
import { HISTORY, LS_STAGES, buildMarket } from "../src/lib/games/long-short";

const root = join(import.meta.dirname, "..");
const W = 1200;
const H = 630;
const candles = buildMarket(LS_STAGES[1].scenario).candles.chip.slice(0, HISTORY);
const lo = Math.min(...candles.map((c) => c.l));
const hi = Math.max(...candles.map((c) => c.h));
const top = 80;
const bottom = 450;
const left = 60;
const split = 760;
const step = (split - left) / candles.length;
const y = (v: number) => bottom - ((v - lo) / (hi - lo)) * (bottom - top);
const UP = "#ef4444";
const DOWN = "#3b82f6";
let body = "";
for (let i = 1; i < 6; i++) body += `<line x1="${left}" x2="${W - 60}" y1="${top + ((bottom - top) * i) / 6}" y2="${top + ((bottom - top) * i) / 6}" stroke="#1f2a37" stroke-width="2"/>`;
candles.forEach((c, i) => {
  const x = left + i * step + step / 2;
  const color = c.c >= c.o ? UP : DOWN;
  body += `<line x1="${x}" x2="${x}" y1="${y(c.h)}" y2="${y(c.l)}" stroke="${color}" stroke-width="3"/>`;
  body += `<rect x="${x - step * 0.32}" y="${y(Math.max(c.o, c.c))}" width="${step * 0.64}" height="${Math.max(3, Math.abs(y(c.o) - y(c.c)))}" rx="2" fill="${color}"/>`;
});
const lastY = y(candles[candles.length - 1].c);
const arrow = (x: number, yy: number, up: boolean, color: string) =>
  `<path d="M ${x} ${yy} l 46 ${up ? 52 : -52} h -26 v ${up ? 60 : -60} h -40 v ${up ? -60 : 60} h -26 z" fill="${color}" stroke="#0b1220" stroke-width="6"/>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f172a"/><stop offset="1" stop-color="#111827"/></linearGradient></defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  ${body}
  <rect x="${split}" y="${top - 20}" width="${W - 60 - split}" height="${bottom - top + 40}" rx="18" fill="#1e1b4b" opacity="0.75" stroke="#a78bfa" stroke-width="3" stroke-dasharray="14 10"/>
  <path d="M ${split} ${lastY} L ${W - 80} ${top + 20}" stroke="${UP}" stroke-width="5" stroke-dasharray="6 12" fill="none"/>
  <path d="M ${split} ${lastY} L ${W - 80} ${bottom - 20}" stroke="${DOWN}" stroke-width="5" stroke-dasharray="6 12" fill="none"/>
  <text x="${(split + W - 60) / 2}" y="${(top + bottom) / 2 + 60}" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="170" fill="#c4b5fd">?</text>
  ${arrow(840, 90, true, UP)}
  ${arrow(1070, 440, false, DOWN)}
  <rect x="0" y="${H - 130}" width="${W}" height="130" fill="#0b1220" opacity="0.92"/>
  <text x="60" y="${H - 58}" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="66" fill="#f8fafc">MARKET ORACLE</text>
  <text x="62" y="${H - 22}" font-family="DejaVu Sans, sans-serif" font-size="26" fill="#94a3b8">call tomorrow's simulated market · weekly season · no prizes</text>
</svg>`;

await sharp(Buffer.from(svg)).webp({ quality: 82 }).toFile(join(root, "public/games/market-oracle-keyart.webp"));
console.log("wrote public/games/market-oracle-keyart.webp");
