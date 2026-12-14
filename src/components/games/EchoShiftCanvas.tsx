import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { JUICE, createHitstop, createShake } from '../../lib/games/juice';
import { SONAR_VAULT as P, TILE_GLASS, TILE_WALL, echoSees, echoXY, type EchoFloor, type EchoRun } from '../../lib/games/echo-shift';

// ─── Echo Shift board on a 2D canvas (2026-12-14, indie-bar rebuild) ───────────────────────────────────────────────
// Art direction "sonar vault: wet basalt and phosphor teal" (SONAR_VAULT). The floor is wet basalt slabs with a sheen
// on the near edge; walls are raised basalt blocks; glass is a pale, cracked skylight; you are a phosphor-teal light,
// the relic an amber crystal, hunters hooded shapes with ember eyes. Tiles you only remember fade out as afterimages.
// This file draws and animates only: rules stay in lib/games/echo-shift.ts, and EchoShift.tsx keeps the role="grid"
// for keyboard and screen readers.
// Phones: tiles never shrink below 44 px on touch; the board pans to keep you in view, and an edge marker points to
// the exit (and to a remembered relic) when they are off screen.
// Cost: there is no idle loop. The board draws once per change, and runs frames only while something moves (a step,
// a pulse ring, a shake). With reduced motion nothing moves, so every move is exactly one draw.

export type EchoBoardEventKind = 'step' | 'bump' | 'soft' | 'loud' | 'glass' | 'heard' | 'relic' | 'caught' | 'escaped' | 'expired' | 'deny';
export interface EchoBoardEvent { kind: EchoBoardEventKind; serial: number; fromPlayer: number; fromHunters: readonly number[]; /** A hunter heard this move: the edges flash red. */ heard: boolean }

export interface EchoPaintInput {
  floor: EchoFloor;
  run: EchoRun;
  /** Smallest tile size in CSS px: 44 on touch, smaller with a mouse. */
  minCell: number;
  focus: boolean;
  pressedCell: number | null;
  reducedMotion: boolean;
}

const STEP_MS = 130;
const AFTERIMAGE_TURNS = 8;

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; gravity: number }
interface Ring { cell: number; start: number; dur: number; color: string; reach: number; width: number }

