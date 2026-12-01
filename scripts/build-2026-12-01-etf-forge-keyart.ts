// Bakes key art (1200×630 WebP) for etf-forge (game 313, 2026-12-01): an allocation donut next
// to the value curve of a mission run, drawn from the game's own simulated market.
//   npx tsx scripts/build-2026-12-01-etf-forge-keyart.ts
// Output: public/games/etf-forge-keyart.webp
import sharp from "sharp";
import { join } from "node:path";
import { EQUAL_INDEX, ETF_ASSET_IDS, ETF_MISSIONS, backtest, missionSeries } from "../src/lib/games/etf-forge";

const root = join(import.meta.dirname, "..");
const W = 1200;
const H = 630;
const slices = [30, 25, 20, 15, 10];
const colors = ["#a78bfa", "#34d399", "#fbbf24", "#60a5fa", "#f87171"];
const cx = 250;
const cy = 250;
const R = 170;
let donut = "";
let angle = -Math.PI / 2;
slices.forEach((share, i) => {
  const next = angle + (share / 100) * Math.PI * 2;
  const p = (a: number, r: number) => `${cx + Math.cos(a) * r} ${cy + Math.sin(a) * r}`;
  donut += `<path d="M ${p(angle, R)} A ${R} ${R} 0 ${share > 50 ? 1 : 0} 1 ${p(next, R)} L ${p(next, 92)} A 92 92 0 ${share > 50 ? 1 : 0} 0 ${p(angle, 92)} Z" fill="${colors[i]}" stroke="#0f172a" stroke-width="6"/>`;
  angle = next;
});

const mission = ETF_MISSIONS[4];
const series = missionSeries(mission);
const mix = ETF_ASSET_IDS.map((id) => ({ chip: 30, ev: 30, game: 20, coin: 20 } as Record<string, number>)[id] ?? 0);
const mine = backtest(mix, series).curve;
const index = backtest(EQUAL_INDEX, series).curve;
const lo = Math.min(...mine, ...index) - 0.01;
const hi = Math.max(...mine, ...index) + 0.01;
const left = 500;
const right = W - 70;
const top = 80;
const bottom = 430;
const line = (values: number[]) => values.map((v, i) => `${i === 0 ? "M" : "L"} ${left + (i / (values.length - 1)) * (right - left)} ${bottom - ((v - lo) / (hi - lo)) * (bottom - top)}`).join(" ");
let grid = "";
for (let i = 0; i <= 5; i++) grid += `<line x1="${left}" x2="${right}" y1="${top + ((bottom - top) * i) / 5}" y2="${top + ((bottom - top) * i) / 5}" stroke="#1f2a37" stroke-width="2"/>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f172a"/><stop offset="1" stop-color="#111827"/></linearGradient></defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  ${donut}
  <text x="${cx}" y="${cy + 18}" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="52" fill="#f8fafc">ETF</text>
  ${grid}
  <path d="${line(index)}" stroke="#64748b" stroke-width="5" fill="none" stroke-linejoin="round"/>
  <path d="${line(mine)}" stroke="#a78bfa" stroke-width="9" fill="none" stroke-linejoin="round" stroke-linecap="round"/>
  <rect x="0" y="${H - 130}" width="${W}" height="130" fill="#0b1220" opacity="0.92"/>
  <text x="60" y="${H - 58}" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="66" fill="#f8fafc">ETF FORGE</text>
  <text x="62" y="${H - 22}" font-family="DejaVu Sans, sans-serif" font-size="26" fill="#94a3b8">build a virtual ETF · 10 missions · weekly league · no prizes</text>
</svg>`;

await sharp(Buffer.from(svg)).webp({ quality: 82 }).toFile(join(root, "public/games/etf-forge-keyart.webp"));
console.log("wrote public/games/etf-forge-keyart.webp");
