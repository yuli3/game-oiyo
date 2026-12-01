// Bakes key art (1200×630 WebP) for fund-tycoon (game 314, 2026-12-01): a skyline that grows
// from a rooftop room to a tower, with the firm's income curve behind it.
//   npx tsx scripts/build-2026-12-01-fund-tycoon-keyart.ts
// Output: public/games/fund-tycoon-keyart.webp
import sharp from "sharp";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const W = 1200;
const H = 630;
const ground = 470;
const heights = [50, 80, 120, 170, 230, 300, 380];
const colors = ["#475569", "#64748b", "#60a5fa", "#34d399", "#fbbf24", "#a78bfa", "#f87171"];
let towers = "";
heights.forEach((h, i) => {
  const x = 90 + i * 150;
  const w = 110;
  towers += `<rect x="${x}" y="${ground - h}" width="${w}" height="${h}" rx="6" fill="${colors[i]}"/>`;
  for (let row = 0; row < Math.floor(h / 34); row++) {
    for (let col = 0; col < 3; col++) towers += `<rect x="${x + 14 + col * 30}" y="${ground - h + 14 + row * 34}" width="20" height="18" rx="3" fill="#0f172a" opacity="0.55"/>`;
  }
});
const curve = heights.map((h, i) => `${i === 0 ? "M" : "L"} ${145 + i * 150} ${ground - h - 40}`).join(" ");
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f172a"/><stop offset="1" stop-color="#1e293b"/></linearGradient></defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  ${towers}
  <path d="${curve}" stroke="#f8fafc" stroke-width="7" fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="2 16"/>
  <path d="M 1045 ${ground - 380 - 40} l 60 -30 l -14 62 z" fill="#f8fafc"/>
  <rect x="0" y="${ground}" width="${W}" height="${H - ground}" fill="#0b1220"/>
  <text x="60" y="${H - 58}" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="66" fill="#f8fafc">FUND TYCOON</text>
  <text x="62" y="${H - 22}" font-family="DejaVu Sans, sans-serif" font-size="26" fill="#94a3b8">idle game · 20 stages · play money only</text>
</svg>`;

await sharp(Buffer.from(svg)).webp({ quality: 82 }).toFile(join(root, "public/games/fund-tycoon-keyart.webp"));
console.log("wrote public/games/fund-tycoon-keyart.webp");
