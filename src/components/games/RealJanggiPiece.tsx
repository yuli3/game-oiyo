import { useEffect, useRef } from 'react';
import { hash01, paintWood } from '../../lib/games/tabletop-real-art';

// ─── Real janggi piece (2026-12-28, "실사 느낌") ──────────────────────────────────────────────────────────────
// An octagonal wooden piece with a bevelled rim and its character cut into the face: red for Han, green for Cho.
// As in a real set the general is the largest and the guards and soldiers the smallest. Drawn once per canvas size.

export type JanggiPieceRank = 'king' | 'major' | 'minor';

const SCALE: Record<JanggiPieceRank, number> = { king: 0.97, major: 0.87, minor: 0.74 };
const INK = { han: '#a3160f', cho: '#0b5a3a' } as const;
const WOOD_PX = 128;
let wood: HTMLCanvasElement | null = null;

function woodTexture(): HTMLCanvasElement | null {
  if (wood) return wood;
  const cv = document.createElement('canvas');
  cv.width = WOOD_PX;
  cv.height = WOOD_PX;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(WOOD_PX, WOOD_PX);
  // Pale birch, lighter than the board so the pieces stand out.
  paintWood(img.data, WOOD_PX, WOOD_PX, { early: [0.84, 0.63, 0.36], late: [0.63, 0.41, 0.19], lines: 12, seed: 23, bevel: false, lit: false });
  ctx.putImageData(img, 0, 0);
  wood = cv;
  return cv;
}

function octagon(cx: number, cy: number, r: number): [number, number][] {
  return Array.from({ length: 8 }, (_, i) => {
    const a = Math.PI / 8 + (i * Math.PI) / 4;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });
}

function trace(ctx: CanvasRenderingContext2D, pts: readonly (readonly [number, number])[]): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

function drawPiece(ctx: CanvasRenderingContext2D, n: number, glyph: string, side: 'cho' | 'han', rank: JanggiPieceRank): void {
  const r = (n / 2) * SCALE[rank] * 0.96;
  const cx = n / 2;
  const cy = n / 2 - n * 0.015;
  const thick = n * 0.055;
  const outer = octagon(cx, cy, r);
  const inner = octagon(cx, cy, r * 0.84);
  // Side wall below the face, with its shadow on the board.
  ctx.save();
  ctx.shadowColor = 'rgba(24, 12, 2, 0.55)';
  ctx.shadowBlur = n * 0.05;
  ctx.shadowOffsetX = n * 0.02;
  ctx.shadowOffsetY = n * 0.025;
  ctx.fillStyle = '#80552a';
  trace(ctx, octagon(cx, cy + thick, r));
  ctx.fill();
  ctx.restore();
  ctx.save();
  trace(ctx, outer);
  ctx.clip();
  const tex = woodTexture();
  if (tex) {
    // Each piece is cut from its own bit of the plank.
    const shift = hash01(glyph.charCodeAt(0) + (side === 'han' ? 7 : 0)) * WOOD_PX * 0.3;
    ctx.drawImage(tex, shift, shift, WOOD_PX * 0.7, WOOD_PX * 0.7, 0, 0, n, n);
  }
  // Bevel: each of the eight sides catches the top-left window light by its own angle.
  for (let i = 0; i < 8; i += 1) {
    const j = (i + 1) % 8;
    const a = (i + 1) * (Math.PI / 4);
    const lit = -Math.cos(a) * 0.65 - Math.sin(a) * 0.76;
    ctx.fillStyle = lit > 0 ? `rgba(255, 246, 220, ${lit * 0.5})` : `rgba(62, 30, 6, ${-lit * 0.45})`;
    trace(ctx, [outer[i], outer[j], inner[j], inner[i]]);
    ctx.fill();
  }
  ctx.restore();
  // The cut character: a light lower-right lip, then the painted groove.
  ctx.font = `700 ${Math.round(r * 1.12)}px "Gowun Batang", "Noto Serif KR", "Noto Serif CJK KR", "Apple SD Gothic Neo", Batang, serif`; // oiyo-theme-ok: 말 글씨
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const m = ctx.measureText(glyph);
  const ty = cy + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  const lip = Math.max(0.75, n * 0.012);
  ctx.fillStyle = 'rgba(255, 246, 222, 0.85)';
  ctx.fillText(glyph, cx + lip, ty + lip);
  ctx.fillStyle = INK[side];
  ctx.fillText(glyph, cx, ty);
}

export default function RealJanggiPiece({ glyph, side, rank }: { glyph: string; side: 'cho' | 'han'; rank: JanggiPieceRank }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const draw = () => {
      const size = canvas.clientWidth;
      const ctx = canvas.getContext('2d');
      if (size <= 0 || !ctx) return;
      const n = Math.round(size * Math.min(3, window.devicePixelRatio || 1));
      canvas.width = n;
      canvas.height = n;
      drawPiece(ctx, n, glyph, side, rank);
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [glyph, side, rank]);
  return <canvas ref={ref} aria-hidden="true" data-real-janggi-piece={`${side}-${rank}`} className="pointer-events-none absolute inset-0 size-full" />;
}
