import React, { useEffect, useRef, useState, type ReactNode } from 'react';
import type { MinesweeperBoard } from '../../lib/games/minesweeper';
import { MINESWEEPER_UI_SPRITES } from '../../lib/games/sprites';
import { createHitstop, createShake } from '../../lib/games/juice';
import { createMinesweeperSfx, type MinesweeperSfx } from '../../lib/games/minesweeper-sfx';
import { BOARD_PAD, LONG_PRESS_MS, MAX_CELL, TOUCH_MIN_CELL, boardCellSize, boardPixelSize, cellAt, floodRings, isTap } from '../../lib/games/minesweeper-board-geometry';

// ─── Minesweeper board on a 2D canvas (2026-12-03, indie bar; Canvas 2D since 2026-12-07) ─────────────────────
// Art direction "survey field at dusk": closed cells are blocks of moss turf with a lit top edge and a shaded lip,
// each a touch different in tone; opened cells are warm dug sand; the frame is dark walnut. Numbers keep the classic
// colours, drawn heavy with a pale outline so they read on sand.
//
// It draws and gives feedback only. The rules stay in lib/games/minesweeper.ts and the parent; the parent keeps a
// visually hidden role="grid" of buttons for keyboard and screen-reader play and passes its active cell, so a focus
// ring shows here. Feel (juice.ts numbers): pressing lowers the turf; a dig lifts the lid off with a puff of dirt; a
// flood opens ring by ring with rising ticks; a flag drops in with a bounce; a chord flashes its neighbours; a blast
// freezes for a beat, shakes hard and sets the other mines off one by one; a clear freezes, sweeps a band of light
// over the board and bursts from every mine. Wind blows quietly while a run is in play.
//
// Why Canvas 2D and not Pixi: the board is flat shapes and two sprites. Pixi's ~600 KB parse and WebGL start-up
// added ~700 ms of main-thread blocking on a throttled phone (Lighthouse TBT); this draws the same picture with none.
// Tiles and pieces live on an offscreen "still" canvas redrawn only when the board changes; the visible canvas copies
// it and draws the moving parts on top, and the frame loop stops when nothing moves.

export interface MinesweeperBoardCanvasProps {
  board: MinesweeperBoard;
  /** Changes when a new run starts (mode, stage, new game), so a fresh board is not played as one huge move. */
  runKey: string;
  status: 'playing' | 'won' | 'lost';
  started: boolean;
  hintTargets: ReadonlySet<string>;
  hintClues: ReadonlySet<string>;
  activeCell: number;
  showFocus: boolean;
  muted: boolean;
  reducedMotion: boolean;
  /** Shown on the board before the first move: what this run is, and how to start. */
  titleLines: readonly [string, string];
  /** Shown on the board when the run ends. */
  resultLines: readonly [string, string] | null;
  /** The next steps after a run (retry or next stage, share), shown on the board under the result banner. */
  resultActions?: ReactNode;
  ariaLabel: string;
  onTap: (x: number, y: number) => void;
  onFlag: (x: number, y: number) => void;
}

const NUM_FILL: Record<number, number> = {
  1: 0x2563eb, 2: 0x15803d, 3: 0xdc2626, 4: 0x6d28d9, 5: 0xb45309, 6: 0x0e7490, 7: 0x1f2937, 8: 0x6b7280,
};
/** Result banner: at the top of the board (on the first phone screen), tall enough to hold the next-step buttons. */
export const BANNER_TOP = 14;
export const BANNER_HEAD = 62;
export const BANNER_ACTIONS = 56;

const C = {
  frame: 0x3b2a1e,
  frameEdge: 0x5a4130,
  turf: [0x5f9e4f, 0x67a756, 0x5a984b, 0x6bac5a],
  turfTop: 0x8fcb72,
  turfLip: 0x3f6f35,
  turfPressed: 0x4d8541,
  sand: 0xe8d3a6,
  sandDark: 0xd9c08c,
  sandSpeck: 0xc8ab74,
  blast: 0xef4444,
  hint: 0xfbbf24,
  clue: 0x60a5fa,
  focus: 0xffffff,
  hover: 0xffffff,
};
const FONT = 'Inter, system-ui, sans-serif';

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: number }
type Cell = { x: number; y: number };

