import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { SudokuValue } from '../../lib/games/logic-puzzles';
import { JUICE, createBurstField, createHitstop, createShake } from '../../lib/games/juice';
import { sudokuBoardLayout, sudokuCellAt, sudokuCellOrigin, type SudokuBoardLayout } from '../../lib/games/sudoku-board';

// Canvas Sudoku board (2026-12-07, indie bar 1 and 3).
// Art direction: "a letterpress puzzle page" — thick cream paper, the grid and the given digits
// pressed in black ink, the player's digits in blue fountain pen, notes in graphite pencil,
// mistakes in red correction pen. A finished row, column or box gets a gold wash; the solved
// page washes corner to corner.

export type SudokuHintMark = {
  /** Pattern cells that prove the step (amber). */
  cells: number[];
  /** The cell the hint points at (green ring). */
  target: number | null;
  /** Candidates the pattern rules out, struck in red over the notes. */
  eliminate: { cell: number; digit: number }[];
};

export type SudokuBoardProps = {
  givens: SudokuValue[][];
  grid: SudokuValue[][];
  /** Pencil notes per cell: bit d set = digit d noted. */
  notes: number[];
  selected: number | null;
  /** Cells whose digit contradicts the solution (red pen). */
  wrong: boolean[];
  /** Cells that repeat a digit in a row, column or box. */
  conflicts: boolean[][];
  hint: SudokuHintMark | null;
  /** A new serial plays the ink-write on `cell`. */
  write: { cell: number; serial: number } | null;
  /** A new serial washes the given units gold. */
  sweep: { units: number[][]; serial: number } | null;
  /** A new serial strikes `cell` (a wrong digit). */
  invalid: { cell: number; serial: number } | null;
  winSerial: number;
  /** A new serial turns to a new page (a new puzzle). */
  pageSerial: number;
  /** Paused: the digits are hidden under a blank page. */
  hidden: boolean;
  dimmed: boolean;
  reducedMotion: boolean;
  /** Touch zoom: a fixed board with 44 px cells inside a scrolling port. */
  zoomed?: boolean;
  onTap: (cell: number) => void;
  children?: ReactNode;
};

const C = {
  paper: '#f7f0de',
  paperHi: '#fffaf0',
  paperEdge: '#e6dcc2',
  ink: '#221c17',
  inkSoft: 'rgba(34, 28, 23, 0.32)',
  pen: '#1d4f9f',
  pencil: '#6d655b',
  red: '#c1271c',
  gold: '#d9a233',
  peer: 'rgba(29, 79, 159, 0.07)',
  same: 'rgba(29, 79, 159, 0.17)',
  sel: 'rgba(29, 79, 159, 0.26)',
  wrongWash: 'rgba(193, 39, 28, 0.10)',
  hintWash: 'rgba(240, 176, 48, 0.30)',
  target: '#2f8a4c',
};

const WRITE_MS = 200;
const STRIKE_MS = 180;
const SWEEP_STEP_MS = 32;
const SWEEP_MS = 520;
const PAGE_MS = 380;

const peers = (a: number, b: number) =>
  Math.floor(a / 9) === Math.floor(b / 9) ||
  a % 9 === b % 9 ||
  (Math.floor(a / 27) === Math.floor(b / 27) && Math.floor((a % 9) / 3) === Math.floor((b % 9) / 3));

const easeOut = (t: number) => 1 - (1 - t) ** 3;

