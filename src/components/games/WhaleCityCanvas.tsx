import { useEffect, useRef, type ReactNode } from 'react';
import { JUICE, createHitstop, createShake } from '../../lib/games/juice';
import {
  WHALE_DUSK as P, whaleAlive, whaleFlood, whaleForecast, whaleNextWave, whalePieceAt, whaleSlotFree, whaleTiltOf,
  type WhaleKind, type WhalePiece, type WhaleRun, type WhaleStage, type WhaleWave,
} from '../../lib/games/whale-city';

// ─── City on a Whale board on a 2D canvas (2026-12-14, indie-bar rebuild) ───────────────────────────────────────
// Art direction "Sea-glass and whale-hide at dusk" (WHALE_DUSK). The top quarter is the sea chart: three frosted
// sea-glass cards for the next three waves, each with a drawn wave mark and a 3x3 map of the plots it floods. Below,
// a whale swims through dusk water; nine riveted deck plates on its back hold plaster cottages with terracotta roofs
// and amber windows, a moss garden, and the teal town hall. Barnacle reefs crust some plates. Plots the next wave
// floods carry sea-glass water and a dashed foam edge (the meaning stays without motion).
// This file draws and animates only: the rules stay in lib/games/whale-city.ts, and WhaleCity.tsx lays a
// role="grid" of nine transparent buttons over the deck plates (the same board rectangle as whaleBoardRect).
// Feel: a picked building lifts; a move slides it; a brace lashes ropes; each wave has its own motion (a sweep from
// the side, water over both ends, a spout up the middle, the deep dive drowning all but the centre, the breath's
// mist). A hit freezes for a beat and shakes; a building that goes under shakes harder.
// prefers-reduced-motion: the component stops the animation loop and paints only when the game changes, with no
// shake, freeze, particles or sliding; every mark (flood edges, rope, cracks, health pips) stays.

export type WhaleBoardEventKind = 'select' | 'move' | 'brace' | 'soothe' | 'undo' | 'deny' | 'wave' | 'start';
export interface WhaleBoardEvent { kind: WhaleBoardEventKind; slot: number; from?: number; serial: number }

export interface WhalePaintInput {
  stage: WhaleStage;
  run: WhaleRun;
  /** Short wave names in the page language, for the chart cards. */
  waveNames: Readonly<Record<WhaleWave, string>>;
  /** The chart card heading for the wave that lands next ("Next"). */
  nextLabel: string;
  selected: number | null;
  focusSlot: number | null;
  pressedSlot: number | null;
  reducedMotion: boolean;
}

export interface WhaleCityCanvasProps extends WhalePaintInput {
  event: WhaleBoardEvent | null;
  /** The input layer (role="grid") and overlays (title, result). */
  children: ReactNode;
}

/** The board rectangle inside a w x h canvas. WhaleCity.tsx places its grid with the same fractions (left-1/8 right-1/8 top-5/16 bottom-1/16). */
export function whaleBoardRect(w: number, h: number) {
  return { x: w / 8, y: (h * 5) / 16, w: (w * 3) / 4, h: (h * 10) / 16 };
}

/** The sea chart strip (top quarter). */
export function whaleChartRect(w: number, h: number) {
  return { x: 0, y: 0, w, h: h / 4 };
}

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; gravity: number }
interface Ring { x: number; y: number; start: number; dur: number; color: string; reach: number }

const MOVE_MS = 240;
const WAVE_MS = 720;
const HIDE_DARK = '#1f333c';
const HIDE_LIGHT = '#5d7a83';
const PLATE = '#7f8f88';
const PLATE_DARK = '#4e5d59';
const WALL_SHADE = '#cdbb98';
const ROOF_DARK = '#8e4228';
const MOSS_DARK = '#3f6b39';
const TEAL_DARK = '#1d5f5a';
const BARNACLE = '#d9cdb6';
const BARNACLE_DARK = '#8a7f6c';