function hash(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The board's drawing and effects state, apart from React, so a test can paint every floor with a stub context. */
export function createEchoPainter(read: () => EchoPaintInput) {
  const f = {
    size: { w: 0, h: 0 },
    clock: 0,
    step: null as null | { start: number; fromPlayer: number; fromHunters: readonly number[] },
    rings: [] as Ring[],
    particles: [] as Particle[],
    flash: null as null | { start: number; dur: number; color: string },
    cam: null as null | { x: number; y: number },
    shake: createShake({ reducedMotion: () => read().reducedMotion }),
    hitstop: createHitstop({ reducedMotion: () => read().reducedMotion }),
  };

  /** Tile size and where the board sits: centred when it fits, otherwise panned to keep the player in view. */
  function layout() {
    const { floor, minCell } = read();
    const { w, h } = f.size;
    const cell = Math.max(minCell, Math.min(64, Math.floor(Math.min(w / floor.w, h / floor.h))));
    const bw = cell * floor.w;
    const bh = cell * floor.h;
    return { cell, bw, bh, fitsX: bw <= w, fitsY: bh <= h };
  }

  function tweenK(): number {
    if (!f.step || read().reducedMotion) return 1;
    const k = Math.min(1, (f.clock - f.step.start) / STEP_MS);
    return 1 - (1 - k) * (1 - k);
  }

  /** Where a thing is drawn in board pixels, sliding from its last cell while a step plays. */
  function at(from: number | undefined, to: number, cell: number) {
    const { floor } = read();
    const b = echoXY(floor, to);
    const k = tweenK();
    if (from === undefined || from === to || k >= 1) return { x: (b.x + 0.5) * cell, y: (b.y + 0.5) * cell };
    const a = echoXY(floor, from);
    return { x: (a.x + (b.x - a.x) * k + 0.5) * cell, y: (a.y + (b.y - a.y) * k + 0.5) * cell };
  }

  function cameraTarget(lay: ReturnType<typeof layout>, player: { x: number; y: number }) {
    const { w, h } = f.size;
    return {
      x: lay.fitsX ? (lay.bw - w) / 2 : Math.max(0, Math.min(lay.bw - w, player.x - w / 2)),
      y: lay.fitsY ? (lay.bh - h) / 2 : Math.max(0, Math.min(lay.bh - h, player.y - h / 2)),
    };
  }

  /** The cell under a point on the canvas (CSS px), or -1. */
  function cellAt(px: number, py: number): number {
    const { floor } = read();
    const lay = layout();
    const cam = f.cam ?? { x: 0, y: 0 };
    const x = Math.floor((px + cam.x) / lay.cell);
    const y = Math.floor((py + cam.y) / lay.cell);
    return x < 0 || y < 0 || x >= floor.w || y >= floor.h ? -1 : y * floor.w + x;
  }

  function burst(x: number, y: number, n: number, colors: readonly string[], speed: number, gravity: number, up = false) {
    for (let i = 0; i < n; i += 1) {
      const a = up ? -Math.PI / 2 + (Math.random() - 0.5) * 1.8 : Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.8);
      const max = 380 + Math.random() * 520;
      f.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: max, max, size: 1.5 + Math.random() * 2.5, color: colors[i % colors.length]!, gravity });
    }
  }

  /** A new board event: the step slides, and the marks that go with it (rings, sparks, shake) start. */
  function onEvent(event: EchoBoardEvent) {
    const { run, reducedMotion: reduced, floor } = read();
    const lay = layout();
    const p = echoXY(floor, run.player);
    const px = (p.x + 0.5) * lay.cell;
    const py = (p.y + 0.5) * lay.cell;
    if (!reduced && (event.fromPlayer !== run.player || event.fromHunters.some((h, i) => h !== run.hunters[i]?.pos))) {
      f.step = { start: f.clock, fromPlayer: event.fromPlayer, fromHunters: event.fromHunters };
    } else {
      f.step = null;
    }
    if (reduced) return; // Reduced motion: the lit tiles, colours and the status line carry the meaning.
    if (event.heard) f.flash = { start: f.clock, dur: 520, color: P.alarm };
    const ring = (color: string, reach: number, dur: number, width = 3) => f.rings.push({ cell: run.player, start: f.clock, dur, color, reach: reach * lay.cell, width });
    switch (event.kind) {
      case 'soft':
        ring(P.phosphor, 3.5, 520);
        break;
      case 'loud':
        ring(P.phosphor, Math.hypot(floor.w, floor.h), 900, 4);
        ring(P.mist, 2.2, 500, 2);
        f.shake.kick(JUICE.shake.light, JUICE.shake.durationMs);
        break;
      case 'glass':
        ring(P.glass, 4, 420, 2);
        burst(px, py, 10, [P.glass, P.mist], 0.08, 0.0002);
        f.shake.kick(2, 120);
        break;
      case 'relic':
        ring(P.amber, 1.8, 600);
        burst(px, py, 18, [P.amber, P.mist], 0.11, -0.00004, true);
        break;
      case 'bump':
        f.shake.kick(2, 110);
        break;
      case 'deny':
        ring(P.wet, 1, 260, 2);
        break;
      case 'caught':
        ring(P.alarm, 2.6, 900, 4);
        burst(px, py, 34, [P.alarm, '#7a1f17', P.abyss], 0.2, 0.0004);
        f.flash = { start: f.clock, dur: 900, color: P.alarm };
        f.hitstop.trigger(JUICE.hitstop.boss);
        f.shake.kick(JUICE.shake.fail, JUICE.shake.failMs);
        break;
      case 'expired':
        ring(P.wet, 3, 900, 3);
        f.hitstop.trigger(JUICE.hitstop.hit);
        f.shake.kick(JUICE.shake.light, JUICE.shake.durationMs);
        break;
      case 'escaped':
        ring(P.phosphor, 3.4, 1000, 4);
        ring(P.amber, 2.2, 700);
        burst(px, py, 40, [P.phosphor, P.mist, P.amber], 0.22, -0.00008, true);
        f.hitstop.trigger(65);
        f.shake.kick(JUICE.shake.light, JUICE.shake.durationMs);
        break;
      default:
        break;
    }
  }

  /** True while something still moves, so the component keeps asking for frames; false = the board is still. */
  function busy(): boolean {
    if (read().reducedMotion) return false;
    const camMoving = (() => {
      if (!f.cam) return false;
      const lay = layout();
      const t = cameraTarget(lay, at(undefined, read().run.player, lay.cell));
      return Math.abs(t.x - f.cam.x) > 0.5 || Math.abs(t.y - f.cam.y) > 0.5;
    })();
    return (f.step !== null && tweenK() < 1) || f.rings.length > 0 || f.particles.length > 0 || f.flash !== null || f.shake.active || f.hitstop.frozen || camMoving;
  }

  function drawTile(ctx: CanvasRenderingContext2D, kind: number, x: number, y: number, s: number, c: number) {
    if (kind === TILE_WALL) {
      // A raised basalt block: lit top, darker face toward you, a wet highlight on the top edge.
      const top = ctx.createLinearGradient(x, y, x + s, y + s);
      top.addColorStop(0, '#3d535d');
      top.addColorStop(1, P.slate);
      ctx.fillStyle = top;
      ctx.fillRect(x + 1, y + 1, s - 2, s * 0.72);
      ctx.fillStyle = '#0d151a';
      ctx.fillRect(x + 1, y + 1 + s * 0.72, s - 2, s * 0.28 - 2);
      ctx.fillStyle = 'rgba(210,245,236,0.22)';
      ctx.fillRect(x + 2, y + 2, s - 4, 1.5);
      return;
    }
    if (kind === TILE_GLASS) {
      const g = ctx.createLinearGradient(x, y, x + s, y + s);
      g.addColorStop(0, 'rgba(156,216,255,0.42)');
      g.addColorStop(1, 'rgba(60,110,140,0.35)');
      ctx.fillStyle = '#0e1a22';
      ctx.fillRect(x + 1, y + 1, s - 2, s - 2);
      ctx.fillStyle = g;
      ctx.fillRect(x + 2, y + 2, s - 4, s - 4);
      // Cracks, the same on every draw.
      ctx.strokeStyle = 'rgba(210,245,236,0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const cx = x + s * (0.3 + 0.4 * hash(c));
      const cy = y + s * (0.3 + 0.4 * hash(c + 7));
      for (let k = 0; k < 4; k += 1) {
        const a = hash(c * 5 + k) * Math.PI * 2;
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * s * 0.42, cy + Math.sin(a) * s * 0.42);
      }
      ctx.stroke();
      return;
    }
    // Wet basalt slab: dark stone, a sheen across the top-left, a shadow on the far edge.
    const g = ctx.createLinearGradient(x, y, x + s, y + s);
    g.addColorStop(0, '#22323a');
    g.addColorStop(0.6, P.basalt);
    g.addColorStop(1, '#101a1f');
    ctx.fillStyle = g;
    ctx.fillRect(x + 1, y + 1, s - 2, s - 2);
    ctx.fillStyle = 'rgba(91,127,138,0.35)';
    ctx.fillRect(x + 2, y + 2, s - 4, 1);
    ctx.fillRect(x + 2, y + 2, 1, s - 4);
    if (hash(c * 3) < 0.35) {
      // A puddle catching the light.
      ctx.fillStyle = 'rgba(91,127,138,0.18)';
      ctx.beginPath();
      ctx.ellipse(x + s * (0.35 + 0.3 * hash(c)), y + s * (0.4 + 0.3 * hash(c + 1)), s * 0.2, s * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawRelic(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
    const glow = ctx.createRadialGradient(x, y, s * 0.05, x, y, s * 0.7);
    glow.addColorStop(0, 'rgba(245,184,74,0.55)');
    glow.addColorStop(1, 'rgba(245,184,74,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, s * 0.7, 0, Math.PI * 2);
    ctx.fill();
    const r = s * 0.28;
    ctx.fillStyle = P.amber;
    ctx.beginPath();
    ctx.moveTo(x, y - r * 1.2);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y + r * 1.2);
    ctx.lineTo(x - r, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffe2a6';
    ctx.beginPath();
    ctx.moveTo(x, y - r * 1.2);
    ctx.lineTo(x - r, y);
    ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a8701f';
    ctx.beginPath();
    ctx.moveTo(x, y + r * 1.2);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
  }

  function drawExit(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, open: boolean) {
    // A round floor hatch with a phosphor rim; it brightens once you carry the relic.
    ctx.save();
    ctx.globalAlpha = open ? 1 : 0.7;
    ctx.fillStyle = '#0a1418';
    ctx.beginPath();
    ctx.arc(x, y, s * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = P.phosphor;
    ctx.lineWidth = open ? 3 : 2;
    ctx.stroke();
    ctx.strokeStyle = open ? P.mist : P.wet;
    ctx.lineWidth = 1.5;
    for (let k = 0; k < 4; k += 1) {
      const a = (k * Math.PI) / 2 + Math.PI / 4;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * s * 0.12, y + Math.sin(a) * s * 0.12);
      ctx.lineTo(x + Math.cos(a) * s * 0.28, y + Math.sin(a) * s * 0.28);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawHunter(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, alert: boolean) {
    const glow = ctx.createRadialGradient(x, y, s * 0.1, x, y, s * 0.75);
    glow.addColorStop(0, alert ? 'rgba(255,111,94,0.5)' : 'rgba(255,111,94,0.28)');
    glow.addColorStop(1, 'rgba(255,111,94,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, s * 0.75, 0, Math.PI * 2);
    ctx.fill();
    // A hooded body: dark cloth, lit from the upper left.
    const body = ctx.createLinearGradient(x - s * 0.3, y - s * 0.35, x + s * 0.3, y + s * 0.35);
    body.addColorStop(0, '#4a2a2a');
    body.addColorStop(1, '#170b0b');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(x, y - s * 0.38);
    ctx.quadraticCurveTo(x + s * 0.34, y - s * 0.2, x + s * 0.3, y + s * 0.34);
    ctx.lineTo(x - s * 0.3, y + s * 0.34);
    ctx.quadraticCurveTo(x - s * 0.34, y - s * 0.2, x, y - s * 0.38);
    ctx.fill();
    ctx.strokeStyle = P.alarm;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = alert ? '#ffd2c8' : P.alarm;
    ctx.beginPath();
    ctx.arc(x - s * 0.09, y - s * 0.08, s * 0.045, 0, Math.PI * 2);
    ctx.arc(x + s * 0.09, y - s * 0.08, s * 0.045, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlayer(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, carrying: boolean, focus: boolean) {
    const glow = ctx.createRadialGradient(x, y, s * 0.1, x, y, s * 1.3);
    glow.addColorStop(0, 'rgba(63,232,196,0.32)');
    glow.addColorStop(1, 'rgba(63,232,196,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, s * 1.3, 0, Math.PI * 2);
    ctx.fill();
    const orb = ctx.createRadialGradient(x - s * 0.08, y - s * 0.1, s * 0.03, x, y, s * 0.3);
    orb.addColorStop(0, '#effffb');
    orb.addColorStop(0.45, P.phosphor);
    orb.addColorStop(1, '#127a66');
    ctx.fillStyle = orb;
    ctx.beginPath();
    ctx.arc(x, y, s * 0.27, 0, Math.PI * 2);
    ctx.fill();
    if (carrying) {
      ctx.fillStyle = P.amber;
      ctx.beginPath();
      ctx.moveTo(x + s * 0.24, y - s * 0.34);
      ctx.lineTo(x + s * 0.34, y - s * 0.22);
      ctx.lineTo(x + s * 0.24, y - s * 0.1);
      ctx.lineTo(x + s * 0.14, y - s * 0.22);
      ctx.closePath();
      ctx.fill();
    }
    if (focus) {
      ctx.save();
      ctx.strokeStyle = P.mist;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(x, y, s * 0.44, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  /** An arrow on the board's edge pointing at a cell that is off screen. */
  function edgeMarker(ctx: CanvasRenderingContext2D, tx: number, ty: number, color: string, glyph: 'exit' | 'relic') {
    const { w, h } = f.size;
    const m = 18;
    if (tx >= 0 && ty >= 0 && tx <= w && ty <= h) return;
    const cx = w / 2;
    const cy = h / 2;
    const dx = tx - cx;
    const dy = ty - cy;
    const k = Math.min((w / 2 - m) / Math.max(1e-6, Math.abs(dx)), (h / 2 - m) / Math.max(1e-6, Math.abs(dy)));
    const x = cx + dx * k;
    const y = cy + dy * k;
    const a = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(5,9,12,0.82)';
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
    if (glyph === 'exit') {
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(5, 0);
      ctx.lineTo(0, 6);
      ctx.lineTo(-5, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.rotate(a);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(15, -6);
    ctx.lineTo(15, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function draw(ctx: CanvasRenderingContext2D, raw: number, dt: number) {
    const { floor, run, focus, pressedCell, reducedMotion: reduced } = read();
    const { w, h } = f.size;
    if (w <= 0 || h <= 0) return;
    const lay = layout();
    const s = lay.cell;
    const player = at(f.step?.fromPlayer, run.player, s);
    const target = cameraTarget(lay, player);
    if (!f.cam || reduced) f.cam = { ...target };
    else {
      const k = Math.min(1, dt / 90);
      f.cam = { x: f.cam.x + (target.x - f.cam.x) * k, y: f.cam.y + (target.y - f.cam.y) * k };
    }
    const off = f.shake.sample(raw);
    const ox = Math.round(-f.cam.x + off.x);
    const oy = Math.round(-f.cam.y + off.y);
    ctx.save();
    ctx.fillStyle = P.abyss;
    ctx.fillRect(0, 0, w, h);
    ctx.translate(ox, oy);

    const x0 = Math.max(0, Math.floor(-ox / s));
    const y0 = Math.max(0, Math.floor(-oy / s));
    const x1 = Math.min(floor.w - 1, Math.ceil((w - ox) / s));
    const y1 = Math.min(floor.h - 1, Math.ceil((h - oy) / s));
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const c = y * floor.w + x;
        const visible = echoSees(floor, run, c);
        const age = run.seen[c]! < 0 ? Infinity : run.turn - run.seen[c]!;
        const alpha = visible ? 1 : age < AFTERIMAGE_TURNS ? 0.34 * (1 - age / AFTERIMAGE_TURNS) : 0;
        if (alpha <= 0) continue;
        ctx.globalAlpha = alpha;
        drawTile(ctx, floor.tiles[c]!, x * s, y * s, s, c);
        if (c === floor.relic && !run.carrying) drawRelic(ctx, (x + 0.5) * s, (y + 0.5) * s, s);
      }
    }
    ctx.globalAlpha = 1;
    // The pulse's reach while it stays lit: a thin phosphor edge around the lit area.
    if (run.turn <= run.litUntil && run.lit.length && run.lit.length < floor.tiles.length) {
      ctx.strokeStyle = 'rgba(63,232,196,0.22)';
      ctx.lineWidth = 1;
      const lit = new Set(run.lit);
      ctx.beginPath();
      for (const c of run.lit) {
        const { x, y } = echoXY(floor, c);
        if (!lit.has(c - floor.w) || y === 0) { ctx.moveTo(x * s, y * s); ctx.lineTo((x + 1) * s, y * s); }
        if (!lit.has(c + floor.w)) { ctx.moveTo(x * s, (y + 1) * s); ctx.lineTo((x + 1) * s, (y + 1) * s); }
        if (!lit.has(c - 1) || x === 0) { ctx.moveTo(x * s, y * s); ctx.lineTo(x * s, (y + 1) * s); }
        if (!lit.has(c + 1) || x === floor.w - 1) { ctx.moveTo((x + 1) * s, y * s); ctx.lineTo((x + 1) * s, (y + 1) * s); }
      }
      ctx.stroke();
    }
    // The exit is a beacon: always shown, so you know where to come back to.
    const ex = echoXY(floor, floor.exit);
    drawExit(ctx, (ex.x + 0.5) * s, (ex.y + 0.5) * s, s, run.carrying);
    if (pressedCell !== null && pressedCell >= 0) {
      const pc = echoXY(floor, pressedCell);
      ctx.strokeStyle = P.mist;
      ctx.lineWidth = 2;
      ctx.strokeRect(pc.x * s + 3, pc.y * s + 3, s - 6, s - 6);
    }
    run.hunters.forEach((hunter, i) => {
      if (!echoSees(floor, run, hunter.pos) && run.phase === 'playing') return;
      const p = at(f.step?.fromHunters[i], hunter.pos, s);
      drawHunter(ctx, p.x, p.y, s, hunter.alert > 0);
    });
    drawPlayer(ctx, player.x, player.y, s, run.carrying, focus);

    // Rings and sparks.
    f.rings = f.rings.filter((ring) => f.clock - ring.start < ring.dur);
    for (const ring of f.rings) {
      const k = (f.clock - ring.start) / ring.dur;
      ctx.save();
      ctx.globalAlpha = (1 - k) * 0.9;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = ring.width * (1 - k) + 1;
      ctx.beginPath();
      ctx.arc(player.x, player.y, Math.max(1, ring.reach * (0.15 + 0.85 * k)), 0, Math.PI * 2);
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

    // Edge markers (screen space): the exit always, the relic while you remember where it is.
    ctx.save();
    const camX = f.cam.x;
    const camY = f.cam.y;
    edgeMarker(ctx, (ex.x + 0.5) * s - camX, (ex.y + 0.5) * s - camY, P.phosphor, 'exit');
    const relicAge = run.seen[floor.relic]! < 0 ? Infinity : run.turn - run.seen[floor.relic]!;
    if (!run.carrying && relicAge < AFTERIMAGE_TURNS) {
      const rc = echoXY(floor, floor.relic);
      edgeMarker(ctx, (rc.x + 0.5) * s - camX, (rc.y + 0.5) * s - camY, P.amber, 'relic');
    }
    // A red flash at the edges when a hunter hears you.
    if (f.flash) {
      const k = (f.clock - f.flash.start) / f.flash.dur;
      if (k >= 1) f.flash = null;
      else {
        const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
        g.addColorStop(0, 'rgba(255,111,94,0)');
        g.addColorStop(1, `rgba(255,111,94,${0.45 * (1 - k)})`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
    }
    ctx.restore();
    if (f.step && tweenK() >= 1) f.step = null;
  }

  /** Advances the clocks by a frame (hit-stop freezes the effects, not the rules) and paints it. */
  function frame(ctx: CanvasRenderingContext2D, raw: number) {
    const dt = f.hitstop.consume(raw);
    f.clock += dt;
    draw(ctx, raw, dt);
  }

  function reset() {
    f.step = null;
    f.rings = [];
    f.particles = [];
    f.flash = null;
    f.cam = null;
  }

  return { f, onEvent, frame, busy, reset, cellAt, layout };
}

export interface EchoShiftCanvasProps extends EchoPaintInput {
  event: EchoBoardEvent | null;
  onCellTap: (cell: number) => void;
  onPress: (cell: number | null) => void;
  /** Overlays (title, result). */
  children?: ReactNode;
}

export default function EchoShiftCanvas({ floor, run, minCell, focus, pressedCell, reducedMotion, event, onCellTap, onPress, children }: EchoShiftCanvasProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const live = useRef<EchoPaintInput>({ floor, run, minCell, focus, pressedCell, reducedMotion });
  live.current = { floor, run, minCell, focus, pressedCell, reducedMotion };
  const painterRef = useRef<ReturnType<typeof createEchoPainter> | null>(null);
  if (!painterRef.current) painterRef.current = createEchoPainter(() => live.current);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const raf = useRef(0);
  const last = useRef(0);

  // Draw on demand: one frame now, more only while the painter says something is still moving.
  const request = useCallback(() => {
    if (raf.current || typeof window === 'undefined') return;
    raf.current = window.requestAnimationFrame((now) => {
      raf.current = 0;
      const ctx = ctxRef.current;
      const painter = painterRef.current;
      if (!ctx || !painter) return;
      const raw = last.current ? Math.min(64, now - last.current) : 16;
      painter.frame(ctx, raw);
      if (painter.busy() && !document.hidden) { last.current = now; request(); } else last.current = 0;
    });
  }, []);

  useEffect(() => {
    if (event) { painterRef.current?.onEvent(event); request(); }
  }, [event?.serial]);

  // A new floor starts with a clean board and the camera on you.
  useEffect(() => {
    painterRef.current?.reset();
    request();
  }, [floor.key]);

  useEffect(() => { request(); }, [run, minCell, focus, pressedCell, reducedMotion, request]);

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
      painter.f.cam = null;
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      request();
    };
    resize();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
    ro?.observe(wrap);
    return () => {
      ro?.disconnect();
      if (raf.current) window.cancelAnimationFrame(raf.current);
      raf.current = 0;
    };
  }, [request]);

  const cellFrom = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return painterRef.current?.cellAt(e.clientX - rect.left, e.clientY - rect.top) ?? -1;
  };

  return (
    <div
      ref={wrapRef}
      data-juice="off"
      className="relative aspect-square w-full cursor-pointer touch-manipulation select-none overflow-hidden rounded-2xl border border-sonar-wet/40 bg-sonar-abyss"
      onPointerDown={(e) => { if (e.target === e.currentTarget || e.target === canvasRef.current) onPress(cellFrom(e)); }}
      onPointerUp={(e) => {
        if (e.target !== e.currentTarget && e.target !== canvasRef.current) return;
        onPress(null);
        const cell = cellFrom(e);
        if (cell >= 0) onCellTap(cell);
      }}
      onPointerLeave={() => onPress(null)}
      onPointerCancel={() => onPress(null)}
    >
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 size-full" />
      {children}
    </div>
  );
}