// Deterministic speckle so the paper is the same on every redraw.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export default function SudokuBoardCanvas(props: SudokuBoardProps) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const [size, setSize] = useState(0);
  const engine = useRef<{
    wake: () => void;
    write: (cell: number) => void;
    sweep: (units: number[][]) => void;
    invalid: (cell: number) => void;
    win: () => void;
    page: () => void;
  } | null>(null);
  const seen = useRef({
    write: props.write?.serial ?? 0,
    sweep: props.sweep?.serial ?? 0,
    invalid: props.invalid?.serial ?? 0,
    win: props.winSerial,
    page: props.pageSerial,
  });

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
    if (!view || size < 60) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    view.width = Math.round(size * dpr);
    view.height = Math.round(size * dpr);
    const ctx = view.getContext('2d');
    if (!ctx) return;
    const L: SudokuBoardLayout = sudokuBoardLayout(size);
    const reduced = () => propsRef.current.reducedMotion;
    const shake = createShake({ reducedMotion: reduced });
    const hitstop = createHitstop({ reducedMotion: reduced });
    const burst = createBurstField(140);

    // The page: paper, speckle, the pressed grid. Drawn once per size.
    const paper = document.createElement('canvas');
    paper.width = view.width;
    paper.height = view.height;
    {
      const x = paper.getContext('2d')!;
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      const g = x.createRadialGradient(size * 0.45, size * 0.35, size * 0.1, size / 2, size / 2, size * 0.78);
      g.addColorStop(0, C.paperHi);
      g.addColorStop(0.6, C.paper);
      g.addColorStop(1, C.paperEdge);
      x.fillStyle = g;
      x.fillRect(0, 0, size, size);
      const r = rng(9);
      for (let i = 0; i < 520; i++) {
        x.fillStyle = r() < 0.5 ? 'rgba(120, 96, 60, 0.07)' : 'rgba(255, 255, 255, 0.35)';
        const s = 0.5 + r() * 1.3;
        x.fillRect(r() * size, r() * size, s, s);
      }
      // Fibres.
      x.strokeStyle = 'rgba(140, 110, 70, 0.06)';
      x.lineWidth = 0.6;
      for (let i = 0; i < 40; i++) {
        const sx = r() * size;
        const sy = r() * size;
        x.beginPath();
        x.moveTo(sx, sy);
        x.quadraticCurveTo(sx + (r() - 0.5) * 14, sy + (r() - 0.5) * 14, sx + (r() - 0.5) * 22, sy + (r() - 0.5) * 22);
        x.stroke();
      }
      const line = (x0: number, y0: number, x1: number, y1: number, w: number, color: string) => {
        x.strokeStyle = color;
        x.lineWidth = w;
        x.beginPath();
        x.moveTo(x0, y0);
        x.lineTo(x1, y1);
        x.stroke();
      };
      const a = L.margin;
      const b = L.margin + L.cell * 9;
      for (let i = 1; i < 9; i++) {
        if (i % 3 === 0) continue;
        const p = a + i * L.cell;
        line(p, a, p, b, L.thin, C.inkSoft);
        line(a, p, b, p, L.thin, C.inkSoft);
      }
      // Letterpress: each heavy line has a pale lip below-right where the paper was pressed.
      for (const i of [0, 3, 6, 9]) {
        const p = a + i * L.cell;
        line(p + 1, a, p + 1, b + 1, L.thick, 'rgba(255, 255, 255, 0.7)');
        line(a, p + 1, b + 1, p + 1, L.thick, 'rgba(255, 255, 255, 0.7)');
      }
      for (const i of [0, 3, 6, 9]) {
        const p = a + i * L.cell;
        const w = i % 9 === 0 ? L.thick * 1.25 : L.thick;
        line(p, a - w / 2, p, b + w / 2, w, C.ink);
        line(a - w / 2, p, b + w / 2, p, w, C.ink);
      }
    }

    let raf = 0;
    let last = 0;
    let clock = 0;
    let disposed = false;
    const writes = new Map<number, number>();
    const strikes = new Map<number, number>();
    const wash = new Map<number, number>(); // cell -> start
    let pageAt = -1e9;

    const givenFont = `700 ${Math.round(L.cell * 0.6)}px Georgia, 'Times New Roman', serif`;
    const penFont = `italic 600 ${Math.round(L.cell * 0.62)}px Georgia, 'Times New Roman', serif`;
    const noteFont = `600 ${Math.max(8, Math.round(L.cell * 0.24))}px ui-sans-serif, system-ui, sans-serif`;

    const frame = (now: number) => {
      raf = 0;
      if (disposed) return;
      const dt = last ? Math.min(50, now - last) : 16;
      last = now;
      const step = hitstop.consume(dt);
      clock += step;
      const p = propsRef.current;
      const off = shake.sample(dt);
      burst.step(step);
      let moving = false;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      ctx.setTransform(dpr, 0, 0, dpr, off.x * dpr, off.y * dpr);
      ctx.drawImage(paper, 0, 0, size, size);

      const sel = p.selected;
      const selValue = sel === null ? null : p.grid[Math.floor(sel / 9)]?.[sel % 9] ?? null;
      const cellFill = (cell: number, color: string, inset = 0) => {
        const o = sudokuCellOrigin(L, cell);
        ctx.fillStyle = color;
        ctx.fillRect(o.x + inset, o.y + inset, L.cell - inset * 2, L.cell - inset * 2);
      };

      // Washes under the ink.
      for (let cell = 0; cell < 81; cell++) {
        const v = p.grid[Math.floor(cell / 9)]?.[cell % 9] ?? null;
        if (!p.hidden) {
          if (sel !== null && cell !== sel && peers(cell, sel)) cellFill(cell, C.peer);
          if (selValue !== null && v === selValue && cell !== sel) cellFill(cell, C.same);
          if (p.wrong[cell]) cellFill(cell, C.wrongWash);
        }
        const ws = wash.get(cell);
        if (ws !== undefined) {
          const t = (clock - ws) / SWEEP_MS;
          if (t >= 1) wash.delete(cell);
          else if (t > 0) {
            const a = Math.sin(Math.PI * t) * 0.42;
            cellFill(cell, `rgba(217, 162, 51, ${a.toFixed(3)})`);
            moving = true;
          } else moving = true;
        }
      }
      if (p.hint && !p.hidden) {
        const pulse = reduced() ? 1 : 0.75 + 0.25 * Math.sin(clock / 260);
        ctx.globalAlpha = pulse;
        p.hint.cells.forEach((cell) => cellFill(cell, C.hintWash));
        ctx.globalAlpha = 1;
        if (!reduced()) moving = true;
      }
      if (sel !== null && !p.hidden) cellFill(sel, C.sel);

      // Digits and notes.
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (!p.hidden) {
        for (let cell = 0; cell < 81; cell++) {
          const r = Math.floor(cell / 9);
          const c = cell % 9;
          const v = p.grid[r]?.[c] ?? null;
          const o = sudokuCellOrigin(L, cell);
          const cx = o.x + L.cell / 2;
          const cy = o.y + L.cell / 2 + L.cell * 0.03;
          if (v !== null) {
            const given = p.givens[r]?.[c] !== null && p.givens[r]?.[c] !== undefined;
            if (given) {
              ctx.font = givenFont;
              ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
              ctx.fillText(String(v), cx + 0.8, cy + 1);
              ctx.fillStyle = C.ink;
              ctx.fillText(String(v), cx, cy);
              continue;
            }
            const bad = p.wrong[cell] || Boolean(p.conflicts[r]?.[c]);
            let scale = 1;
            const w0 = writes.get(cell);
            if (w0 !== undefined) {
              const t = (clock - w0) / WRITE_MS;
              if (t >= 1) writes.delete(cell);
              else {
                scale = 1 + 0.32 * (1 - easeOut(Math.max(0, t)));
                // Ink soaking into the paper.
                ctx.fillStyle = `rgba(29, 79, 159, ${(0.16 * (1 - t)).toFixed(3)})`;
                ctx.beginPath();
                ctx.arc(cx, cy, L.cell * (0.22 + 0.22 * t), 0, Math.PI * 2);
                ctx.fill();
                moving = true;
              }
            }
            let dx = 0;
            const s0 = strikes.get(cell);
            const st = s0 === undefined ? 1 : Math.min(1, (clock - s0) / STRIKE_MS);
            if (s0 !== undefined && st < 1) {
              dx = Math.sin(st * Math.PI * 5) * L.cell * 0.06 * (1 - st);
              moving = true;
            }
            ctx.save();
            ctx.translate(cx + dx, cy);
            ctx.scale(scale, scale);
            ctx.font = penFont;
            ctx.fillStyle = bad ? C.red : C.pen;
            ctx.fillText(String(v), 0, 0);
            ctx.restore();
            if (p.wrong[cell]) {
              // The red-pen strike, drawn left to right.
              const len = (s0 === undefined ? 1 : st) * L.cell * 0.62;
              ctx.strokeStyle = C.red;
              ctx.lineWidth = Math.max(1.5, L.cell * 0.06);
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(o.x + L.cell * 0.19, o.y + L.cell * 0.74);
              ctx.lineTo(o.x + L.cell * 0.19 + len, o.y + L.cell * 0.74 - len * 0.62);
              ctx.stroke();
            }
          } else if (p.notes[cell]) {
            ctx.font = noteFont;
            for (let d = 1; d <= 9; d++) {
              if (!(p.notes[cell] & (1 << d))) continue;
              const nx = o.x + L.cell * (0.2 + ((d - 1) % 3) * 0.3);
              const ny = o.y + L.cell * (0.2 + Math.floor((d - 1) / 3) * 0.3) + 0.5;
              const peerHasSel = selValue === d;
              ctx.fillStyle = peerHasSel ? C.pen : C.pencil;
              ctx.fillText(String(d), nx, ny);
            }
          }
          if (p.hint) {
            for (const e of p.hint.eliminate) {
              if (e.cell !== cell || v !== null) continue;
              const nx = o.x + L.cell * (0.2 + ((e.digit - 1) % 3) * 0.3);
              const ny = o.y + L.cell * (0.2 + Math.floor((e.digit - 1) / 3) * 0.3);
              ctx.strokeStyle = C.red;
              ctx.lineWidth = Math.max(1, L.cell * 0.035);
              ctx.beginPath();
              ctx.moveTo(nx - L.cell * 0.09, ny + L.cell * 0.09);
              ctx.lineTo(nx + L.cell * 0.09, ny - L.cell * 0.09);
              ctx.stroke();
            }
          }
        }
        if (p.hint && p.hint.target !== null) {
          const o = sudokuCellOrigin(L, p.hint.target);
          ctx.strokeStyle = C.target;
          ctx.lineWidth = Math.max(2, L.cell * 0.07);
          ctx.beginPath();
          ctx.ellipse(o.x + L.cell / 2, o.y + L.cell / 2, L.cell * 0.4, L.cell * 0.36, -0.2, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (sel !== null) {
          const o = sudokuCellOrigin(L, sel);
          ctx.strokeStyle = C.pen;
          ctx.lineWidth = Math.max(2, L.cell * 0.06);
          ctx.strokeRect(o.x + 1.5, o.y + 1.5, L.cell - 3, L.cell - 3);
        }
      }

      // A new page slides in over the old one.
      const pt = (clock - pageAt) / PAGE_MS;
      if (pt < 1 && pt >= 0) {
        const e = easeOut(pt);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = C.paper;
        ctx.globalAlpha = 1 - e;
        ctx.fillRect(0, 0, size, size);
        ctx.globalAlpha = 1;
        moving = true;
      }

      burst.forEach((pt2, progress) => {
        ctx.globalAlpha = 1 - progress;
        ctx.fillStyle = pt2.color;
        if (pt2.shape === 'ring') {
          ctx.strokeStyle = pt2.color;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(pt2.x, pt2.y, pt2.size + progress * L.cell * 2, 0, Math.PI * 2);
          ctx.stroke();
        } else if (pt2.shape === 'star') {
          ctx.save();
          ctx.translate(pt2.x, pt2.y);
          ctx.rotate(pt2.rot);
          ctx.fillRect(-pt2.size / 2, -pt2.size / 8, pt2.size, pt2.size / 4);
          ctx.fillRect(-pt2.size / 8, -pt2.size / 2, pt2.size / 4, pt2.size);
          ctx.restore();
        } else {
          ctx.fillRect(pt2.x - pt2.size / 4, pt2.y - pt2.size / 4, pt2.size / 2, pt2.size / 2);
        }
        ctx.globalAlpha = 1;
      });
      if (burst.live > 0) moving = true;

      if (p.dimmed) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = 'rgba(34, 28, 23, 0.28)';
        ctx.fillRect(0, 0, size, size);
      }
      if (moving || shake.active || hitstop.frozen) wake();
      else last = 0;
    };
    const wake = () => {
      if (!raf && !disposed) raf = requestAnimationFrame(frame);
    };
    const center = (cell: number) => {
      const o = sudokuCellOrigin(L, cell);
      return { x: o.x + L.cell / 2, y: o.y + L.cell / 2 };
    };

    engine.current = {
      wake,
      write: (cell) => {
        if (!reduced()) writes.set(cell, clock);
        wake();
      },
      sweep: (units) => {
        units.forEach((cells) => cells.forEach((cell, i) => {
          const start = clock + (reduced() ? 0 : i * SWEEP_STEP_MS);
          const prev = wash.get(cell);
          if (prev === undefined || prev < start) wash.set(cell, start);
        }));
        if (!reduced()) {
          const mid = units[0]?.[4];
          if (mid !== undefined) {
            const c = center(mid);
            burst.emit('sparks', c.x, c.y, [C.gold, '#f3d27a', C.pen], { count: 10, scale: Math.max(0.35, L.cell / 90) });
          }
        }
        wake();
      },
      invalid: (cell) => {
        strikes.set(cell, reduced() ? clock - STRIKE_MS : clock);
        shake.kick(JUICE.shake.light, JUICE.shake.failMs);
        wake();
      },
      win: () => {
        for (let cell = 0; cell < 81; cell++) {
          wash.set(cell, clock + (reduced() ? 0 : 120 + (Math.floor(cell / 9) + (cell % 9)) * 34));
        }
        if (!reduced()) {
          hitstop.trigger(JUICE.hitstop.boss);
          shake.kick(JUICE.shake.heavy, JUICE.shake.durationMs);
          burst.emit('stardust', size / 2, size / 2, [C.gold, C.pen, C.red, '#f3d27a'], { count: 48, scale: Math.max(0.5, size / 420) });
        }
        wake();
      },
      page: () => {
        writes.clear();
        strikes.clear();
        wash.clear();
        pageAt = reduced() ? -1e9 : clock;
        wake();
      },
    };

    // Mouse selects on press. Touch selects on release, and only if the finger did not travel,
    // so panning the zoomed board never picks a cell.
    let touchStart: { x: number; y: number; id: number } | null = null;
    const pick = (e: PointerEvent) => {
      const r = view.getBoundingClientRect();
      const cell = sudokuCellAt(L, ((e.clientX - r.left) / r.width) * size, ((e.clientY - r.top) / r.height) * size);
      if (cell !== null) propsRef.current.onTap(cell);
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') {
        if (e.button === 0) pick(e);
        return;
      }
      touchStart = { x: e.clientX, y: e.clientY, id: e.pointerId };
    };
    const onUp = (e: PointerEvent) => {
      if (!touchStart || touchStart.id !== e.pointerId) return;
      const moved = Math.hypot(e.clientX - touchStart.x, e.clientY - touchStart.y);
      touchStart = null;
      if (moved < 10) pick(e);
    };
    const onCancel = () => { touchStart = null; };
    view.addEventListener('pointerdown', onDown);
    view.addEventListener('pointerup', onUp);
    view.addEventListener('pointercancel', onCancel);
    wake();
    return () => {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      view.removeEventListener('pointerdown', onDown);
      view.removeEventListener('pointerup', onUp);
      view.removeEventListener('pointercancel', onCancel);
      engine.current = null;
    };
  }, [size]);

  useEffect(() => {
    const e = engine.current;
    if (!e) return;
    if (props.pageSerial !== seen.current.page) {
      seen.current.page = props.pageSerial;
      e.page();
    }
    if (props.write && props.write.serial !== seen.current.write) {
      seen.current.write = props.write.serial;
      e.write(props.write.cell);
    }
    if (props.invalid && props.invalid.serial !== seen.current.invalid) {
      seen.current.invalid = props.invalid.serial;
      e.invalid(props.invalid.cell);
    }
    if (props.sweep && props.sweep.serial !== seen.current.sweep) {
      seen.current.sweep = props.sweep.serial;
      e.sweep(props.sweep.units);
    }
    if (props.winSerial !== seen.current.win) {
      seen.current.win = props.winSerial;
      e.win();
    }
    e.wake();
  }, [props.grid, props.notes, props.selected, props.wrong, props.hint, props.write, props.sweep, props.invalid, props.winSerial, props.pageSerial, props.hidden, props.dimmed]);

  return (
    <div ref={boxRef} data-juice="off" className={`${props.zoomed ? "sudoku-board-zoomed" : "sudoku-board"} relative mx-auto touch-manipulation select-none overflow-hidden rounded-lg bg-sudoku-paper shadow-xl`}>
      <canvas ref={viewRef} aria-hidden="true" className="absolute inset-0 size-full" />
      {props.children}
    </div>
  );
}