function hash(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

/** A small drawn mark for each wave kind, centred on (x, y) inside a box of size s. */
function drawWaveMark(ctx: CanvasRenderingContext2D, wave: WhaleWave, x: number, y: number, s: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = P.foam;
  ctx.fillStyle = P.foam;
  ctx.lineWidth = Math.max(1.5, s * 0.09);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const curl = (dir: number) => {
    ctx.beginPath();
    ctx.moveTo(-s * 0.4 * dir, s * 0.2);
    ctx.quadraticCurveTo(-s * 0.05 * dir, -s * 0.45, s * 0.35 * dir, -s * 0.05);
    ctx.quadraticCurveTo(s * 0.1 * dir, -s * 0.1, s * 0.12 * dir, s * 0.12);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s * 0.18 * dir, s * 0.2);
    ctx.lineTo(s * 0.42 * dir, s * 0.2);
    ctx.lineTo(s * 0.32 * dir, s * 0.1);
    ctx.stroke();
  };
  switch (wave) {
    case 'breath': {
      // Mist rising from the blowhole.
      ctx.beginPath();
      ctx.moveTo(0, s * 0.35);
      ctx.lineTo(0, -s * 0.05);
      ctx.stroke();
      for (const [dx, dy, r] of [[-0.2, -0.2, 0.12], [0.18, -0.25, 0.13], [0, -0.38, 0.11]] as const) {
        ctx.beginPath();
        ctx.arc(dx * s, dy * s, r * s, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
    case 'left': curl(-1); break;
    case 'right': curl(1); break;
    case 'spout': {
      ctx.beginPath();
      ctx.moveTo(-s * 0.08, s * 0.38);
      ctx.lineTo(-s * 0.04, -s * 0.2);
      ctx.moveTo(s * 0.08, s * 0.38);
      ctx.lineTo(s * 0.04, -s * 0.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-s * 0.3, -s * 0.12);
      ctx.quadraticCurveTo(0, -s * 0.55, s * 0.3, -s * 0.12);
      ctx.stroke();
      break;
    }
    case 'dive':
    case 'deep': {
      // A tail fluke going under, with one or two water lines.
      ctx.beginPath();
      ctx.moveTo(0, s * 0.1);
      ctx.lineTo(0, -s * 0.15);
      ctx.quadraticCurveTo(-s * 0.2, -s * 0.3, -s * 0.38, -s * 0.38);
      ctx.moveTo(0, -s * 0.15);
      ctx.quadraticCurveTo(s * 0.2, -s * 0.3, s * 0.38, -s * 0.38);
      ctx.stroke();
      const lines = wave === 'deep' ? 2 : 1;
      for (let i = 0; i < lines; i += 1) {
        const yy = s * (0.18 + i * 0.16);
        ctx.beginPath();
        ctx.moveTo(-s * 0.42, yy);
        ctx.quadraticCurveTo(-s * 0.21, yy - s * 0.08, 0, yy);
        ctx.quadraticCurveTo(s * 0.21, yy + s * 0.08, s * 0.42, yy);
        ctx.stroke();
      }
      break;
    }
  }
  ctx.restore();
}

/** The board's drawing and effects state, apart from React so a test can paint every stage with a stub context. */
export function createWhalePainter(read: () => WhalePaintInput) {
  const f = {
    particles: [] as Particle[],
    rings: [] as Ring[],
    slide: null as null | { id: number; from: number; start: number },
    wave: null as null | { kind: WhaleWave; flooded: readonly number[]; start: number },
    sinking: [] as { slot: number; kind: WhaleKind; start: number }[],
    clock: 0,
    shake: createShake({ reducedMotion: () => read().reducedMotion }),
    hitstop: createHitstop({ reducedMotion: () => read().reducedMotion }),
    size: { w: 0, h: 0 },
  };

  const board = () => whaleBoardRect(f.size.w, f.size.h);
  const cell = (slot: number) => {
    const b = board();
    const cw = b.w / 3;
    const ch = b.h / 3;
    return { x: b.x + (slot % 3) * cw, y: b.y + Math.floor(slot / 3) * ch, w: cw, h: ch, cx: b.x + (slot % 3 + 0.5) * cw, cy: b.y + (Math.floor(slot / 3) + 0.5) * ch };
  };

  function burst(x: number, y: number, n: number, colors: readonly string[], speed: number, gravity: number, up = false) {
    if (read().reducedMotion) return;
    for (let i = 0; i < n; i += 1) {
      const a = up ? -Math.PI / 2 + (Math.random() - 0.5) * 1.4 : Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.8);
      const max = 380 + Math.random() * 520;
      f.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: max, max, size: 1.2 + Math.random() * 2.4, color: colors[i % colors.length]!, gravity });
    }
  }

  function ring(slot: number, color: string, reach: number, dur = 520) {
    if (read().reducedMotion) return;
    const c = cell(slot);
    f.rings.push({ x: c.cx, y: c.cy, start: f.clock, dur, color, reach: Math.min(c.w, c.h) * reach });
  }

  /** A new board event. Under reduced motion nothing moves: only the state is painted. */
  function onEvent(e: WhaleBoardEvent) {
    const { run, reducedMotion } = read();
    if (reducedMotion) return;
    const c = cell(e.slot);
    switch (e.kind) {
      case 'select':
        ring(e.slot, P.amber, 0.7, 360);
        break;
      case 'move': {
        const p = whalePieceAt(run, e.slot);
        if (p && e.from !== undefined) f.slide = { id: p.id, from: e.from, start: f.clock };
        break;
      }
      case 'brace':
        ring(e.slot, P.amber, 0.8, 420);
        burst(c.cx, c.cy, 8, [P.amber, P.plaster], 0.07, 0.0002);
        break;
      case 'soothe': {
        const b = board();
        burst(b.x + b.w * 1.02, b.y + b.h * 0.5, 14, [P.glass, P.foam], 0.06, -0.00008, true);
        break;
      }
      case 'undo':
        ring(e.slot, P.foam, 0.6, 300);
        break;
      case 'deny':
        ring(e.slot, P.coral, 0.6, 300);
        f.shake.kick(2, 120);
        break;
      case 'start':
        f.shake.kick(JUICE.shake.light, JUICE.shake.durationMs);
        break;
      case 'wave': {
        const last = run.last;
        if (!last) break;
        f.wave = { kind: last.wave, flooded: last.flooded, start: f.clock };
        if (last.wave === 'breath') {
          const b = board();
          burst(b.x + b.w * 1.05, b.y + b.h * 0.42, 30, [P.foam, P.glass], 0.16, 0.00012, true);
        }
        for (const slot of last.flooded) {
          const k = cell(slot);
          burst(k.cx, k.cy, 5, [P.foam, P.glass], 0.08, 0.0003, true);
        }
        for (const id of last.saved) ring(run.pieces[id]!.slot, P.amber, 0.9, 520);
        for (const id of last.hit) {
          const p = run.pieces[id]!;
          const k = cell(p.slot);
          ring(p.slot, P.coral, 1, 640);
          burst(k.cx, k.cy, 14, [P.plaster, P.roof, P.coral], 0.12, 0.0004);
          if (!whaleAlive(p)) f.sinking.push({ slot: p.slot, kind: p.kind, start: f.clock });
        }
        if (last.fallen.some((id) => run.pieces[id]!.kind !== 'garden') || run.phase === 'lost') {
          f.hitstop.trigger(JUICE.hitstop.boss);
          f.shake.kick(JUICE.shake.heavy, JUICE.shake.durationMs + 80);
        } else if (last.hit.length) {
          f.hitstop.trigger(JUICE.hitstop.boss);
          f.shake.kick(JUICE.shake.fail, JUICE.shake.failMs);
        } else {
          f.shake.kick(2, 140);
        }
        if (run.phase === 'arrived') {
          const b = board();
          burst(b.x + b.w / 2, b.y + b.h / 2, 40, [P.amber, P.plaster, P.glass, P.coral], 0.2, -0.00006, true);
        }
        break;
      }
    }
  }

  function drawSea(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, reduced: boolean, phase: WhaleRun['phase']) {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    if (phase === 'arrived') {
      // Sunset harbour.
      sky.addColorStop(0, '#2b2f55');
      sky.addColorStop(0.35, P.coral);
      sky.addColorStop(0.55, P.amber);
      sky.addColorStop(0.62, P.teal);
      sky.addColorStop(1, P.deep);
    } else if (phase === 'lost') {
      // Night sea.
      sky.addColorStop(0, '#060d13');
      sky.addColorStop(0.6, P.night);
      sky.addColorStop(1, '#08141b');
    } else {
      sky.addColorStop(0, P.night);
      sky.addColorStop(0.3, P.deep);
      sky.addColorStop(1, '#10303c');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(-10, -10, w + 20, h + 20);
    if (phase === 'arrived') {
      // Harbour on the horizon: a pier and a lighthouse, then stars.
      const hz = h * 0.6;
      ctx.fillStyle = 'rgba(14,28,38,0.85)';
      ctx.fillRect(0, hz - 6, w * 0.32, 6);
      ctx.fillRect(w * 0.78, hz - 18, 7, 18);
      ctx.beginPath();
      ctx.moveTo(w * 0.775, hz - 18);
      ctx.lineTo(w * 0.7815, hz - 26);
      ctx.lineTo(w * 0.788, hz - 18);
      ctx.fill();
      ctx.fillStyle = P.amber;
      ctx.beginPath();
      ctx.arc(w * 0.7815, hz - 21, 2.2, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 24; i += 1) {
        ctx.fillStyle = `rgba(238,245,239,${0.25 + hash(i * 5) * 0.55})`;
        ctx.fillRect(hash(i * 3 + 1) * w, hash(i * 7 + 2) * h * 0.3, 1.5, 1.5);
      }
    }
    if (phase === 'lost') {
      ctx.fillStyle = 'rgba(238,245,239,0.85)';
      ctx.beginPath();
      ctx.arc(w * 0.84, h * 0.12, Math.max(4, h * 0.035), 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 18; i += 1) {
        const rise = reduced ? 0 : ((t / 30 + hash(i) * h) % h);
        const x = hash(i * 11 + 3) * w;
        const y = h - rise;
        ctx.strokeStyle = 'rgba(143,214,200,0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(x, reduced ? h * (0.4 + hash(i) * 0.55) : y, 1.5 + hash(i * 2) * 3, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Swell lines across the water.
    ctx.strokeStyle = phase === 'lost' ? 'rgba(143,214,200,0.08)' : 'rgba(143,214,200,0.14)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 9; i += 1) {
      const y = h * 0.3 + i * (h * 0.08);
      const drift = reduced ? 0 : Math.sin(t / 1300 + i * 1.3) * 10;
      ctx.beginPath();
      for (let x = -10; x <= w + 10; x += 20) {
        const yy = y + Math.sin((x + drift * 3) / 34 + i) * 2.5;
        if (x === -10) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
  }

  function drawWhale(ctx: CanvasRenderingContext2D, t: number, reduced: boolean, tilt: number) {
    const b = board();
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    const rx = b.w * 0.66;
    const ry = b.h * 0.64;
    const bob = reduced ? 0 : Math.sin(t / 900) * 1.5;
    // Water pressing on the heavier flank.
    if (tilt !== 0) {
      const side = tilt > 0 ? 1 : -1;
      const g = ctx.createRadialGradient(cx + side * rx * 0.9, cy, 2, cx + side * rx * 0.9, cy, rx * 0.6);
      g.addColorStop(0, `rgba(238,245,239,${Math.min(0.35, Math.abs(tilt) * 0.06)})`);
      g.addColorStop(1, 'rgba(238,245,239,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx + side * rx * 0.3 - rx * 0.6, cy - ry, rx * 1.2, ry * 2);
    }
    ctx.save();
    ctx.translate(0, bob);
    // Tail flukes to the left.
    ctx.fillStyle = HIDE_DARK;
    ctx.beginPath();
    ctx.moveTo(cx - rx * 0.92, cy);
    ctx.quadraticCurveTo(cx - rx * 1.12, cy - ry * 0.2, cx - rx * 1.25, cy - ry * 0.55);
    ctx.quadraticCurveTo(cx - rx * 1.05, cy - ry * 0.2, cx - rx * 1.0, cy);
    ctx.quadraticCurveTo(cx - rx * 1.05, cy + ry * 0.2, cx - rx * 1.25, cy + ry * 0.55);
    ctx.quadraticCurveTo(cx - rx * 1.12, cy + ry * 0.2, cx - rx * 0.92, cy);
    ctx.fill();
    // Body: whale hide lit from the upper left.
    const body = ctx.createRadialGradient(cx - rx * 0.3, cy - ry * 0.45, ry * 0.1, cx, cy, rx * 1.05);
    body.addColorStop(0, HIDE_LIGHT);
    body.addColorStop(0.55, P.hide);
    body.addColorStop(1, HIDE_DARK);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    // Head, eye and blowhole on the right.
    ctx.strokeStyle = 'rgba(14,28,38,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(cx + rx * 0.82, cy, rx * 0.12, ry * 0.75, 0, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    ctx.fillStyle = P.night;
    ctx.beginPath();
    ctx.ellipse(cx + rx * 0.9, cy - ry * 0.05, 2.2, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    // Hide texture: pale scars and barnacle specks along the edge.
    for (let i = 0; i < 26; i += 1) {
      const a = hash(i * 13) * Math.PI * 2;
      const r = 0.82 + hash(i * 17) * 0.14;
      ctx.fillStyle = `rgba(217,205,182,${0.25 + hash(i) * 0.3})`;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r, 0.8 + hash(i * 3) * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPlate(ctx: CanvasRenderingContext2D, slot: number, flooded: boolean, reef: boolean, t: number, reduced: boolean, target: boolean) {
    const c = cell(slot);
    const pad = Math.min(c.w, c.h) * 0.06;
    const x = c.x + pad;
    const y = c.y + pad;
    const pw = c.w - pad * 2;
    const ph = c.h - pad * 2;
    const g = ctx.createLinearGradient(x, y, x + pw, y + ph);
    g.addColorStop(0, PLATE);
    g.addColorStop(1, PLATE_DARK);
    ctx.fillStyle = g;
    roundRect(ctx, x, y, pw, ph, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(14,28,38,0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // Rivets.
    ctx.fillStyle = 'rgba(238,245,239,0.35)';
    for (const [rx, ry] of [[0.1, 0.12], [0.9, 0.12], [0.1, 0.88], [0.9, 0.88]] as const) {
      ctx.beginPath();
      ctx.arc(x + pw * rx, y + ph * ry, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    if (reef) {
      // A crust of barnacles: shaded cones with dark mouths.
      for (let i = 0; i < 9; i += 1) {
        const bx = x + pw * (0.18 + hash(slot * 31 + i) * 0.64);
        const by = y + ph * (0.2 + hash(slot * 17 + i * 5) * 0.6);
        const r = Math.min(pw, ph) * (0.08 + hash(i * 7 + slot) * 0.06);
        const bg = ctx.createRadialGradient(bx - r * 0.3, by - r * 0.3, r * 0.1, bx, by, r);
        bg.addColorStop(0, BARNACLE);
        bg.addColorStop(1, BARNACLE_DARK);
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(bx, by, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(14,28,38,0.7)';
        ctx.beginPath();
        ctx.arc(bx, by, r * 0.32, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (flooded) {
      const shimmer = reduced ? 0.5 : 0.5 + 0.2 * Math.sin(t / 380 + slot);
      ctx.fillStyle = `rgba(143,214,200,${0.28 + shimmer * 0.12})`;
      roundRect(ctx, x, y, pw, ph, 6);
      ctx.fill();
      ctx.save();
      ctx.strokeStyle = P.foam;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.lineDashOffset = reduced ? 0 : -t / 60;
      roundRect(ctx, x + 2, y + 2, pw - 4, ph - 4, 5);
      ctx.stroke();
      ctx.restore();
    }
    if (target) {
      ctx.save();
      ctx.strokeStyle = 'rgba(244,187,92,0.85)';
      ctx.lineWidth = 2;
      const s = Math.min(pw, ph) * 0.14;
      ctx.beginPath();
      ctx.moveTo(c.cx - s, c.cy);
      ctx.lineTo(c.cx + s, c.cy);
      ctx.moveTo(c.cx, c.cy - s);
      ctx.lineTo(c.cx, c.cy + s);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawPiece(ctx: CanvasRenderingContext2D, p: Pick<WhalePiece, 'kind' | 'health' | 'braced'>, cx: number, cy: number, size: number, lifted: boolean, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy - (lifted ? 4 : 0));
    // Shadow on the plate.
    ctx.fillStyle = 'rgba(14,28,38,0.35)';
    ctx.beginPath();
    ctx.ellipse(size * 0.06, size * 0.3 + (lifted ? 4 : 0), size * 0.42, size * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    if (p.kind === 'garden') {
      const mound = ctx.createRadialGradient(-size * 0.12, -size * 0.1, size * 0.05, 0, size * 0.05, size * 0.45);
      mound.addColorStop(0, '#94c07f');
      mound.addColorStop(0.6, P.moss);
      mound.addColorStop(1, MOSS_DARK);
      ctx.fillStyle = mound;
      ctx.beginPath();
      ctx.ellipse(0, size * 0.08, size * 0.4, size * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
      for (const [dx, dy, r] of [[-0.18, -0.06, 0.13], [0.12, -0.12, 0.15], [0.02, 0.1, 0.12]] as const) {
        const shrub = ctx.createRadialGradient((dx - 0.05) * size, (dy - 0.05) * size, 1, dx * size, dy * size, r * size);
        shrub.addColorStop(0, '#a9d18f');
        shrub.addColorStop(1, MOSS_DARK);
        ctx.fillStyle = shrub;
        ctx.beginPath();
        ctx.arc(dx * size, dy * size, r * size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = P.coral;
      for (const [dx, dy] of [[-0.28, 0.12], [0.26, 0.06], [0.06, -0.24]] as const) {
        ctx.beginPath();
        ctx.arc(dx * size, dy * size, size * 0.035, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const hall = p.kind === 'hall';
      const bw = size * (hall ? 0.62 : 0.46);
      const bh = size * (hall ? 0.34 : 0.3);
      const side = size * 0.12;
      const by = size * 0.22;
      // Side wall in shade, front wall lit.
      ctx.fillStyle = WALL_SHADE;
      ctx.beginPath();
      ctx.moveTo(bw / 2, by);
      ctx.lineTo(bw / 2 + side, by - side * 0.6);
      ctx.lineTo(bw / 2 + side, by - bh - side * 0.6);
      ctx.lineTo(bw / 2, by - bh);
      ctx.closePath();
      ctx.fill();
      const wall = ctx.createLinearGradient(-bw / 2, 0, bw / 2, 0);
      wall.addColorStop(0, '#fbf2df');
      wall.addColorStop(1, P.plaster);
      ctx.fillStyle = wall;
      ctx.fillRect(-bw / 2, by - bh, bw, bh);
      // Roof: two planes, terracotta (houses) or teal (the hall).
      const roofLight = hall ? P.teal : P.roof;
      const roofDark = hall ? TEAL_DARK : ROOF_DARK;
      const peak = by - bh - size * (hall ? 0.22 : 0.26);
      ctx.fillStyle = roofLight;
      ctx.beginPath();
      ctx.moveTo(-bw / 2 - size * 0.05, by - bh);
      ctx.lineTo(0, peak);
      ctx.lineTo(bw / 2 + size * 0.05, by - bh);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = roofDark;
      ctx.beginPath();
      ctx.moveTo(0, peak);
      ctx.lineTo(bw / 2 + side, peak - side * 0.6 + size * 0.02);
      ctx.lineTo(bw / 2 + side + size * 0.05, by - bh - side * 0.6);
      ctx.lineTo(bw / 2 + size * 0.05, by - bh);
      ctx.closePath();
      ctx.fill();
      if (hall) {
        // Bell tower.
        ctx.fillStyle = P.plaster;
        ctx.fillRect(-size * 0.07, peak - size * 0.16, size * 0.14, size * 0.16);
        ctx.fillStyle = P.amber;
        ctx.beginPath();
        ctx.arc(0, peak - size * 0.09, size * 0.035, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = TEAL_DARK;
        ctx.beginPath();
        ctx.moveTo(-size * 0.09, peak - size * 0.16);
        ctx.lineTo(0, peak - size * 0.26);
        ctx.lineTo(size * 0.09, peak - size * 0.16);
        ctx.fill();
      }
      // Amber windows and a door.
      const windows = hall ? [-0.2, 0.2] : [-0.12];
      for (const wx of windows) {
        const glow = ctx.createRadialGradient(wx * size, by - bh * 0.6, 1, wx * size, by - bh * 0.6, size * 0.12);
        glow.addColorStop(0, 'rgba(244,187,92,0.55)');
        glow.addColorStop(1, 'rgba(244,187,92,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(wx * size - size * 0.12, by - bh * 0.6 - size * 0.12, size * 0.24, size * 0.24);
        ctx.fillStyle = P.amber;
        ctx.fillRect(wx * size - size * 0.045, by - bh * 0.72, size * 0.09, size * 0.08);
      }
      ctx.fillStyle = ROOF_DARK;
      ctx.fillRect((hall ? -0.04 : 0.06) * size, by - bh * 0.55, size * 0.08, bh * 0.55);
      // Cracks for lost health.
      if (p.health < 3) {
        ctx.strokeStyle = 'rgba(14,28,38,0.75)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-bw * 0.3, by - bh);
        ctx.lineTo(-bw * 0.18, by - bh * 0.6);
        ctx.lineTo(-bw * 0.26, by - bh * 0.3);
        if (p.health < 2) {
          ctx.moveTo(bw * 0.38, by - bh * 0.9);
          ctx.lineTo(bw * 0.22, by - bh * 0.5);
          ctx.lineTo(bw * 0.34, by - bh * 0.15);
        }
        ctx.stroke();
      }
    }
    // Rope lashing when braced.
    if (p.braced) {
      ctx.strokeStyle = P.amber;
      ctx.lineWidth = 2;
      const r = size * 0.42;
      ctx.beginPath();
      ctx.moveTo(-r, -r * 0.5);
      ctx.lineTo(r, size * 0.28);
      ctx.moveTo(r, -r * 0.5);
      ctx.lineTo(-r, size * 0.28);
      ctx.stroke();
      ctx.fillStyle = '#7a5a33';
      for (const sx of [-r, r]) {
        ctx.fillRect(sx - 2, -r * 0.5 - 2, 4, size * 0.3);
      }
    }
    // Health pips.
    const pip = Math.max(2.2, size * 0.05);
    for (let i = 0; i < 3; i += 1) {
      const px = (i - 1) * pip * 2.8;
      const py = size * 0.4;
      ctx.beginPath();
      ctx.arc(px, py, pip, 0, Math.PI * 2);
      if (i < p.health) {
        ctx.fillStyle = p.health === 1 ? P.coral : P.amber;
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(14,28,38,0.8)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawChart(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const { stage, run, waveNames, nextLabel } = read();
    const r = whaleChartRect(w, h);
    const waves = whaleForecast(stage, run);
    const gap = 6;
    const cw = (r.w - gap * 4) / 3;
    const chh = r.h - gap * 2;
    ctx.save();
    for (let i = 0; i < 3; i += 1) {
      const x = gap + i * (cw + gap);
      const y = gap;
      const wave = waves[i];
      ctx.fillStyle = i === 0 ? 'rgba(23,54,69,0.96)' : 'rgba(23,54,69,0.82)';
      roundRect(ctx, x, y, cw, chh, 8);
      ctx.fill();
      ctx.strokeStyle = i === 0 ? P.amber : 'rgba(143,214,200,0.45)';
      ctx.lineWidth = i === 0 ? 2 : 1;
      ctx.stroke();
      // Frosted-glass sheen.
      const sheen = ctx.createLinearGradient(x, y, x, y + chh);
      sheen.addColorStop(0, 'rgba(143,214,200,0.16)');
      sheen.addColorStop(0.5, 'rgba(143,214,200,0)');
      ctx.fillStyle = sheen;
      roundRect(ctx, x, y, cw, chh, 8);
      ctx.fill();
      if (!wave) continue;
      const labelH = 15;
      const top = y + 4;
      const avail = chh - labelH - 8;
      const g = Math.max(12, Math.min(avail, cw * 0.42));
      const mx = x + cw * 0.08;
      const my = top + (avail - g) / 2;
      const flood = whaleFlood(wave);
      const t3 = g / 3;
      for (let s = 0; s < 9; s += 1) {
        const sx = mx + (s % 3) * t3;
        const sy = my + Math.floor(s / 3) * t3;
        ctx.fillStyle = stage.reefs.includes(s) ? BARNACLE_DARK : flood.includes(s) ? P.glass : 'rgba(238,245,239,0.16)';
        ctx.fillRect(sx + 1, sy + 1, t3 - 2, t3 - 2);
      }
      const markSize = Math.min(avail, cw - (mx - x) - g - 8);
      if (markSize > 8) drawWaveMark(ctx, wave, mx + g + (x + cw - mx - g) / 2, top + avail / 2, markSize);
      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = i === 0 ? P.amber : P.foam;
      let label = i === 0 ? `${nextLabel}: ${waveNames[wave]}` : waveNames[wave];
      if (ctx.measureText(label).width > cw - 6) label = waveNames[wave];
      while (label.length > 2 && ctx.measureText(label).width > cw - 6) label = `${label.slice(0, -2)}…`;
      ctx.fillText(label, x + cw / 2, y + chh - 5);
    }
    ctx.restore();
  }

  function draw(ctx: CanvasRenderingContext2D, raw: number, dt: number) {
    const input = read();
    const { stage, run, selected, focusSlot, pressedSlot, reducedMotion: reduced } = input;
    const { w, h } = f.size;
    if (w <= 0 || h <= 0) return;
    const t = f.clock;
    const off = f.shake.sample(raw);
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    ctx.translate(off.x, off.y);
    drawSea(ctx, w, h, t, reduced, run.phase);
    drawWhale(ctx, t, reduced, whaleTiltOf(run.pieces));

    const next = whaleNextWave(stage, run);
    const flooded = next ? whaleFlood(next) : [];
    const picked = selected !== null ? run.pieces[selected] : null;
    for (let slot = 0; slot < 9; slot += 1) {
      const target = !!picked && whaleAlive(picked) && run.phase === 'sailing' && whaleSlotFree(stage, run, slot);
      drawPlate(ctx, slot, flooded.includes(slot), stage.reefs.includes(slot), t, reduced, target);
    }

    // The wave in motion: water over the flooded plots, rising then falling, with its own shape per kind.
    const wave = f.wave;
    if (wave) {
      const k = (t - wave.start) / WAVE_MS;
      if (k >= 1) f.wave = null;
      else {
        const env = Math.sin(k * Math.PI);
        const b = board();
        ctx.save();
        if (wave.kind === 'left' || wave.kind === 'right') {
          const dir = wave.kind === 'left' ? 1 : -1;
          const front = wave.kind === 'left' ? b.x - b.w * 0.2 + k * b.w * 0.6 : b.x + b.w * 1.2 - k * b.w * 0.6;
          const g = ctx.createLinearGradient(front - dir * b.w * 0.35, 0, front, 0);
          g.addColorStop(0, 'rgba(143,214,200,0)');
          g.addColorStop(1, `rgba(238,245,239,${0.55 * env})`);
          ctx.fillStyle = g;
          ctx.fillRect(Math.min(front, front - dir * b.w * 0.35), b.y - 6, b.w * 0.35, b.h + 12);
        } else if (wave.kind === 'spout') {
          const c = cell(4);
          const g = ctx.createLinearGradient(0, b.y + b.h, 0, b.y);
          g.addColorStop(0, `rgba(238,245,239,${0.6 * env})`);
          g.addColorStop(1, 'rgba(238,245,239,0)');
          ctx.fillStyle = g;
          ctx.fillRect(c.x + c.w * 0.25, b.y + b.h * (1 - k), c.w * 0.5, b.h * k);
        }
        for (const slot of wave.flooded) {
          const c = cell(slot);
          ctx.fillStyle = wave.kind === 'deep' ? `rgba(14,28,38,${0.45 * env})` : `rgba(143,214,200,${0.5 * env})`;
          ctx.fillRect(c.x, c.y, c.w, c.h);
        }
        ctx.restore();
      }
    }

    // Buildings (alive), sliding into place after a move, sinking after they go under.
    const slide = f.slide;
    if (slide && t - slide.start >= MOVE_MS) f.slide = null;
    for (const p of run.pieces) {
      if (!whaleAlive(p)) continue;
      const c = cell(p.slot);
      let { cx, cy } = c;
      if (f.slide && f.slide.id === p.id) {
        const k = Math.min(1, (t - f.slide.start) / MOVE_MS);
        const e = 1 - (1 - k) * (1 - k);
        const from = cell(f.slide.from);
        cx = from.cx + (c.cx - from.cx) * e;
        cy = from.cy + (c.cy - from.cy) * e - Math.sin(e * Math.PI) * 8;
      }
      const size = Math.min(c.w, c.h) * (pressedSlot === p.slot ? 0.84 : 0.9);
      const isPicked = selected === p.id && run.phase === 'sailing';
      if (isPicked) {
        const glow = ctx.createRadialGradient(c.cx, c.cy, size * 0.2, c.cx, c.cy, size * 0.75);
        glow.addColorStop(0, 'rgba(244,187,92,0.45)');
        glow.addColorStop(1, 'rgba(244,187,92,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(c.x, c.y, c.w, c.h);
        ctx.strokeStyle = P.amber;
        ctx.lineWidth = 2.5;
        roundRect(ctx, c.x + 3, c.y + 3, c.w - 6, c.h - 6, 7);
        ctx.stroke();
      }
      drawPiece(ctx, p, cx, cy, size, isPicked);
    }
    f.sinking = f.sinking.filter((s) => t - s.start < 900);
    for (const s of f.sinking) {
      const c = cell(s.slot);
      const k = (t - s.start) / 900;
      drawPiece(ctx, { kind: s.kind, health: 0, braced: false }, c.cx, c.cy + k * c.h * 0.3, Math.min(c.w, c.h) * 0.9 * (1 - k * 0.4), false, 1 - k);
    }

    // Pressed empty plot and keyboard focus.
    if (pressedSlot !== null && !whalePieceAt(run, pressedSlot)) {
      const c = cell(pressedSlot);
      ctx.fillStyle = 'rgba(238,245,239,0.18)';
      roundRect(ctx, c.x + 4, c.y + 4, c.w - 8, c.h - 8, 6);
      ctx.fill();
    }
    if (focusSlot !== null) {
      const c = cell(focusSlot);
      ctx.save();
      ctx.strokeStyle = P.foam;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([4, 3]);
      roundRect(ctx, c.x + 1.5, c.y + 1.5, c.w - 3, c.h - 3, 8);
      ctx.stroke();
      ctx.restore();
    }

    drawChart(ctx, w, h);

    // Rings and particles (none under reduced motion).
    f.rings = f.rings.filter((r) => t - r.start < r.dur);
    for (const r of f.rings) {
      const k = (t - r.start) / r.dur;
      ctx.save();
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 3 * (1 - k) + 1;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.reach * (0.5 + k * 0.6), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    f.particles = f.particles.filter((p) => p.life > 0);
    for (const p of f.particles) {
      p.life -= dt;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  /** Advances the clocks by a frame (hit-stop freezes the effects, not the rules) and paints it. */
  function frame(ctx: CanvasRenderingContext2D, raw: number) {
    const dt = f.hitstop.consume(raw);
    f.clock += dt;
    draw(ctx, raw, dt);
  }

  function reset() {
    f.particles = [];
    f.rings = [];
    f.slide = null;
    f.wave = null;
    f.sinking = [];
  }

  return { f, onEvent, frame, reset };
}

export default function WhaleCityCanvas({ stage, run, waveNames, nextLabel, selected, focusSlot, pressedSlot, reducedMotion, event, children }: WhaleCityCanvasProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const live = useRef<WhalePaintInput>({ stage, run, waveNames, nextLabel, selected, focusSlot, pressedSlot, reducedMotion });
  live.current = { stage, run, waveNames, nextLabel, selected, focusSlot, pressedSlot, reducedMotion };
  const painterRef = useRef<ReturnType<typeof createWhalePainter> | null>(null);
  if (!painterRef.current) painterRef.current = createWhalePainter(() => live.current);

  useEffect(() => {
    if (event) painterRef.current?.onEvent(event);
  }, [event?.serial]);

  // A new voyage starts with calm water.
  useEffect(() => {
    painterRef.current?.reset();
  }, [stage.key]);

  // Size the canvas to its box (the box has its final size from the server render: no layout shift).
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    const painter = painterRef.current;
    if (!canvas || !wrap || !painter) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctxRef.current = ctx;
    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      painter.f.size = { w: rect.width, h: rect.height };
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      painter.frame(ctx, 0);
    };
    resize();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
    ro?.observe(wrap);
    return () => ro?.disconnect();
  }, []);

  // The animation loop runs only without reduced motion. With it, there is no loop at all: the board is painted
  // once per change of the game (the effect below).
  useEffect(() => {
    const painter = painterRef.current;
    if (reducedMotion || !painter) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const ctx = ctxRef.current;
      if (document.hidden || !ctx) { last = now; return; }
      const raw = Math.min(64, now - last);
      last = now;
      painter.frame(ctx, raw);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reducedMotion]);

  useEffect(() => {
    if (!reducedMotion || !ctxRef.current) return;
    painterRef.current?.frame(ctxRef.current, 0);
  });

  return (
    <div ref={wrapRef} data-juice="off" className="whale-board relative w-full touch-manipulation select-none overflow-hidden rounded-2xl border border-whale-glass/40 bg-whale-deep">
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 size-full" />
      {children}
    </div>
  );
}
