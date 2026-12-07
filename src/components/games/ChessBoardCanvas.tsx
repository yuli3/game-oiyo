import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ChessMove } from '../../lib/games/ai/chess';
import { CHESS_SPRITES } from '../../lib/games/sprites';
import { JUICE, createHitstop, createShake } from '../../lib/games/juice';
import { castleRookDelta } from '../../lib/games/piece-tween';
import {
  CHESS_CAPTURE_MS, CHESS_SLIDE_MS, chessFrameLabels, chessFramePx, chessSlide, chessSquareOrigin,
} from '../../lib/games/chess-board-geometry';

// ─── Chess board on a 2D canvas (2026-12-07, indie bar) ────────────────────────────────────────────────────────────
// Art direction "club room at night": a thin dark walnut frame, coordinates cut into the edge squares, maple and walnut squares with a faint
// grain, carved pieces that cast a soft shadow on the board. It draws and gives feedback only; the rules stay in
// lib/games/ai/chess.ts and ChessBoard.tsx, which lays its role="grid" of transparent buttons over this canvas for
// pointer, keyboard and screen-reader play.
// Feel: a picked-up piece lifts; a move slides; a capture knocks the taken piece off with a spray of wood chips and a
// small shake; check lights the king's square red; mate freezes a beat and shakes hard. Reduced motion keeps the
// colours and drops every movement. The still picture (squares, marks, pieces) lives on an offscreen canvas redrawn
// only when the position changes; the frame loop runs only while something moves.

export interface ChessBoardCanvasProps {
  board: readonly (readonly (string | null)[])[];
  flipped: boolean;
  selected: readonly [number, number] | null;
  targets: readonly { r: number; c: number; capture: boolean }[];
  lastMove: ChessMove | null;
  /** Number of moves played; a step of one plays the last move's slide. */
  moveSerial: number;
  /** The piece the last move took and where it stood, for the knock-off effect. */
  capture: { piece: string; at: readonly [number, number] } | null;
  checkKing: readonly [number, number] | null;
  mate: boolean;
  reducedMotion: boolean;
  /** The button grid and any dialogs, laid over the board. */
  children: ReactNode;
}

const C = {
  frame: 0x3b2618,
  frameLight: 0x5c3d26,
  light: 0xf0d9b5,
  dark: 0xb58863,
  grainLight: 0xc9a77c,
  grainDark: 0x8a5f3c,
  last: 0xf6c445,
  pick: 0xfde68a,
  pickEdge: 0xd4a017,
  dot: 0x2b1a10,
  check: 0xef4444,
  chips: [0xd9b26f, 0x8b5a2b, 0xf0d9b5],
  spark: 0xfbbf24,
};
const FONT = 'Inter, system-ui, sans-serif';
const css = (color: number) => `#${color.toString(16).padStart(6, '0')}`;

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: number }
interface Slide { piece: string; from: readonly [number, number]; to: readonly [number, number]; start: number }

function grain(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

const imageCache = new Map<string, HTMLImageElement>();
function sprite(piece: string, onLoad: () => void): HTMLImageElement | null {
  const src = CHESS_SPRITES[piece];
  if (!src) return null;
  let img = imageCache.get(src);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = src;
    imageCache.set(src, img);
  }
  if (img.complete && img.naturalWidth > 0) return img;
  img.addEventListener('load', onLoad, { once: true });
  return null;
}