// a fixed per-cell variation, so the turf has texture but never flickers between redraws
function grain(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

const css = (color: number) => `#${color.toString(16).padStart(6, '0')}`;

/** The few shape calls the board needs, chained the way a scene graph would: build a path, then fill or stroke it. */
class Pen {
  private path = new Path2D();
  constructor(readonly ctx: CanvasRenderingContext2D) {}
  roundRect(x: number, y: number, w: number, h: number, r: number): this {
    const rr = Math.max(0, Math.min(r, w / 2, h / 2));
    const p = this.path;
    p.moveTo(x + rr, y);
    p.arcTo(x + w, y, x + w, y + h, rr);
    p.arcTo(x + w, y + h, x, y + h, rr);
    p.arcTo(x, y + h, x, y, rr);
    p.arcTo(x, y, x + w, y, rr);
    p.closePath();
    return this;
  }
  rect(x: number, y: number, w: number, h: number): this { this.path.rect(x, y, w, h); return this; }
  circle(x: number, y: number, r: number): this { this.path.moveTo(x + r, y); this.path.arc(x, y, r, 0, Math.PI * 2); return this; }
  arc(x: number, y: number, r: number, a0: number, a1: number): this { this.path.moveTo(x + Math.cos(a0) * r, y + Math.sin(a0) * r); this.path.arc(x, y, r, a0, a1); return this; }
  moveTo(x: number, y: number): this { this.path.moveTo(x, y); return this; }
  lineTo(x: number, y: number): this { this.path.lineTo(x, y); return this; }
  poly(points: number[]): this {
    this.path.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) this.path.lineTo(points[i], points[i + 1]);
    this.path.closePath();
    return this;
  }
  fill({ color, alpha = 1 }: { color: number; alpha?: number }): this {
    this.ctx.globalAlpha = alpha;
    this.ctx.fillStyle = css(color);
    this.ctx.fill(this.path);
    this.ctx.globalAlpha = 1;
    this.path = new Path2D();
    return this;
  }
  stroke({ color, width = 1, alpha = 1, cap = 'butt' }: { color: number; width?: number; alpha?: number; cap?: CanvasLineCap }): this {
    this.ctx.globalAlpha = alpha;
    this.ctx.strokeStyle = css(color);
    this.ctx.lineWidth = width;
    this.ctx.lineCap = cap;
    this.ctx.stroke(this.path);
    this.ctx.globalAlpha = 1;
    this.path = new Path2D();
    return this;
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export default function MinesweeperBoardCanvas(props: MinesweeperBoardCanvasProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const propsRef = useRef(props);
  propsRef.current = props;
  const redrawRef = useRef<() => void>(() => {});
  const prevRef = useRef<{ board: MinesweeperBoard; status: string; hint: number; runKey: string } | null>(null);
  const lastTapRef = useRef<Cell & { wasOpen: boolean }>({ x: 0, y: 0, wasOpen: false });
  const fxRef = useRef<{
    lids: Map<string, { delay: number; t: number }>;
    drops: Map<string, number>;
    chainAt: { key: string; at: number; fired: boolean }[];
    flash: { cells: Cell[]; t: number } | null;
    sweep: number;
    clock: number;
    particles: Particle[];
    press: { cell: Cell; t0: number; long: boolean } | null;
    hover: Cell | null;
    shake: ReturnType<typeof createShake>;
    hitstop: ReturnType<typeof createHitstop>;
  } | null>(null);
  const geomRef = useRef({ cell: 40 });
  const sfxRef = useRef<MinesweeperSfx | null>(null);
  const burstRef = useRef<(x: number, y: number, n: number, colors: number[], speed?: number) => void>(() => {});

  useEffect(() => {
    let alive = true;
    const wrap = wrapRef.current;
    if (!wrap) return;
    const ctx2 = (c: HTMLCanvasElement) => c.getContext('2d');
    const view = document.createElement('canvas');
    const still = document.createElement('canvas');
    const vctx = ctx2(view);
    const sctx = ctx2(still);
    if (!vctx || !sctx) return;
    const pen = new Pen(vctx);
    const spen = new Pen(sctx);
    const reduced = () => propsRef.current.reducedMotion;
    fxRef.current = {
      lids: new Map(), drops: new Map(), chainAt: [], flash: null, sweep: -1, clock: 0, particles: [], press: null, hover: null,
      shake: createShake({ reducedMotion: reduced }), hitstop: createHitstop({ reducedMotion: reduced }),
    };
    sfxRef.current = createMinesweeperSfx();
    sfxRef.current.setMuted(propsRef.current.muted);
    const img: { mine?: HTMLImageElement; flag?: HTMLImageElement } = {};
    const numCache = new Map<string, HTMLCanvasElement>();
    const coarse = () => typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let pxW = 0;
    let pxH = 0;

    const cellXY = (x: number, y: number) => ({ px: BOARD_PAD + x * geomRef.current.cell, py: BOARD_PAD + y * geomRef.current.cell });

    // ── the frame loop: runs while something moves, then stops until wake() ──
    let raf = 0;
    let last = 0;
    let idleFrames = 0;
    const wake = () => {
      idleFrames = 0;
      if (!raf && alive) { last = performance.now(); raf = requestAnimationFrame(tick); }
    };

    const numberSprite = (n: number, cell: number): HTMLCanvasElement => {
      const key = `${n}:${cell}`;
      const hit = numCache.get(key);
      if (hit) return hit;
      const c = document.createElement('canvas');
      c.width = Math.ceil(cell * dpr);
      c.height = Math.ceil(cell * dpr);
      const g = c.getContext('2d');
      if (g) {
        g.scale(dpr, dpr);
        g.font = `900 ${Math.round(cell * 0.56)}px ${FONT}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.lineJoin = 'round';
        g.lineWidth = Math.max(2, cell * 0.07) * 2;
        g.strokeStyle = css(0xfff7e6);
        g.strokeText(String(n), cell / 2, cell / 2 + 1);
        g.fillStyle = css(NUM_FILL[n] ?? 0x1f2937);
        g.fillText(String(n), cell / 2, cell / 2 + 1);
      }
      numCache.set(key, c);
      return c;
    };

    const drawTurf = (g: Pen, px: number, py: number, cell: number, x: number, y: number, pressed: boolean) => {
      const r = Math.max(3, cell * 0.14);
      const base = pressed ? C.turfPressed : C.turf[Math.floor(grain(x, y) * C.turf.length)];
      g.roundRect(px + 1, py + 1, cell - 2, cell - 2, r).fill({ color: C.turfLip });
      g.roundRect(px + 1, py + 1, cell - 2, cell - 2 - (pressed ? 1 : Math.max(2, cell * 0.08)), r).fill({ color: base });
      if (!pressed) g.roundRect(px + 3, py + 2, cell - 6, Math.max(2, cell * 0.12), r * 0.6).fill({ color: C.turfTop, alpha: 0.55 });
      // a few darker flecks of soil, placed by the cell's own grain
      if (cell >= 30) {
        const gx = grain(y, x);
        g.circle(px + cell * (0.25 + gx * 0.5), py + cell * (0.45 + grain(x * 5, y) * 0.3), Math.max(1, cell * 0.035)).fill({ color: C.turfLip, alpha: 0.35 });
        g.circle(px + cell * (0.7 - gx * 0.4), py + cell * (0.6 + grain(x, y * 3) * 0.2), Math.max(1, cell * 0.025)).fill({ color: C.turfLip, alpha: 0.3 });
      }
    };

    const drawFlag = (g: CanvasRenderingContext2D, px: number, py: number, cell: number, lift = 0, sx = 1, sy = 1) => {
      const f = img.flag;
      if (!f) return;
      const base = (0.78 * cell) / Math.max(f.naturalWidth, f.naturalHeight);
      const w = f.naturalWidth * base * sx;
      const h = f.naturalHeight * base * sy;
      // anchored near its foot, like a flag pushed into the turf
      g.drawImage(f, px + cell / 2 - w / 2, py + cell * 0.82 - lift - h * 0.85, w, h);
    };

    /** Tiles and pieces: redrawn only when the board, the press or the size changes. */
    const redraw = () => {
      if (!alive) return;
      const p = propsRef.current;
      const rows = p.board.length;
      const cols = p.board[0]?.length ?? 0;
      if (!cols) return;
      const cell = boardCellSize(wrap.clientWidth || 320, cols, coarse());
      geomRef.current.cell = cell;
      const size = boardPixelSize(cols, rows, cell);
      if (size.width !== pxW || size.height !== pxH) {
        pxW = size.width;
        pxH = size.height;
        for (const c of [view, still]) { c.width = Math.round(pxW * dpr); c.height = Math.round(pxH * dpr); }
        view.style.width = `${pxW}px`;
        view.style.height = `${pxH}px`;
        requestAnimationFrame(() => { wrap.scrollLeft = Math.max(0, (wrap.scrollWidth - wrap.clientWidth) / 2); });
      }
      const fx = fxRef.current;
      sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sctx.clearRect(0, 0, pxW, pxH);
      spen.roundRect(0, 0, pxW, pxH, 14).fill({ color: C.frame });
      spen.roundRect(3, 3, pxW - 6, pxH - 6, 12).stroke({ color: C.frameEdge, width: 2 });
      for (let y = 0; y < rows; y += 1) {
        for (let x = 0; x < cols; x += 1) {
          const c = p.board[y][x];
          const { px, py } = cellXY(x, y);
          if (c.isRevealed) {
            const blast = c.isMine && p.status === 'lost' && lastTapRef.current.x === x && lastTapRef.current.y === y;
            spen.rect(px, py, cell, cell).fill({ color: blast ? C.blast : (x + y) % 2 === 0 ? C.sand : C.sandDark });
            if (!blast && cell >= 28) {
              const s = grain(x * 3, y * 5);
              spen.circle(px + cell * (0.2 + s * 0.6), py + cell * (0.25 + grain(y, x * 7) * 0.5), Math.max(1, cell * 0.03)).fill({ color: C.sandSpeck, alpha: 0.6 });
            }
            if (c.isMine && img.mine) {
              const m = img.mine;
              const k = (0.8 * cell) / Math.max(m.naturalWidth, m.naturalHeight);
              sctx.drawImage(m, px + cell / 2 - (m.naturalWidth * k) / 2, py + cell / 2 - (m.naturalHeight * k) / 2, m.naturalWidth * k, m.naturalHeight * k);
            } else if (!c.isMine && c.neighborMines > 0) {
              sctx.drawImage(numberSprite(c.neighborMines, cell), px, py, cell, cell);
            }
          } else {
            const pressed = !!fx?.press && fx.press.cell.x === x && fx.press.cell.y === y && !c.isFlagged;
            drawTurf(spen, px, py, cell, x, y, pressed);
            // a flag still dropping is drawn by the frame loop instead
            if (c.isFlagged && !fx?.drops.has(`${x}:${y}`)) drawFlag(sctx, px, py, cell);
            // a wrong flag is crossed out when the run is lost
            if (c.isFlagged && p.status === 'lost' && !c.isMine) {
              const m = cell * 0.22;
              spen.moveTo(px + m, py + m).lineTo(px + cell - m, py + cell - m).moveTo(px + cell - m, py + m).lineTo(px + m, py + cell - m)
                .stroke({ color: C.blast, width: Math.max(2, cell * 0.08), cap: 'round' });
            }
          }
        }
      }
      // grid seams on the sand
      for (let y = 0; y <= rows; y += 1) spen.moveTo(BOARD_PAD, BOARD_PAD + y * cell).lineTo(BOARD_PAD + cols * cell, BOARD_PAD + y * cell);
      for (let x = 0; x <= cols; x += 1) spen.moveTo(BOARD_PAD + x * cell, BOARD_PAD).lineTo(BOARD_PAD + x * cell, BOARD_PAD + rows * cell);
      spen.stroke({ color: 0x000000, width: 1, alpha: 0.08 });
      wake();
    };

    const ring = (x: number, y: number, color: number, w: number, alpha = 1) => {
      const cell = geomRef.current.cell;
      const { px, py } = cellXY(x, y);
      pen.roundRect(px + 2, py + 2, cell - 4, cell - 4, Math.max(3, cell * 0.14)).stroke({ color, width: w, alpha });
    };

    const drawOverlay = () => {
      const p = propsRef.current;
      const fx = fxRef.current;
      const cols = p.board[0]?.length ?? 1;
      p.hintClues.forEach((k) => { const [x, y] = k.split(':').map(Number); ring(x, y, C.clue, 3); });
      p.hintTargets.forEach((k) => { const [x, y] = k.split(':').map(Number); ring(x, y, C.hint, 4); });
      if (p.showFocus && p.activeCell >= 0) ring(p.activeCell % cols, Math.floor(p.activeCell / cols), C.focus, 3);
      if (fx?.hover && p.status === 'playing') {
        const cell = geomRef.current.cell;
        const { px, py } = cellXY(fx.hover.x, fx.hover.y);
        pen.roundRect(px + 1, py + 1, cell - 2, cell - 2, Math.max(3, cell * 0.14)).fill({ color: C.hover, alpha: 0.12 });
      }
      // holding an open number shows which closed neighbours a chord would open
      if (fx?.press && p.status === 'playing') {
        const { x, y } = fx.press.cell;
        const c = p.board[y]?.[x];
        if (c?.isRevealed && c.neighborMines > 0) {
          for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
            const n = p.board[y + dy]?.[x + dx];
            if (n && !n.isRevealed && !n.isFlagged) ring(x + dx, y + dy, C.hover, 2, 0.7);
          }
        }
      }
    };

    const drawBanner = () => {
      const p = propsRef.current;
      const lines = p.resultLines ?? (!p.started && p.status === 'playing' ? p.titleLines : null);
      if (!lines) return;
      const w = Math.min(pxW - 24, 340);
      const h = p.resultLines && p.resultActions ? BANNER_HEAD + BANNER_ACTIONS : 66;
      const vw = wrap.clientWidth || pxW;
      // keep the banner in the part of a wide board the player can see
      const left = Math.max(12, Math.min(pxW - w - 12, wrap.scrollLeft + (Math.min(vw, pxW) - w) / 2));
      const top = BANNER_TOP;
      const won = p.status === 'won';
      const lost = p.status === 'lost';
      pen.roundRect(left, top, w, h, 14).fill({ color: lost ? 0x450a0a : won ? 0x14532d : 0x1c1917, alpha: 0.86 })
        .roundRect(left, top, w, h, 14).stroke({ color: lost ? 0xfca5a5 : won ? 0x86efac : 0xfde68a, width: 2, alpha: 0.9 });
      vctx.textAlign = 'center';
      vctx.textBaseline = 'top';
      vctx.font = `900 19px ${FONT}`;
      vctx.fillStyle = css(lost ? 0xfecaca : won ? 0xbbf7d0 : 0xfef3c7);
      vctx.fillText(lines[0], left + w / 2, top + 10, w - 20);
      vctx.font = `700 13px ${FONT}`;
      vctx.fillStyle = css(0xf5f5f4);
      vctx.fillText(lines[1], left + w / 2, top + 38, w - 20);
    };

    redrawRef.current = redraw;

    const burst = (x: number, y: number, n: number, colors: number[], speed = 2.4) => {
      const fx = fxRef.current;
      if (!fx || propsRef.current.reducedMotion) return;
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.6;
        const v = speed * (0.5 + Math.random() * 0.9);
        fx.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.4, life: 34, max: 34, size: 1.5 + Math.random() * 2.5, color: colors[i % colors.length] });
      }
      if (fx.particles.length > 360) fx.particles.splice(0, fx.particles.length - 360);
      wake();
    };
    burstRef.current = burst;

    let down: { x: number; y: number; cell: Cell; timer: number | null; long: boolean; id: number } | null = null;

    function tick(now: number) {
      raf = 0;
      const fx = fxRef.current;
      if (!alive || !fx || !pxW) return;
      const deltaMS = Math.min(50, Math.max(0, now - last));
      last = now;
      const dt = fx.hitstop.consume(deltaMS);
      const moving = dt !== deltaMS || fx.shake.active || fx.lids.size > 0 || fx.drops.size > 0 || !!fx.flash
        || fx.sweep >= 0 || !!fx.press || fx.particles.length > 0 || fx.chainAt.some((m) => !m.fired);
      idleFrames = moving ? 0 : idleFrames + 1;
      const off = fx.shake.sample(deltaMS);
      fx.clock += dt;
      const step = dt / 16.67;
      const cell = geomRef.current.cell;
      const p = propsRef.current;

      pen.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      pen.ctx.clearRect(0, 0, pxW, pxH);
      pen.ctx.translate(off.x, off.y);
      pen.ctx.drawImage(still, 0, 0, pxW, pxH);

      // lids: the turf over a freshly opened cell shrinks away after its ring's delay
      fx.lids.forEach((lid, key) => {
        lid.t += dt;
        const k = (lid.t - lid.delay) / 150;
        const [x, y] = key.split(':').map(Number);
        if (k >= 1) { fx.lids.delete(key); return; }
        const { px, py } = cellXY(x, y);
        if (k < 0) { drawTurf(pen, px, py, cell, x, y, false); return; }
        if (k > 0 && k - dt / 150 <= 0) burst(px + cell / 2, py + cell / 2, 4, [0x8b6b3e, 0xc8ab74, 0x5f9e4f], 1.6);
        const s = 1 - k;
        const inset = (cell * (1 - s)) / 2;
        pen.roundRect(px + inset, py + inset - k * cell * 0.25, cell * s, cell * s, Math.max(2, cell * 0.14 * s)).fill({ color: C.turf[0], alpha: 1 - k * 0.6 });
      });
      // the other mines going off, one after another
      for (const m of fx.chainAt) {
        if (m.fired || fx.clock < m.at) continue;
        m.fired = true;
        const [x, y] = m.key.split(':').map(Number);
        const { px, py } = cellXY(x, y);
        burst(px + cell / 2, py + cell / 2, 12, [0xf97316, 0xfacc15, 0x44403c], 2.8);
        fx.shake.kick(3, 90);
        if (!p.muted) sfxRef.current?.chain(fx.chainAt.indexOf(m));
      }
      // flags drop in and bounce; when one lands it joins the still layer
      let landed = false;
      fx.drops.forEach((t, key) => {
        const next = t - dt;
        const [x, y] = key.split(':').map(Number);
        const k = Math.max(0, next) / 260;
        const { px, py } = cellXY(x, y);
        drawFlag(pen.ctx, px, py, cell, Math.sin(k * Math.PI) * cell * 0.25 * k, 1 + 0.25 * Math.sin(k * Math.PI), 1 - 0.15 * Math.sin(k * Math.PI));
        if (next <= 0) { fx.drops.delete(key); landed = true; } else fx.drops.set(key, next);
      });
      if (fx.flash) {
        fx.flash.t -= dt;
        if (fx.flash.t <= 0) fx.flash = null;
        else for (const c of fx.flash.cells) { const { px, py } = cellXY(c.x, c.y); pen.rect(px, py, cell, cell).fill({ color: 0xfffbeb, alpha: (fx.flash.t / 260) * 0.5 }); }
      }
      // the clear sweep: a band of light crossing the board once
      if (fx.sweep >= 0) {
        fx.sweep += dt;
        const k = fx.sweep / 900;
        if (k >= 1) fx.sweep = -1;
        else {
          const bx = -pxW * 0.3 + k * pxW * 1.6;
          pen.poly([bx, 0, bx + pxW * 0.18, 0, bx - pxH * 0.4 + pxW * 0.18, pxH, bx - pxH * 0.4, pxH]).fill({ color: 0xffffff, alpha: 0.22 * Math.sin(k * Math.PI) });
        }
      }
      drawOverlay();
      // a long press fills a ring around the cell before the flag lands
      if (fx.press && !p.board[fx.press.cell.y]?.[fx.press.cell.x]?.isRevealed && down && !down.long && down.timer) {
        const k = Math.min(1, (performance.now() - fx.press.t0) / LONG_PRESS_MS);
        const { px, py } = cellXY(fx.press.cell.x, fx.press.cell.y);
        pen.arc(px + cell / 2, py + cell / 2, cell * 0.42, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2).stroke({ color: 0xfde68a, width: 3 });
      }
      for (let i = fx.particles.length - 1; i >= 0; i -= 1) {
        const q = fx.particles[i];
        q.x += q.vx * step; q.y += q.vy * step; q.vy += 0.14 * step; q.life -= step;
        if (q.life <= 0) { fx.particles.splice(i, 1); continue; }
        pen.circle(q.x, q.y, q.size).fill({ color: q.color, alpha: Math.max(0, q.life / q.max) });
      }
      drawBanner();
      if (landed) redraw();
      // two still frames after the last movement, then stop until the next wake()
      if (idleFrames <= 2) raf = requestAnimationFrame(tick);
    }

    const pointerCell = (e: PointerEvent | MouseEvent) => {
      const rect = view.getBoundingClientRect();
      const p = propsRef.current;
      return cellAt((e.clientX - rect.left) * (pxW / rect.width), (e.clientY - rect.top) * (pxH / rect.height), p.board[0]?.length ?? 0, p.board.length, geomRef.current.cell);
    };

    const clearDown = () => {
      if (down?.timer) window.clearTimeout(down.timer);
      down = null;
      if (fxRef.current) fxRef.current.press = null;
      redraw();
    };

    // pan scrolls a board wider than the phone; a still press is a tap
    view.style.touchAction = 'pan-x pan-y';
    view.style.display = 'block';
    view.style.margin = '0 auto';
    view.style.userSelect = 'none';
    (view.style as CSSStyleDeclaration & { webkitTouchCallout?: string }).webkitTouchCallout = 'none';
    redraw();
    wrap.appendChild(view);
    setMounted(true);

    void Promise.all([loadImage(MINESWEEPER_UI_SPRITES.mine), loadImage(MINESWEEPER_UI_SPRITES.flag)])
      .then(([mine, flag]) => { img.mine = mine; img.flag = flag; redraw(); })
      .catch(() => { /* the board still plays; mines and flags just have no picture */ });
    // the board font may arrive after the first draw
    void document.fonts?.ready.then(() => { numCache.clear(); redraw(); });

    view.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const p = propsRef.current;
      const c = pointerCell(e);
      if (!c || p.status !== 'playing') return;
      lastTapRef.current = { ...c, wasOpen: !!p.board[c.y]?.[c.x]?.isRevealed };
      p.onFlag(c.x, c.y);
    });
    view.addEventListener('pointerdown', (e) => {
      const p = propsRef.current;
      if (p.status !== 'playing' || e.button === 2) return;
      const c = pointerCell(e);
      if (!c) return;
      const fx = fxRef.current;
      down = { x: e.clientX, y: e.clientY, cell: c, timer: null, long: false, id: e.pointerId };
      if (fx) fx.press = { cell: c, t0: performance.now(), long: false };
      if (e.pointerType !== 'mouse' && !p.board[c.y]?.[c.x]?.isRevealed) {
        down.timer = window.setTimeout(() => {
          if (!down) return;
          down.long = true;
          down.timer = null;
          lastTapRef.current = { ...down.cell, wasOpen: false };
          propsRef.current.onFlag(down.cell.x, down.cell.y);
        }, LONG_PRESS_MS);
      }
      redraw();
    });
    view.addEventListener('pointermove', (e) => {
      const fx = fxRef.current;
      if (down && down.id === e.pointerId && !isTap(e.clientX - down.x, e.clientY - down.y)) clearDown();
      if (e.pointerType === 'mouse' && fx) {
        const c = pointerCell(e);
        const changed = (c?.x ?? -1) !== (fx.hover?.x ?? -1) || (c?.y ?? -1) !== (fx.hover?.y ?? -1);
        fx.hover = c;
        if (changed) wake();
      }
    });
    view.addEventListener('pointerleave', () => { if (fxRef.current) fxRef.current.hover = null; wake(); });
    view.addEventListener('pointercancel', clearDown);
    view.addEventListener('pointerup', (e) => {
      if (!down || down.id !== e.pointerId) return;
      const d = down;
      clearDown();
      if (d.long || !isTap(e.clientX - d.x, e.clientY - d.y)) return;
      const p = propsRef.current;
      const c = pointerCell(e);
      if (!c || c.x !== d.cell.x || c.y !== d.cell.y) return;
      lastTapRef.current = { ...c, wasOpen: !!p.board[c.y]?.[c.x]?.isRevealed };
      p.onTap(c.x, c.y);
    });
    const onScroll = () => wake();
    wrap.addEventListener('scroll', onScroll, { passive: true });
    const ro = new ResizeObserver(() => redraw());
    ro.observe(wrap);

    return () => {
      alive = false;
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      wrap.removeEventListener('scroll', onScroll);
      if (down?.timer) window.clearTimeout(down.timer);
      sfxRef.current?.close();
      numCache.clear();
      view.remove();
    };
  }, []);

  // play what changed since the last render, then redraw
  useEffect(() => {
    const p = props;
    const sfx = sfxRef.current;
    sfx?.setMuted(p.muted);
    sfx?.setAmbience(p.started && p.status === 'playing');
    // a board wider than the phone opens scrolled to its middle, where the daily and stage boards are already open
    const centreScroll = () => {
      const w = wrapRef.current;
      if (w) requestAnimationFrame(() => { w.scrollLeft = Math.max(0, (w.scrollWidth - w.clientWidth) / 2); });
    };
    const prev = prevRef.current;
    prevRef.current = { board: p.board, status: p.status, hint: p.hintTargets.size, runKey: p.runKey };
    const fx = fxRef.current;
    if (!prev || !fx || !sfx) { redrawRef.current(); return; }
    const rows = p.board.length;
    const cols = p.board[0]?.length ?? 0;
    if (prev.runKey !== p.runKey || prev.board.length !== rows || (prev.board[0]?.length ?? 0) !== cols) {
      fx.lids.clear(); fx.chainAt = []; fx.drops.clear();
      redrawRef.current();
      centreScroll();
      return;
    }
    const opened: Cell[] = [];
    const flagged: Cell[] = [];
    let unflagged = 0;
    for (let y = 0; y < rows; y += 1) for (let x = 0; x < cols; x += 1) {
      const a = prev.board[y][x];
      const b = p.board[y][x];
      if (b.isRevealed && !a.isRevealed) opened.push({ x, y });
      if (b.isFlagged && !a.isFlagged) flagged.push({ x, y });
      if (!b.isFlagged && a.isFlagged && !b.isRevealed) unflagged += 1;
    }
    const tap = lastTapRef.current;
    const reduced = p.reducedMotion;
    if (p.hintTargets.size > 0 && prev.hint === 0) sfx.hint();
    if (flagged.length) {
      // set before the redraw, so a dropping flag is left out of the still layer
      flagged.forEach((c) => { if (!reduced) fx.drops.set(`${c.x}:${c.y}`, 260); });
      sfx.flag();
    } else if (unflagged) sfx.unflag();
    redrawRef.current();
    if (!opened.length) return;

    if (p.status !== 'playing' && prev.status === 'playing') {
      // the result banner and its buttons sit at the top of the board: bring them on screen if the player was
      // digging further down a tall board
      const box = boxRef.current?.getBoundingClientRect();
      if (box && (box.top < 64 || box.top > window.innerHeight - 200)) {
        window.scrollBy({ top: box.top - 72, behavior: reduced ? 'auto' : 'smooth' });
      }
    }
    if (p.status === 'lost' && prev.status === 'playing') {
      // the blast: freeze, shake hard, then the other mines go off by distance
      fx.hitstop.trigger(90);
      fx.shake.kick(9, 260);
      sfx.boom();
      const g = geomRef.current.cell;
      burstRef.current(BOARD_PAD + tap.x * g + g / 2, BOARD_PAD + tap.y * g + g / 2, 26, [0xef4444, 0xf97316, 0xfacc15, 0x292524], 3.6);
      const mines = opened.filter((c) => p.board[c.y][c.x].isMine && !(c.x === tap.x && c.y === tap.y));
      mines.sort((a, b) => Math.hypot(a.x - tap.x, a.y - tap.y) - Math.hypot(b.x - tap.x, b.y - tap.y));
      fx.chainAt = reduced ? [] : mines.slice(0, 24).map((c, i) => ({ key: `${c.x}:${c.y}`, at: fx.clock + 220 + i * 70, fired: false }));
      if (!reduced) mines.forEach((c, i) => fx.lids.set(`${c.x}:${c.y}`, { delay: 220 + Math.min(i, 24) * 70, t: 0 }));
      return;
    }

    const rings = floodRings(opened, tap);
    let maxRing = 0;
    if (!reduced) rings.forEach((r, key) => { maxRing = Math.max(maxRing, r); fx.lids.set(key, { delay: Math.min(r, 10) * 34, t: 0 }); });
    else rings.forEach((r) => { maxRing = Math.max(maxRing, r); });
    if (tap.wasOpen) {
      sfx.chord();
      fx.flash = { cells: opened, t: 260 };
      fx.shake.kick(2, 90);
    } else {
      sfx.dig();
      if (opened.length > 1) sfx.cascade(maxRing);
    }
    if (p.status === 'won' && prev.status === 'playing') {
      fx.hitstop.trigger(90);
      fx.shake.kick(6, 220);
      fx.sweep = reduced ? -1 : 0;
      sfx.clear();
      const g = geomRef.current.cell;
      for (let y = 0; y < rows; y += 1) for (let x = 0; x < cols; x += 1)
        if (p.board[y][x].isMine) burstRef.current(BOARD_PAD + x * g + g / 2, BOARD_PAD + y * g + g / 2, 8, [0xfacc15, 0x4ade80, 0x60a5fa, 0xffffff], 2.6);
    }
  });

  // Until the canvas has mounted, hold the board's height so the page below does not jump (CLS). The server and the
  // first paint use the touch size (44 px cells, the phone case Lighthouse measures); a mouse board that fits narrower
  // settles to its real size when the canvas arrives.
  const rows = props.board.length;
  const cols = props.board[0]?.length ?? 1;
  const reserve = mounted ? undefined : {
    minHeight: `calc(${rows} * clamp(${TOUCH_MIN_CELL}px, (100vw - ${BOARD_PAD * 2}px) / ${cols}, ${MAX_CELL}px) + ${BOARD_PAD * 2}px)`,
  };

  // data-juice="off": this board shakes and freezes itself, so the shared default juice (juice-auto.ts) stays out.
  // The result buttons are real DOM buttons over the canvas, centred where the canvas centres its banner.
  return (
    <div ref={boxRef} className={`relative w-full ${mounted ? '' : 'rounded-2xl bg-field-walnut'}`} style={reserve}>
      <div
        ref={wrapRef}
        className="w-full overflow-x-auto overscroll-x-contain"
        role="img"
        aria-label={props.ariaLabel}
        data-juice="off"
      />
      {props.resultLines && props.resultActions ? (
        <div className="absolute inset-x-0 top-20 flex justify-center px-6">
          <div className="flex flex-wrap items-center justify-center gap-2">{props.resultActions}</div>
        </div>
      ) : null}
    </div>
  );
}
