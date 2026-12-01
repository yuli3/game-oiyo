// Bakes key art (1200×630 WebP) for market-lounge (game 315, 2026-12-01): four club tables
// under warm lamps, each with a small board, and a ten-step membership ladder on the right.
//   npx tsx scripts/build-2026-12-01-market-lounge-keyart.ts
// Output: public/games/market-lounge-keyart.webp
import sharp from "sharp";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const W = 1200;
const H = 630;
const tables = [
  { x: 150, color: "#34d399" },
  { x: 380, color: "#a78bfa" },
  { x: 610, color: "#fbbf24" },
  { x: 840, color: "#60a5fa" },
];
let scene = "";
for (const t of tables) {
  // lamp and its light cone
  scene += `<line x1="${t.x}" y1="0" x2="${t.x}" y2="96" stroke="#475569" stroke-width="4"/>`;
  scene += `<path d="M ${t.x - 34} 122 q 34 -44 68 0 z" fill="${t.color}"/>`;
  scene += `<path d="M ${t.x - 34} 122 L ${t.x - 110} 400 L ${t.x + 110} 400 L ${t.x + 34} 122 z" fill="${t.color}" opacity="0.09"/>`;
  // board with five rows
  scene += `<rect x="${t.x - 78}" y="190" width="156" height="150" rx="12" fill="#0f172a" stroke="${t.color}" stroke-width="3"/>`;
  for (let r = 0; r < 5; r++) {
    scene += `<circle cx="${t.x - 56}" cy="${216 + r * 25}" r="6" fill="${t.color}" opacity="${1 - r * 0.15}"/>`;
    scene += `<rect x="${t.x - 40}" y="${210 + r * 25}" width="${96 - r * 12}" height="12" rx="6" fill="#e2e8f0" opacity="${0.85 - r * 0.13}"/>`;
  }
  // table
  scene += `<ellipse cx="${t.x}" cy="408" rx="96" ry="20" fill="#7c2d12"/>`;
  scene += `<ellipse cx="${t.x}" cy="402" rx="96" ry="20" fill="#b45309"/>`;
  scene += `<rect x="${t.x - 8}" y="418" width="16" height="52" fill="#451a03"/>`;
}
let ladder = "";
for (let i = 0; i < 10; i++) {
  const w = 30 + i * 9;
  ladder += `<rect x="${1150 - w}" y="${440 - i * 36}" width="${w}" height="26" rx="6" fill="#fbbf24" opacity="${0.3 + i * 0.07}"/>`;
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c1917"/><stop offset="1" stop-color="#0f172a"/></linearGradient></defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  ${scene}
  ${ladder}
  <rect x="0" y="470" width="${W}" height="${H - 470}" fill="#0b1220"/>
  <text x="60" y="${H - 58}" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="66" fill="#f8fafc">MARKET LOUNGE</text>
  <text x="62" y="${H - 22}" font-family="DejaVu Sans, sans-serif" font-size="26" fill="#94a3b8">four games · ten tiers · play money only</text>
</svg>`;

await sharp(Buffer.from(svg)).webp({ quality: 82 }).toFile(join(root, "public/games/market-lounge-keyart.webp"));
console.log("wrote public/games/market-lounge-keyart.webp");