export default function ChessBoardCanvas(props: ChessBoardCanvasProps) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const [size, setSize] = useState(0);
  const engine = useRef<{ redraw: () => void; onMove: (prev: number) => void; wake: () => void } | null>(null);
  const lastSerial = useRef(props.moveSerial);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const measure = () => setSize(Math.round(box.clientWidth));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || size <= 0) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    // matches the button grid's inset-0.5 / sm:inset-2
    const FRAME = chessFramePx(window.matchMedia('(min-width: 640px)').matches);
    view.width = Math.round(size * dpr);
    view.height = Math.round(size * dpr);
    const vctx = view.getContext('2d');
    const still = document.createElement('canvas');
    still.width = view.width;
    still.height = view.height;
    const sctx = still.getContext('2d');
    if (!vctx || !sctx) return;
    const reduced = () => propsRef.current.reducedMotion;
    const shake = createShake({ reducedMotion: reduced });
    const hitstop = createHitstop({ reducedMotion: reduced });
    let slides: Slide[] = [];
    let knock: { piece: string; at: readonly [number, number]; start: number } | null = null;
    let particles: Particle[] = [];
    let checkPulse = 0;
    let clock = 0;
    let raf = 0;
    let lastFrame = 0;
    let idle = 0;
    let disposed = false;

    const square = (r: number, c: number) => chessSquareOrigin(r, c, size, propsRef.current.flipped, FRAME);

    const drawPiece = (ctx: CanvasRenderingContext2D, piece: string, x: number, y: number, cell: number, lift = 0, alpha = 1, scale = 1) => {
      const img = sprite(piece, () => { if (!disposed) { redraw(); wake(); } });
      ctx.globalAlpha = 0.22 * alpha * (1 - lift * 2);
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.ellipse(x + cell / 2, y + cell * 0.86, cell * (0.3 + lift), cell * (0.08 + lift / 3), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = alpha;
      if (img) {
        const s = cell * 0.86 * scale;
        ctx.drawImage(img, x + (cell - s) / 2, y + (cell - s) / 2 - cell * (0.03 + lift), s, s);
      }
      ctx.globalAlpha = 1;
    };

    const redraw = () => {
      const p = propsRef.current;
      const ctx = sctx;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      // frame
      ctx.fillStyle = css(C.frame);
      ctx.beginPath();
      ctx.roundRect(0, 0, size, size, 10);
      ctx.fill();
      ctx.strokeStyle = css(C.frameLight);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(FRAME - 2, FRAME - 2, size - FRAME * 2 + 4, size - FRAME * 2 + 4);
      const cell = (size - FRAME * 2) / 8;
      // squares with a faint grain
      for (let r = 0; r < 8; r += 1) {
        for (let c = 0; c < 8; c += 1) {
          const { x, y } = square(r, c);
          const dark = (r + c) % 2 === 1;
          ctx.fillStyle = css(dark ? C.dark : C.light);
          ctx.fillRect(x, y, cell + 0.5, cell + 0.5);
          ctx.strokeStyle = css(dark ? C.grainDark : C.grainLight);
          ctx.lineWidth = 1;
          for (let k = 0; k < 3; k += 1) {
            const g = grain(r * 8 + c, k);
            ctx.globalAlpha = 0.12 + g * 0.1;
            const gy = y + cell * (0.15 + 0.3 * k + g * 0.15);
            ctx.beginPath();
            ctx.moveTo(x, gy);
            ctx.bezierCurveTo(x + cell * 0.3, gy - cell * 0.05 * g, x + cell * 0.7, gy + cell * 0.06, x + cell, gy - cell * 0.02);
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
      }
      // marks: last move, check, selection
      if (p.lastMove) {
        for (const [r, c] of [p.lastMove.from, p.lastMove.to]) {
          const { x, y } = square(r, c);
          ctx.globalAlpha = 0.38;
          ctx.fillStyle = css(C.last);
          ctx.fillRect(x, y, cell, cell);
          ctx.globalAlpha = 1;
        }
      }
      if (p.checkKing) {
        const { x, y } = square(p.checkKing[0], p.checkKing[1]);
        const g = ctx.createRadialGradient(x + cell / 2, y + cell / 2, cell * 0.08, x + cell / 2, y + cell / 2, cell * 0.62);
        g.addColorStop(0, 'rgba(239,68,68,0.95)');
        g.addColorStop(0.55, 'rgba(239,68,68,0.45)');
        g.addColorStop(1, 'rgba(239,68,68,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x, y, cell, cell);
      }
      if (p.selected) {
        const { x, y } = square(p.selected[0], p.selected[1]);
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = css(C.pick);
        ctx.fillRect(x, y, cell, cell);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = css(C.pickEdge);
        ctx.lineWidth = 3;
        ctx.strokeRect(x + 1.5, y + 1.5, cell - 3, cell - 3);
      }
      // pieces, except those still sliding in
      const moving = new Set(slides.map((s) => `${s.to[0]},${s.to[1]}`));
      for (let r = 0; r < 8; r += 1) {
        for (let c = 0; c < 8; c += 1) {
          const piece = p.board[r][c];
          if (!piece || moving.has(`${r},${c}`)) continue;
          const { x, y } = square(r, c);
          const lifted = p.selected && p.selected[0] === r && p.selected[1] === c ? 0.06 : 0;
          drawPiece(ctx, piece, x, y, cell, lifted);
        }
      }
      // legal targets over the pieces, so a capture ring frames the piece it takes
      for (const t of p.targets) {
        const { x, y } = square(t.r, t.c);
        ctx.globalAlpha = 0.3;
        if (t.capture) {
          ctx.strokeStyle = css(C.dot);
          ctx.lineWidth = cell * 0.08;
          ctx.beginPath();
          ctx.arc(x + cell / 2, y + cell / 2, cell * 0.44, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.fillStyle = css(C.dot);
          ctx.beginPath();
          ctx.arc(x + cell / 2, y + cell / 2, cell * 0.15, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      // coordinates in the edge squares, drawn last so pieces never hide them, in the other square colour: files along the bottom, ranks down the left
      const { files, ranks } = chessFrameLabels(p.flipped);
      ctx.font = `800 ${Math.max(10, Math.round(cell * 0.24))}px ${FONT}`;
      for (let i = 0; i < 8; i += 1) {
        const bottomLight = (7 + i) % 2 === 0;
        ctx.fillStyle = css(bottomLight ? C.dark : C.light);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillText(files[i], FRAME + cell * (i + 1) - 3, FRAME + cell * 8 - 1);
        const leftLight = i % 2 === 0;
        ctx.fillStyle = css(leftLight ? C.dark : C.light);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(ranks[i], FRAME + 3, FRAME + cell * i + 2);
      }
    };

    const burst = (r: number, c: number, count: number, colors: readonly number[], speed: number) => {
      if (reduced()) return;
      const { x, y, cell } = square(r, c);
      for (let i = 0; i < count; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const v = speed * (0.4 + Math.random() * 0.8);
        particles.push({ x: x + cell / 2, y: y + cell / 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.4, life: 0, max: 380 + Math.random() * 260, size: 1.5 + Math.random() * 2.5, color: colors[i % colors.length] });
      }
    };

    const tick = (now: number) => {
      raf = 0;
      if (disposed) return;
      const raw = lastFrame ? Math.min(50, now - lastFrame) : 16;
      lastFrame = now;
      const dt = hitstop.consume(raw);
      clock += dt;
      const ctx = vctx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, view.width, view.height);
      const off = shake.sample(raw);
      ctx.setTransform(dpr, 0, 0, dpr, off.x * dpr, off.y * dpr);
      ctx.drawImage(still, 0, 0, size, size);
      let busy = shake.active || hitstop.frozen;
      // a piece taken: knocked off, shrinking and fading
      if (knock) {
        const k = (clock - knock.start) / CHESS_CAPTURE_MS;
        if (k >= 1) knock = null;
        else {
          const { x, y, cell } = square(knock.at[0], knock.at[1]);
          drawPiece(ctx, knock.piece, x + k * cell * 0.25, y - Math.sin(k * Math.PI) * cell * 0.35, cell, 0.04, 1 - k, 1 - k * 0.4);
          busy = true;
        }
      }
      // sliding pieces
      if (slides.length) {
        let landed = false;
        for (const s of slides) {
          const t = chessSlide(clock - s.start, reduced());
          const a = square(s.from[0], s.from[1]);
          const b = square(s.to[0], s.to[1]);
          const lift = 0.06 * Math.sin(t * Math.PI);
          drawPiece(ctx, s.piece, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, b.cell, lift);
          if (t >= 1) landed = true;
        }
        if (landed && slides.every((s) => clock - s.start >= CHESS_SLIDE_MS)) {
          slides = [];
          redraw();
        }
        busy = true;
      }
      // check pulse on the king
      const p = propsRef.current;
      if (p.checkKing && checkPulse > 0 && !reduced()) {
        checkPulse = Math.max(0, checkPulse - dt);
        const { x, y, cell } = square(p.checkKing[0], p.checkKing[1]);
        ctx.globalAlpha = (checkPulse / 700) * 0.6;
        ctx.strokeStyle = css(C.check);
        ctx.lineWidth = 3;
        const grow = (1 - checkPulse / 700) * cell * 0.15;
        ctx.strokeRect(x - grow, y - grow, cell + grow * 2, cell + grow * 2);
        ctx.globalAlpha = 1;
        busy = true;
      }
      // particles
      if (particles.length) {
        const next: Particle[] = [];
        for (const q of particles) {
          q.life += dt;
          if (q.life >= q.max) continue;
          q.vy += 0.0009 * dt * 60;
          q.x += q.vx * dt / 16;
          q.y += q.vy * dt / 16;
          ctx.globalAlpha = 1 - q.life / q.max;
          ctx.fillStyle = css(q.color);
          ctx.fillRect(q.x, q.y, q.size, q.size);
          next.push(q);
        }
        ctx.globalAlpha = 1;
        particles = next;
        busy = busy || particles.length > 0;
      }
      idle = busy ? 0 : idle + 1;
      if (idle < 2) raf = requestAnimationFrame(tick);
      else lastFrame = 0;
    };

    const wake = () => {
      idle = 0;
      if (!raf && !disposed) raf = requestAnimationFrame(tick);
    };

    const onMove = (prev: number) => {
      const p = propsRef.current;
      const m = p.lastMove;
      if (m && p.moveSerial === prev + 1 && !reduced()) {
        const piece = p.board[m.to[0]][m.to[1]];
        if (piece) {
          const start = clock;
          slides = [{ piece, from: m.from, to: m.to, start }];
          const rook = castleRookDelta(m.from[0], m.from[1], m.to[0], m.to[1]);
          const rookPiece = rook ? p.board[rook.toRow][rook.toCol] : null;
          if (rook && rookPiece) slides.push({ piece: rookPiece, from: [rook.fromRow, rook.fromCol], to: [rook.toRow, rook.toCol], start: start + 40 });
        }
        if (p.capture) {
          knock = { piece: p.capture.piece, at: p.capture.at, start: clock + CHESS_SLIDE_MS * 0.6 };
          burst(p.capture.at[0], p.capture.at[1], 16, C.chips, 3.2);
          shake.kick(JUICE.shake.light, JUICE.shake.durationMs);
        }
        if (p.checkKing) checkPulse = 700;
        if (p.mate) {
          hitstop.trigger(JUICE.hitstop.boss);
          shake.kick(JUICE.shake.heavy, JUICE.shake.durationMs * 2);
          if (p.checkKing) burst(p.checkKing[0], p.checkKing[1], 28, [C.spark, C.check], 4);
        }
      }
      redraw();
      wake();
    };

    engine.current = { redraw, onMove, wake };
    redraw();
    wake();
    return () => {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      engine.current = null;
    };
  }, [size]);

  useEffect(() => {
    const prev = lastSerial.current;
    lastSerial.current = props.moveSerial;
    if (prev !== props.moveSerial) engine.current?.onMove(prev);
    else {
      engine.current?.redraw();
      engine.current?.wake();
    }
  }, [props.board, props.flipped, props.selected, props.targets, props.lastMove, props.moveSerial, props.checkKing, props.mate]);

  return (
    <div ref={boxRef} data-juice="off" className="relative -mx-3 aspect-square game-board-fit touch-manipulation select-none rounded-xl bg-chess-frame shadow-2xl sm:mx-0">
      <canvas ref={viewRef} aria-hidden="true" className="absolute inset-0 size-full rounded-xl" />
      {props.children}
    </div>
  );
}
