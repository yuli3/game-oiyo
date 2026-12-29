import { useEffect, useRef } from 'react';
import { paintFelt, paintInlayBoard, paintWood } from '../../lib/games/tabletop-real-art';

// ─── Real board backdrop (2026-12-28, "실사 느낌") ─────────────────────────────────────────────────────────────
// A canvas that fills its (relative) parent with a real-looking board: lit wood for janggi with its ink lines and
// palace diagonals, green baize with black lines and four dots for reversi, maple-and-walnut inlay for checkers.
// The game keeps its own buttons on top; this draws the board only. The texture is painted once per kind and
// pixel size and cached, so a resize only redraws the lines.

export type RealBoardKind = 'janggi' | 'reversi' | 'checkers';

const textureCache = new Map<string, HTMLCanvasElement>();

function texture(kind: RealBoardKind, w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  // Paint at a fixed, modest size and scale it: the grain is soft enough, and it keeps the first paint quick.
  const tw = w > 520 ? 768 : 448;
  const th = Math.round((tw * h) / Math.max(1, w));
  const key = `${kind}:${tw}x${th}`;
  const hit = textureCache.get(key);
  if (hit) return hit;
  const cv = document.createElement('canvas');
  cv.width = tw;
  cv.height = th;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(tw, th);
  if (kind === 'reversi') paintFelt(img.data, tw, th);
  else if (kind === 'checkers') paintInlayBoard(img.data, tw);
  else paintWood(img.data, tw, th, { seed: 11, lines: 46 });
  ctx.putImageData(img, 0, 0);
  textureCache.set(key, cv);
  return cv;
}

function drawLines(ctx: CanvasRenderingContext2D, kind: RealBoardKind, w: number, h: number): void {
  if (kind === 'checkers') return;
  if (kind === 'reversi') {
    // Black lines between the 8x8 squares and the four small dots of a real board.
    ctx.strokeStyle = 'rgba(6, 14, 8, 0.85)';
    ctx.lineWidth = Math.max(1, w * 0.004);
    ctx.beginPath();
    for (let i = 1; i < 8; i += 1) {
      ctx.moveTo((i * w) / 8, 0); ctx.lineTo((i * w) / 8, h);
      ctx.moveTo(0, (i * h) / 8); ctx.lineTo(w, (i * h) / 8);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(6, 14, 8, 0.9)';
    for (const [x, y] of [[2, 2], [6, 2], [2, 6], [6, 6]]) {
      ctx.beginPath();
      ctx.arc((x * w) / 8, (y * h) / 8, Math.max(2, w * 0.011), 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  // Janggi: 9 x 10 points at the cell centres, palace squares with their diagonals, in ink.
  const cw = w / 9;
  const ch = h / 10;
  const x = (c: number) => (c + 0.5) * cw;
  const y = (r: number) => (r + 0.5) * ch;
  ctx.strokeStyle = 'rgba(28, 16, 6, 0.82)';
  ctx.lineWidth = Math.max(1, w * 0.0035);
  ctx.beginPath();
  for (let r = 0; r < 10; r += 1) { ctx.moveTo(x(0), y(r)); ctx.lineTo(x(8), y(r)); }
  for (let c = 0; c < 9; c += 1) { ctx.moveTo(x(c), y(0)); ctx.lineTo(x(c), y(9)); }
  for (const top of [0, 7]) {
    ctx.moveTo(x(3), y(top)); ctx.lineTo(x(5), y(top + 2));
    ctx.moveTo(x(5), y(top)); ctx.lineTo(x(3), y(top + 2));
  }
  ctx.stroke();
  ctx.lineWidth = Math.max(1.5, w * 0.006);
  ctx.strokeRect(x(0), y(0), x(8) - x(0), y(9) - y(0));
}

export default function RealBoardBackdrop({ kind }: { kind: RealBoardKind }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    const box = canvas?.parentElement;
    if (!canvas || !box) return;
    const draw = () => {
      const w = box.clientWidth;
      const h = box.clientHeight;
      if (w <= 0 || h <= 0) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const tex = texture(kind, w, h);
      if (tex) ctx.drawImage(tex, 0, 0, w, h);
      drawLines(ctx, kind, w, h);
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(box);
    return () => ro.disconnect();
  }, [kind]);
  return <canvas ref={ref} aria-hidden="true" data-real-board={kind} className="pointer-events-none absolute inset-0 size-full" />;
}
