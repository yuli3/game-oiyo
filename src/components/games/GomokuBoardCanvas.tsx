import { useEffect, useRef, useState, type ReactNode } from 'react';
import { GOMOKU_SIZE, type GomokuCell } from '../../lib/games/gomoku';
import { JUICE, createHitstop, createShake } from '../../lib/games/juice';
import { GOMOKU_STAR_POINTS, gomokuDrop, gomokuPointCenter, gomokuZoomOrigin, gomokuZoomScale } from '../../lib/games/gomoku-board-geometry';

// ─── Gomoku board on a 2D canvas (2026-12-07, indie bar) ───────────────────────────────────────────────────────────
// Art direction "a kaya board on a rainy veranda": warm kaya wood with a fine straight grain, ink lines and star
// points, slate and shell stones with a soft shadow. It draws and gives feedback only; the rules stay in
// lib/games/gomoku.ts and Gomoku.tsx, which lays its role="grid" of transparent buttons over the canvas for
// pointer, keyboard and screen-reader play.
// Feel: a stone drops in with a small overshoot and a ripple; a four or an open three sends a wider ring; a wrong
// puzzle move flashes a red cross and shakes lightly; five in a row draws an ink stroke through the stones, freezes
// a beat and shakes hard. On phones the aimed point shows a ghost stone with guide lines across the board.
// Reduced motion keeps every mark and drops the movement. The still picture lives on an offscreen canvas redrawn
// only when the board changes; the frame loop runs only while something moves.

export interface GomokuBoardCanvasProps {
  board: readonly GomokuCell[];
  lastMove: number | null;
  /** Stones placed so far; a step of one plays the drop on `lastMove`. */
  moveSerial: number;
  winningLine: readonly number[] | null;
  /** The point a touch tap is aiming at, and whose stone it would be. */
  aim: { index: number; stone: 1 | 2 } | null;
  hint: number | null;
  /** A wrong puzzle move; a new serial replays the flash. */
  wrong: { index: number; serial: number } | null;
  /** A move that made a four or an open three; a new serial plays the ring. */
  threat: { index: number; serial: number } | null;
  dimmed: boolean;
  reducedMotion: boolean;
  /** Touch zoom: the point the board is magnified around (2-3x, so a point is 48 px), or null. */
  zoom: number | null;
  /** The input layer (the role="grid" buttons); it zooms with the board. */
  grid: ReactNode;
  /** Overlays (title, hints, result card); they stay put while zoomed. */
  children: ReactNode;
}

const C = {
  wood: '#dcb468',
  woodLight: '#e8c983',
  woodDark: '#b98c45',
  ink: '#3a2a16',
  slateHi: '#6b6f76',
  slate: '#1d1f23',
  shellHi: '#ffffff',
  shell: '#d9d3c4',
  mark: '#d9480f',
  aim: '#c2410c',
  hint: '#eab308',
  wrong: '#dc2626',
  spark: ['#fbbf24', '#f59e0b', '#fde68a'],
};

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string }
interface Ring { x: number; y: number; start: number; dur: number; width: number; color: string; reach: number }

function grain(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

export default function GomokuBoardCanvas(props: GomokuBoardCanvasProps) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const [size, setSize] = useState(0);
  const zoomRef = useRef<HTMLDivElement | null>(null);
  // Keep the origin while zooming out, so the board shrinks back from where it grew.
  useEffect(() => {
    if (props.zoom !== null && zoomRef.current) zoomRef.current.style.transformOrigin = gomokuZoomOrigin(props.zoom, gomokuZoomScale(size));
  }, [props.zoom, size]);
  const engine = useRef<{ redraw: () => void; wake: () => void; onMove: (prev: number) => void; onWrong: () => void; onThreat: () => void } | null>(null);
  const lastSerial = useRef(props.moveSerial);
  const lastWrong = useRef(props.wrong?.serial ?? 0);
  const lastThreat = useRef(props.threat?.serial ?? 0);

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
    // Touch screens zoom the board 2x to place a stone, so they keep twice the
    // pixels to stay sharp while zoomed.
    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    const dpr = Math.min(coarse ? 4 : 2, (window.devicePixelRatio || 1) * (coarse ? 2 : 1));
    view.width = Math.round(size * dpr);
    view.height = Math.round(size * dpr);
    const vctx = view.getContext('2d');
    const still = document.createElement('canvas');
    still.width = view.width;
    still.height = view.height;
    const sctx = still.getContext('2d');
    if (!vctx || !sctx) return;
    const cell = size / GOMOKU_SIZE;
    const radius = cell * 0.46;
    const reduced = () => propsRef.current.reducedMotion;
    const shake = createShake({ reducedMotion: reduced });
    const hitstop = createHitstop({ reducedMotion: reduced });
    let drop: { index: number; start: number } | null = null;
    let rings: Ring[] = [];
    let particles: Particle[] = [];
    let cross: { index: number; start: number } | null = null;
    let stroke: { start: number } | null = null;
    let clock = 0;
    let raf = 0;
    let lastFrame = 0;
    let idle = 0;
    let disposed = false;

    const drawStone = (ctx: CanvasRenderingContext2D, index: number, stone: 1 | 2, alpha = 1, lift = 0, scale = 1) => {
      const { x, y } = gomokuPointCenter(index, size);
      const r = radius * scale;
      // shadow on the board, further away while the stone is still falling
      ctx.globalAlpha = 0.3 * alpha * (1 - lift * 0.6);
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.ellipse(x + r * (0.12 + lift * 0.3), y + r * (0.16 + lift * 0.45), r * 0.98, r * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = alpha;
      const cy = y - lift * cell * 0.5;
      const g = ctx.createRadialGradient(x - r * 0.35, cy - r * 0.4, r * 0.08, x, cy, r);
      if (stone === 1) {
        g.addColorStop(0, C.slateHi);
        g.addColorStop(0.45, '#2f3237');
        g.addColorStop(1, C.slate);
      } else {
        g.addColorStop(0, C.shellHi);
        g.addColorStop(0.7, '#efebe2');
        g.addColorStop(1, C.shell);
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, cy, r, 0, Math.PI * 2);
      ctx.fill();
      if (stone === 2) {
        // the faint growth lines of a clam-shell stone
        ctx.strokeStyle = 'rgba(160, 150, 130, 0.16)';
        ctx.lineWidth = Math.max(0.5, r * 0.04);
        for (let k = 1; k <= 3; k += 1) {
          ctx.beginPath();
          ctx.arc(x + r * 0.9, cy + r * 0.2, r * (0.5 + k * 0.35), Math.PI * 0.85, Math.PI * 1.25);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    };

    const redraw = () => {
      const p = propsRef.current;
      const ctx = sctx;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // kaya wood: a warm base with fine straight grain
      const base = ctx.createLinearGradient(0, 0, size, size);
      base.addColorStop(0, C.woodLight);
      base.addColorStop(1, C.wood);
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 70; i += 1) {
        const x = grain(i) * size;
        ctx.globalAlpha = 0.05 + grain(i + 99) * 0.08;
        ctx.strokeStyle = C.woodDark;
        ctx.lineWidth = 0.6 + grain(i + 7) * 1.6;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.bezierCurveTo(x + (grain(i + 3) - 0.5) * 14, size * 0.33, x + (grain(i + 5) - 0.5) * 14, size * 0.66, x + (grain(i + 11) - 0.5) * 10, size);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // ink lines and star points
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = Math.max(1, cell * 0.04);
      const first = cell / 2;
      const last = size - cell / 2;
      ctx.beginPath();
      for (let i = 0; i < GOMOKU_SIZE; i += 1) {
        const at = first + i * cell;
        ctx.moveTo(first, at); ctx.lineTo(last, at);
        ctx.moveTo(at, first); ctx.lineTo(at, last);
      }
      ctx.stroke();
      ctx.lineWidth = Math.max(1.5, cell * 0.07);
      ctx.strokeRect(first, first, last - first, last - first);
      ctx.fillStyle = C.ink;
      for (const s of GOMOKU_STAR_POINTS) {
        const { x, y } = gomokuPointCenter(s, size);
        ctx.beginPath();
        ctx.arc(x, y, Math.max(2, cell * 0.1), 0, Math.PI * 2);
        ctx.fill();
      }
      // stones (the falling one is drawn by the frame loop)
      for (let i = 0; i < p.board.length; i += 1) {
        const stone = p.board[i];
        if (stone === null || (drop && drop.index === i)) continue;
        drawStone(ctx, i, stone);
      }
      // last-move mark: a small ring in the stone's centre
      if (p.lastMove !== null && p.board[p.lastMove] !== null && !(drop && drop.index === p.lastMove)) {
        const { x, y } = gomokuPointCenter(p.lastMove, size);
        ctx.strokeStyle = C.mark;
        ctx.lineWidth = Math.max(1.5, cell * 0.08);
        ctx.beginPath();
        ctx.arc(x, y, radius * 0.32, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (p.hint !== null) {
        const { x, y } = gomokuPointCenter(p.hint, size);
        ctx.strokeStyle = C.hint;
        ctx.lineWidth = Math.max(2, cell * 0.12);
        ctx.beginPath();
        ctx.arc(x, y, radius * 0.95, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (p.dimmed) {
        ctx.fillStyle = 'rgba(40, 28, 12, 0.18)';
        ctx.fillRect(0, 0, size, size);
      }
    };

    const burst = (index: number, count: number, colors: readonly string[], speed: number) => {
      if (reduced()) return;
      const { x, y } = gomokuPointCenter(index, size);
      for (let i = 0; i < count; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const v = speed * (0.4 + Math.random() * 0.8);
        particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3, life: 0, max: 420 + Math.random() * 300, size: 1.5 + Math.random() * 2.5, color: colors[i % colors.length] });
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
      const p = propsRef.current;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, view.width, view.height);
      const off = shake.sample(raw);
      ctx.setTransform(dpr, 0, 0, dpr, off.x * dpr, off.y * dpr);
      ctx.drawImage(still, 0, 0, size, size);
      let busy = shake.active || hitstop.frozen;
      // the stone being placed
      if (drop) {
        const stone = p.board[drop.index];
        const d = gomokuDrop(clock - drop.start, reduced());
        if (stone) drawStone(ctx, drop.index, stone, 1, d.lift, d.scale);
        if (d.done) { drop = null; redraw(); } else busy = true;
      }
      // ripples
      if (rings.length) {
        rings = rings.filter((r) => clock - r.start < r.dur);
        for (const r of rings) {
          const k = Math.max(0, clock - r.start) / r.dur;
          ctx.globalAlpha = (1 - k) * 0.7;
          ctx.strokeStyle = r.color;
          ctx.lineWidth = r.width * (1 - k * 0.6);
          ctx.beginPath();
          ctx.arc(r.x, r.y, radius * (1 + k * r.reach), 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        busy = busy || rings.length > 0;
      }
      // the five: an ink stroke through the stones, drawn out over 420 ms, then a soft glow that stays
      const line = p.winningLine;
      if (line && line.length >= 2 && stroke) {
        const ends = [...line].sort((a, b) => a - b);
        const a = gomokuPointCenter(ends[0], size);
        const b = gomokuPointCenter(ends[ends.length - 1], size);
        const k = reduced() ? 1 : Math.min(1, (clock - stroke.start) / 420);
        for (const i of line) {
          const { x, y } = gomokuPointCenter(i, size);
          ctx.globalAlpha = 0.5 * k;
          ctx.strokeStyle = C.hint;
          ctx.lineWidth = Math.max(2, cell * 0.12);
          ctx.beginPath();
          ctx.arc(x, y, radius * 1.02, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 0.85;
        ctx.strokeStyle = C.mark;
        ctx.lineCap = 'round';
        ctx.lineWidth = Math.max(3, cell * 0.16);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k);
        ctx.stroke();
        ctx.lineCap = 'butt';
        ctx.globalAlpha = 1;
        if (k < 1) busy = true;
      }
      // a wrong puzzle move: a red cross that fades
      if (cross) {
        const k = (clock - cross.start) / 520;
        if (k >= 1) cross = null;
        else {
          const { x, y } = gomokuPointCenter(cross.index, size);
          const s = radius * 0.7;
          ctx.globalAlpha = 1 - k;
          ctx.strokeStyle = C.wrong;
          ctx.lineWidth = Math.max(2.5, cell * 0.14);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y + s);
          ctx.moveTo(x + s, y - s); ctx.lineTo(x - s, y + s);
          ctx.stroke();
          ctx.lineCap = 'butt';
          ctx.globalAlpha = 1;
          busy = true;
        }
      }
      // the aimed point on phones: guide lines across the board and a ghost stone
      if (p.aim && p.board[p.aim.index] === null) {
        const { x, y } = gomokuPointCenter(p.aim.index, size);
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = C.aim;
        ctx.lineWidth = Math.max(1, cell * 0.06);
        ctx.setLineDash([cell * 0.25, cell * 0.2]);
        ctx.beginPath();
        ctx.moveTo(cell / 2, y); ctx.lineTo(size - cell / 2, y);
        ctx.moveTo(x, cell / 2); ctx.lineTo(x, size - cell / 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
        drawStone(ctx, p.aim.index, p.aim.stone, 0.6);
        ctx.strokeStyle = C.aim;
        ctx.lineWidth = Math.max(2, cell * 0.1);
        ctx.beginPath();
        ctx.arc(x, y, radius * 1.05, 0, Math.PI * 2);
        ctx.stroke();
      }
      // particles
      if (particles.length) {
        const next: Particle[] = [];
        for (const q of particles) {
          q.life += dt;
          if (q.life >= q.max) continue;
          q.vy += 0.0008 * dt * 60;
          q.x += (q.vx * dt) / 16;
          q.y += (q.vy * dt) / 16;
          ctx.globalAlpha = 1 - q.life / q.max;
          ctx.fillStyle = q.color;
          ctx.beginPath();
          ctx.arc(q.x, q.y, q.size, 0, Math.PI * 2);
          ctx.fill();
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
      if (p.lastMove !== null && p.moveSerial === prev + 1) {
        const { x, y } = gomokuPointCenter(p.lastMove, size);
        if (!reduced()) {
          drop = { index: p.lastMove, start: clock };
          rings.push({ x, y, start: clock + 90, dur: 360, width: Math.max(1.5, cell * 0.06), color: C.ink, reach: 0.6 });
        }
        if (p.winningLine) {
          stroke = { start: clock + 120 };
          hitstop.trigger(JUICE.hitstop.boss);
          shake.kick(JUICE.shake.heavy, JUICE.shake.durationMs * 2);
          for (const i of p.winningLine) burst(i, 6, C.spark, 3);
        }
      }
      if (!p.winningLine) stroke = null;
      else if (!stroke) stroke = { start: clock };
      redraw();
      wake();
    };

    const onWrong = () => {
      const w = propsRef.current.wrong;
      if (!w) return;
      cross = { index: w.index, start: clock };
      shake.kick(JUICE.shake.light, JUICE.shake.durationMs);
      wake();
    };

    const onThreat = () => {
      const t = propsRef.current.threat;
      if (!t || reduced()) return;
      const { x, y } = gomokuPointCenter(t.index, size);
      rings.push({ x, y, start: clock + 60, dur: 700, width: Math.max(2, cell * 0.1), color: C.mark, reach: 1.6 });
      wake();
    };

    engine.current = { redraw, wake, onMove, onWrong, onThreat };
    if (propsRef.current.winningLine) stroke = { start: -1000 };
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
  }, [props.board, props.lastMove, props.moveSerial, props.winningLine, props.aim, props.hint, props.dimmed]);

  useEffect(() => {
    const serial = props.wrong?.serial ?? 0;
    if (serial !== lastWrong.current) {
      lastWrong.current = serial;
      engine.current?.onWrong();
    }
  }, [props.wrong]);

  useEffect(() => {
    const serial = props.threat?.serial ?? 0;
    if (serial !== lastThreat.current) {
      lastThreat.current = serial;
      engine.current?.onThreat();
    }
  }, [props.threat]);

  return (
    <div ref={boxRef} data-juice="off" className="relative -mx-3 aspect-square game-board-fit touch-manipulation select-none overflow-hidden rounded-lg bg-gomoku-wood shadow-2xl sm:mx-0">
      <div
        ref={zoomRef}
        data-zoomed={props.zoom !== null ? String(gomokuZoomScale(size)) : 'false'}
        className="absolute inset-0 transition-transform duration-200 ease-out data-[zoomed=2]:scale-200 data-[zoomed=2.5]:scale-250 data-[zoomed=3]:scale-300 motion-reduce:transition-none"
      >
        <canvas ref={viewRef} aria-hidden="true" className="absolute inset-0 size-full rounded-lg" />
        {props.grid}
      </div>
      {props.children}
    </div>
  );
}
