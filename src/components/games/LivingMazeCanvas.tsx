import { useEffect, useRef, type ReactNode } from 'react';
import { JUICE, createHitstop, createShake } from '../../lib/games/juice';
import {
  LIVING_H,
  LIVING_STRESS_MAX,
  LIVING_TIDE_PERIOD,
  LIVING_W,
  WET_SLATE as P,
  canStep,
  gateOpen,
  livingTile,
  type LivingKind,
  type LivingRun,
  type LivingStage,
} from '../../lib/games/living-maze';

// ─── Living Maze board on a 2D canvas (2026-12-14, indie-bar rebuild) ───────────────────────────────────────────
// Art direction "moss-lit catacomb: wet slate and glow-moss" (WET_SLATE). Floors are wet slate flags with a sheen,
// rock is raised stone with a lit top and a dark foot, and every living wall is a stone face with eyes that blink:
// gold moth-wing veins (wants light), lilac closed eyes (wants quiet), copper ear spiral (wants a shout) and blue
// waves with a breath gauge (breathes on its own). A wall nobody has listened to yet shows grey veins and a
// question curl. The lantern-bearer carries a pool of light that grows with the light they hold; tension reddens
// the edges as the maze leans in. This file draws and animates only: the rules stay in lib/games/living-maze.ts and
// LivingMaze.tsx lays a role="grid" of transparent buttons over the canvas (the same 7×7 cells).
// Feel: the bearer slides a tile; an opening wall peels back with sparks in its colour; a refusal flushes rose and
// shakes; a shout sends a ring out and slammed walls thud; moss sparkles; the end freezes a beat (hit-stop), then
// the walls close in (fail) or daylight floods the arch (clear). Reduced motion stops the animation loop: the board
// is painted once per change and keeps every mark (rings, colours, gauges), without movement.

export type LivingBoardEventKind = 'move' | 'moss' | 'observe' | 'open' | 'refuse' | 'hush' | 'wait' | 'shout' | 'deny' | 'fail' | 'clear';
export interface LivingBoardEvent {
  kind: LivingBoardEventKind;
  from: { x: number; y: number };
  to: { x: number; y: number };
  /** Walls this event opened, slammed, or was aimed at. */
  opened: readonly number[];
  slammed: readonly number[];
  gate: number;
  serial: number;
}

export interface LivingPaintInput {
  stage: LivingStage;
  run: LivingRun;
  /** Which walls the player knows (this run or the maze's memory). */
  known: readonly boolean[];
  focus: { x: number; y: number } | null;
  pressed: { x: number; y: number } | null;
  target: number;
  reducedMotion: boolean;
}

export interface LivingMazeCanvasProps extends LivingPaintInput {
  event: LivingBoardEvent | null;
  /** The input layer (role="grid") and overlays (title, result). */
  children: ReactNode;
}

const SLIDE_MS = 150;

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; gravity: number }
interface Ring { x: number; y: number; start: number; dur: number; color: string; reach: number; width: number }

export const KIND_COLOR: Record<LivingKind, string> = { moth: P.glow, sleeper: P.lilac, echo: P.copper, tide: P.tide };

function hash(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k))));
  return `rgb(${ch((n >> 16) & 255)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}

function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** The temperament mark on a wall's face, centred at 0,0 in a cell of size s. */
function drawMark(ctx: CanvasRenderingContext2D, kind: LivingKind | null, s: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.5, s * 0.05);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const y0 = s * 0.14;
  switch (kind) {
    case 'moth': {
      // Two wings and a body.
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0, y0);
        ctx.quadraticCurveTo(side * s * 0.3, y0 - s * 0.2, side * s * 0.24, y0 + s * 0.04);
        ctx.quadraticCurveTo(side * s * 0.2, y0 + s * 0.16, 0, y0 + s * 0.06);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.moveTo(0, y0 - s * 0.08);
      ctx.lineTo(0, y0 + s * 0.14);
      ctx.stroke();
      break;
    }
    case 'sleeper': {
      ctx.font = `800 ${Math.round(s * 0.2)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('z', -s * 0.07, y0 + s * 0.06);
      ctx.font = `800 ${Math.round(s * 0.14)}px system-ui, sans-serif`;
      ctx.fillText('z', s * 0.1, y0 - s * 0.04);
      break;
    }
    case 'echo': {
      // An ear spiral.
      ctx.beginPath();
      for (let i = 0; i <= 28; i += 1) {
        const a = i * 0.42;
        const r = s * 0.02 + i * s * 0.006;
        const x = Math.cos(a) * r;
        const y = y0 + s * 0.04 + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      break;
    }
    case 'tide': {
      for (const k of [-0.06, 0.08]) {
        ctx.beginPath();
        for (let i = 0; i <= 12; i += 1) {
          const x = -s * 0.22 + (i / 12) * s * 0.44;
          const y = y0 + s * k + Math.sin(i * 1.05) * s * 0.035;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      break;
    }
    default: {
      // Unknown: a question curl.
      ctx.beginPath();
      ctx.arc(0, y0 - s * 0.02, s * 0.08, Math.PI * 1.1, Math.PI * 2.35);
      ctx.lineTo(0, y0 + s * 0.08);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, y0 + s * 0.15, s * 0.022, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** The board's drawing and effects state, apart from React so a test can paint every stage with a stub context. */
export function createLivingPainter(read: () => LivingPaintInput) {
  const f = {
    slide: null as null | { from: { x: number; y: number }; to: { x: number; y: number }; start: number },
    particles: [] as Particle[],
    rings: [] as Ring[],
    flash: new Map<number, { start: number; color: string }>(),
    close: null as null | { start: number },
    dawn: null as null | { start: number },
    clock: 0,
    shake: createShake({ reducedMotion: () => read().reducedMotion }),
    hitstop: createHitstop({ reducedMotion: () => read().reducedMotion }),
    size: { w: 0, h: 0 },
  };

  const cellSize = () => Math.min(f.size.w / LIVING_W, f.size.h / LIVING_H);
  const centre = (x: number, y: number) => {
    const c = cellSize();
    return { x: (x + 0.5) * c, y: (y + 0.5) * c };
  };

  function burst(x: number, y: number, n: number, colors: readonly string[], speed: number, gravity: number, up = false) {
    if (read().reducedMotion) return;
    for (let i = 0; i < n; i += 1) {
      const a = up ? -Math.PI / 2 + (Math.random() - 0.5) * 1.8 : Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.8);
      const max = 380 + Math.random() * 520;
      f.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: max, max, size: 1.2 + Math.random() * 2.4, color: colors[i % colors.length]!, gravity });
    }
  }

  function ring(x: number, y: number, color: string, reach: number, dur = 520, width = 3) {
    f.rings.push({ x, y, start: f.clock, dur, color, reach, width });
  }

  function onEvent(e: LivingBoardEvent) {
    const { stage } = read();
    const c = cellSize();
    const at = centre(e.to.x, e.to.y);
    const reduced = read().reducedMotion;
    if ((e.kind === 'move' || e.kind === 'moss' || e.kind === 'clear') && (e.from.x !== e.to.x || e.from.y !== e.to.y) && !reduced) {
      f.slide = { from: e.from, to: e.to, start: f.clock };
    }
    for (const g of e.opened) {
      const gate = stage.gates[g];
      if (!gate) continue;
      const p = centre(gate.x, gate.y);
      ring(p.x, p.y, KIND_COLOR[gate.kind], c * 0.9, 620);
      burst(p.x, p.y, 16, [KIND_COLOR[gate.kind], P.bone], 0.09, -0.00004);
      f.flash.set(g, { start: f.clock, color: KIND_COLOR[gate.kind] });
    }
    for (const g of e.slammed) {
      const gate = stage.gates[g];
      if (!gate) continue;
      const p = centre(gate.x, gate.y);
      ring(p.x, p.y, P.rose, c * 0.6, 360, 4);
      f.flash.set(g, { start: f.clock, color: P.rose });
    }
    switch (e.kind) {
      case 'moss':
        ring(at.x, at.y, P.moss, c * 0.8, 520);
        burst(at.x, at.y, 14, [P.moss, '#c9f2c4', P.glow], 0.08, -0.00006, true);
        break;
      case 'observe': {
        const gate = stage.gates[e.gate];
        if (gate) {
          const p = centre(gate.x, gate.y);
          ring(p.x, p.y, P.bone, c * 0.75, 700, 2);
        }
        break;
      }
      case 'refuse': {
        const gate = stage.gates[e.gate];
        if (gate) {
          const p = centre(gate.x, gate.y);
          f.flash.set(e.gate, { start: f.clock, color: P.rose });
          burst(p.x, p.y, 10, [P.rose, '#7a2d27'], 0.08, 0.0003);
        }
        f.shake.kick(JUICE.shake.light, JUICE.shake.durationMs);
        break;
      }
      case 'hush':
      case 'wait':
        ring(at.x, at.y, P.lilac, c * 0.7, 900, 2);
        break;
      case 'shout':
        ring(at.x, at.y, P.copper, c * 3.2, 700, 4);
        ring(at.x, at.y, P.bone, c * 2, 500, 2);
        f.shake.kick(e.slammed.length ? JUICE.shake.fail : JUICE.shake.light, JUICE.shake.durationMs);
        break;
      case 'deny':
        ring(at.x, at.y, P.stone, c * 0.5, 260, 2);
        f.shake.kick(2, 110);
        break;
      case 'fail':
        f.close = { start: f.clock };
        ring(at.x, at.y, P.rose, c * 2.4, 900, 4);
        burst(at.x, at.y, 26, [P.rose, P.stone, '#7a2d27'], 0.16, 0.0004);
        f.hitstop.trigger(JUICE.hitstop.boss);
        f.shake.kick(JUICE.shake.fail, JUICE.shake.failMs);
        break;
      case 'clear':
        f.dawn = { start: f.clock };
        ring(at.x, at.y, P.glow, c * 3, 1000);
        ring(at.x, at.y, P.moss, c * 2, 700);
        burst(at.x, at.y, 36, [P.glow, P.bone, P.moss], 0.2, -0.00008, true);
        f.hitstop.trigger(65);
        f.shake.kick(JUICE.shake.light, JUICE.shake.durationMs);
        break;
      default:
        break;
    }
  }

  function drawFloor(ctx: CanvasRenderingContext2D, x: number, y: number, c: number) {
    const px = x * c;
    const py = y * c;
    const g = ctx.createLinearGradient(px, py, px + c, py + c);
    const k = hash(x * 13 + y * 7) * 0.08;
    g.addColorStop(0, shade(P.slate, 0.1 + k));
    g.addColorStop(1, shade(P.slate, -0.15));
    ctx.fillStyle = g;
    ctx.fillRect(px + 1, py + 1, c - 2, c - 2);
    // Wet sheen and a crack.
    ctx.fillStyle = 'rgba(232,238,219,0.05)';
    ctx.fillRect(px + c * 0.12, py + c * 0.14, c * 0.5, c * 0.06);
    ctx.strokeStyle = 'rgba(12,20,22,0.55)';
    ctx.lineWidth = 1;
    if (hash(x * 31 + y * 17) > 0.55) {
      ctx.beginPath();
      ctx.moveTo(px + c * (0.2 + hash(x + y * 5) * 0.4), py + c * 0.3);
      ctx.lineTo(px + c * 0.55, py + c * 0.55);
      ctx.lineTo(px + c * (0.5 + hash(y + x * 3) * 0.35), py + c * 0.8);
      ctx.stroke();
    }
  }

  function drawRock(ctx: CanvasRenderingContext2D, x: number, y: number, c: number) {
    const px = x * c;
    const py = y * c;
    // Foot shadow, then the lit top face.
    ctx.fillStyle = shade(P.stone, -0.55);
    ctx.fillRect(px, py, c, c);
    const top = ctx.createLinearGradient(px, py, px, py + c);
    top.addColorStop(0, shade(P.stone, 0.18));
    top.addColorStop(1, shade(P.stone, -0.2));
    ctx.fillStyle = top;
    ctx.fillRect(px + 2, py + 1, c - 4, c * 0.78);
    ctx.fillStyle = 'rgba(232,238,219,0.12)';
    ctx.fillRect(px + 2, py + 1, c - 4, 2);
    // Moss tuft on some stones.
    if (hash(x * 7 + y * 11 + 3) > 0.7) {
      ctx.fillStyle = rgba(P.moss, 0.55);
      for (let i = 0; i < 4; i += 1) {
        ctx.beginPath();
        ctx.arc(px + c * (0.2 + i * 0.14), py + c * 0.76, c * (0.05 + hash(i + x) * 0.04), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawExit(ctx: CanvasRenderingContext2D, x: number, y: number, c: number, t: number, reduced: boolean) {
    const { x: cx, y: cy } = centre(x, y);
    const pulse = reduced ? 1 : 0.85 + 0.15 * Math.sin(t / 500);
    const g = ctx.createRadialGradient(cx, cy, c * 0.05, cx, cy, c * 0.9);
    g.addColorStop(0, rgba(P.glow, 0.85 * pulse));
    g.addColorStop(1, rgba(P.glow, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x * c - c * 0.4, y * c - c * 0.4, c * 1.8, c * 1.8);
    // An arch with steps going up into daylight.
    ctx.fillStyle = shade(P.stone, -0.3);
    ctx.beginPath();
    ctx.moveTo(cx - c * 0.34, cy + c * 0.36);
    ctx.lineTo(cx - c * 0.34, cy - c * 0.06);
    ctx.arc(cx, cy - c * 0.06, c * 0.34, Math.PI, 0);
    ctx.lineTo(cx + c * 0.34, cy + c * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff4cf';
    ctx.beginPath();
    ctx.moveTo(cx - c * 0.24, cy + c * 0.36);
    ctx.lineTo(cx - c * 0.24, cy - c * 0.04);
    ctx.arc(cx, cy - c * 0.04, c * 0.24, Math.PI, 0);
    ctx.lineTo(cx + c * 0.24, cy + c * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = rgba(P.stone, 0.5);
    for (let i = 0; i < 3; i += 1) ctx.fillRect(cx - c * 0.24, cy + c * (0.12 + i * 0.08), c * 0.48, c * 0.025);
  }

  function drawMoss(ctx: CanvasRenderingContext2D, x: number, y: number, c: number, t: number, reduced: boolean) {
    const { x: cx, y: cy } = centre(x, y);
    const glow = reduced ? 0.8 : 0.65 + 0.25 * Math.sin(t / 380 + x + y);
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, c * 0.5);
    g.addColorStop(0, rgba(P.moss, 0.6 * glow));
    g.addColorStop(1, rgba(P.moss, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x * c, y * c, c, c);
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + hash(x * 9 + y);
      const r = c * 0.13;
      const bx = cx + Math.cos(a) * r;
      const by = cy + Math.sin(a) * r * 0.6 + c * 0.06;
      const b = ctx.createRadialGradient(bx - 1, by - 1, 0.5, bx, by, c * 0.08);
      b.addColorStop(0, '#d6f7cf');
      b.addColorStop(1, P.moss);
      ctx.fillStyle = b;
      ctx.beginPath();
      ctx.arc(bx, by, c * 0.075, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawGate(ctx: CanvasRenderingContext2D, g: number, c: number, t: number) {
    const { stage, run, known, target, reducedMotion: reduced } = read();
    const gate = stage.gates[g]!;
    const { x: cx, y: cy } = centre(gate.x, gate.y);
    const isKnown = known[g] === true;
    const color = isKnown ? KIND_COLOR[gate.kind] : '#a7b2ac';
    const open = gateOpen(stage, run, g);
    const flash = f.flash.get(g);
    const fk = flash ? Math.max(0, 1 - (f.clock - flash.start) / 600) : 0;
    if (flash && fk <= 0) f.flash.delete(g);
    const px = gate.x * c;
    const py = gate.y * c;
    if (open) {
      // The wall has drawn back into the sides: a recessed arch rimmed in its colour.
      drawFloor(ctx, gate.x, gate.y, c);
      ctx.fillStyle = shade(P.stone, -0.25);
      ctx.fillRect(px + 1, py + 1, c * 0.14, c - 2);
      ctx.fillRect(px + c * 0.86 - 1, py + 1, c * 0.14, c - 2);
      ctx.strokeStyle = rgba(color, 0.85);
      ctx.lineWidth = 2;
      ctx.strokeRect(px + c * 0.14, py + 2, c * 0.72, c - 4);
      ctx.save();
      ctx.translate(cx, cy - c * 0.2);
      drawMark(ctx, isKnown ? gate.kind : null, c * 0.7, rgba(color, 0.9));
      ctx.restore();
    } else {
      const breathe = reduced ? 1 : 1 + 0.025 * Math.sin(t / 700 + g * 1.3);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(breathe, breathe);
      // Stone body.
      ctx.fillStyle = shade(P.stone, -0.5);
      ctx.fillRect(-c / 2, -c / 2, c, c);
      const body = ctx.createLinearGradient(0, -c / 2, 0, c / 2);
      body.addColorStop(0, shade(P.stone, 0.12));
      body.addColorStop(1, shade(P.stone, -0.3));
      ctx.fillStyle = body;
      ctx.fillRect(-c / 2 + 2, -c / 2 + 1, c - 4, c * 0.82);
      // Veins in its colour.
      ctx.strokeStyle = rgba(color, 0.7);
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 3; i += 1) {
        ctx.beginPath();
        const sx = -c * 0.4 + i * c * 0.36;
        ctx.moveTo(sx, -c * 0.45);
        ctx.quadraticCurveTo(sx + c * 0.12, -c * 0.1, sx - c * 0.02 + hash(g + i) * c * 0.1, c * 0.3);
        ctx.stroke();
      }
      if (fk > 0) {
        ctx.fillStyle = rgba(flash!.color === P.rose ? P.rose : color, 0.45 * fk);
        ctx.fillRect(-c / 2, -c / 2, c, c);
      }
      // A face: two eyes that blink (Sleepers keep theirs shut), the mark below.
      const blink = reduced ? false : (t / 1000 + hash(g * 5) * 7) % 5 < 0.14;
      const eyeY = -c * 0.16;
      for (const side of [-1, 1]) {
        const ex = side * c * 0.16;
        if (gate.kind === 'sleeper' && isKnown) {
          ctx.strokeStyle = color;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(ex, eyeY - c * 0.02, c * 0.07, Math.PI * 0.15, Math.PI * 0.85);
          ctx.stroke();
        } else if (blink) {
          ctx.fillStyle = P.night;
          ctx.fillRect(ex - c * 0.07, eyeY - 1, c * 0.14, 2);
        } else {
          ctx.fillStyle = P.night;
          ctx.beginPath();
          ctx.ellipse(ex, eyeY, c * 0.075, c * 0.06, 0, 0, Math.PI * 2);
          ctx.fill();
          // The pupils follow the bearer.
          const dx = Math.sign(run.x - gate.x) * c * 0.025;
          const dy = Math.sign(run.y - gate.y) * c * 0.02;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(ex + dx, eyeY + dy, c * 0.03, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      drawMark(ctx, isKnown ? gate.kind : null, c, color);
      ctx.restore();
    }
    // A Tide wall shows its breath: four pips, lit while open.
    if (gate.kind === 'tide' && isKnown) {
      const step = (run.turns + gate.phase) % LIVING_TIDE_PERIOD;
      for (let i = 0; i < LIVING_TIDE_PERIOD; i += 1) {
        ctx.fillStyle = i === step ? P.bone : i < LIVING_TIDE_PERIOD / 2 ? rgba(P.tide, 0.85) : rgba(P.night, 0.85);
        ctx.beginPath();
        ctx.arc(px + c * (0.26 + i * 0.16), py + c * 0.88, c * 0.045, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (target === g && run.phase === 'playing') {
      ctx.strokeStyle = P.bone;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(px + 3, py + 3, c - 6, c - 6);
      ctx.setLineDash([]);
    }
  }

  function drawBearer(ctx: CanvasRenderingContext2D, x: number, y: number, c: number, t: number, reduced: boolean) {
    const { run } = read();
    const bob = reduced ? 0 : Math.sin(t / 260) * c * 0.02;
    ctx.save();
    ctx.translate(x, y + bob);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, c * 0.3, c * 0.22, c * 0.07, 0, 0, Math.PI * 2);
    ctx.fill();
    // Hooded cloak.
    const cloak = ctx.createLinearGradient(-c * 0.2, -c * 0.3, c * 0.2, c * 0.3);
    cloak.addColorStop(0, shade(P.moss, -0.2));
    cloak.addColorStop(1, shade(P.moss, -0.6));
    ctx.fillStyle = cloak;
    ctx.beginPath();
    ctx.moveTo(0, -c * 0.32);
    ctx.quadraticCurveTo(c * 0.24, -c * 0.2, c * 0.22, c * 0.3);
    ctx.lineTo(-c * 0.22, c * 0.3);
    ctx.quadraticCurveTo(-c * 0.24, -c * 0.2, 0, -c * 0.32);
    ctx.fill();
    ctx.fillStyle = P.night;
    ctx.beginPath();
    ctx.ellipse(0, -c * 0.12, c * 0.09, c * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = P.bone;
    ctx.fillRect(-c * 0.05, -c * 0.13, c * 0.025, c * 0.025);
    ctx.fillRect(c * 0.025, -c * 0.13, c * 0.025, c * 0.025);
    // Lantern held out in front.
    const lit = run.light > 0;
    const flicker = reduced ? 1 : 0.85 + 0.15 * Math.sin(t / 90) * Math.sin(t / 37);
    ctx.fillStyle = '#5a4a2a';
    ctx.fillRect(c * 0.16, c * 0.02, c * 0.12, c * 0.16);
    ctx.fillStyle = lit ? `rgba(242,211,138,${0.75 + 0.25 * flicker})` : 'rgba(120,120,110,0.8)';
    ctx.fillRect(c * 0.18, c * 0.04, c * 0.08, c * 0.11);
    ctx.restore();
  }

  function draw(ctx: CanvasRenderingContext2D, raw: number, dt: number) {
    const { stage, run, focus, pressed, reducedMotion: reduced } = read();
    const { w, h } = f.size;
    if (w <= 0 || h <= 0) return;
    const t = f.clock;
    const c = cellSize();
    const off = f.shake.sample(raw);
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    ctx.translate(off.x, off.y);
    ctx.fillStyle = P.night;
    ctx.fillRect(-8, -8, w + 16, h + 16);

    // Tiles.
    for (let y = 0; y < LIVING_H; y += 1) {
      for (let x = 0; x < LIVING_W; x += 1) {
        const tile = livingTile(stage, x, y);
        if (tile === 'rock') drawRock(ctx, x, y, c);
        else if (tile !== 'gate') drawFloor(ctx, x, y, c);
      }
    }
    drawExit(ctx, stage.exit.x, stage.exit.y, c, t, reduced);
    stage.moss.forEach((m, i) => { if (!run.taken[i]) drawMoss(ctx, m.x, m.y, c, t, reduced); });

    // Where the bearer can step next: soft dots.
    if (run.phase === 'playing') {
      [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([dx, dy], d) => {
        if (!canStep(stage, run, d)) return;
        const p = centre(run.x + dx!, run.y + dy!);
        ctx.fillStyle = rgba(P.glow, reduced ? 0.45 : 0.3 + 0.15 * Math.sin(t / 300));
        ctx.beginPath();
        ctx.arc(p.x, p.y, c * 0.07, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    stage.gates.forEach((_, g) => drawGate(ctx, g, c, t));

    // Pressed cell and keyboard focus.
    if (pressed) {
      ctx.fillStyle = 'rgba(232,238,219,0.12)';
      ctx.fillRect(pressed.x * c + 2, pressed.y * c + 2, c - 4, c - 4);
    }
    if (focus) {
      ctx.strokeStyle = P.glow;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 3]);
      ctx.strokeRect(focus.x * c + 2, focus.y * c + 2, c - 4, c - 4);
      ctx.setLineDash([]);
    }

    // The bearer, sliding between tiles.
    let bx = centre(run.x, run.y).x;
    let by = centre(run.x, run.y).y;
    if (f.slide) {
      const k = Math.min(1, (t - f.slide.start) / SLIDE_MS);
      const e = 1 - (1 - k) * (1 - k);
      const a = centre(f.slide.from.x, f.slide.from.y);
      const b = centre(f.slide.to.x, f.slide.to.y);
      bx = a.x + (b.x - a.x) * e;
      by = a.y + (b.y - a.y) * e;
      if (k >= 1) f.slide = null;
    }

    // Lantern light over the dark: the pool grows with the light held.
    const reach = c * (1.6 + Math.min(8, run.light) * 0.25);
    const dark = ctx.createRadialGradient(bx, by, c * 0.4, bx, by, reach + c * 2.5);
    dark.addColorStop(0, 'rgba(12,20,22,0)');
    dark.addColorStop(0.5, 'rgba(12,20,22,0.12)');
    dark.addColorStop(1, 'rgba(12,20,22,0.5)');
    ctx.fillStyle = dark;
    ctx.fillRect(0, 0, w, h);
    const warm = ctx.createRadialGradient(bx, by, 1, bx, by, reach);
    warm.addColorStop(0, rgba(P.glow, 0.16));
    warm.addColorStop(1, rgba(P.glow, 0));
    ctx.fillStyle = warm;
    ctx.fillRect(0, 0, w, h);
    drawBearer(ctx, bx, by, c, t, reduced);

    // Tension: the edges redden as the maze leans in.
    const tension = run.stress / LIVING_STRESS_MAX;
    if (tension > 0) {
      const edge = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.72);
      edge.addColorStop(0, 'rgba(226,120,107,0)');
      edge.addColorStop(1, `rgba(226,120,107,${0.12 + 0.4 * tension})`);
      ctx.fillStyle = edge;
      ctx.fillRect(0, 0, w, h);
    }

    // The end: walls close in, or daylight floods in.
    if (run.phase === 'lost') {
      const k = reduced || !f.close ? 1 : Math.min(1, (t - f.close.start) / 700);
      const band = c * 1.6 * k;
      ctx.fillStyle = 'rgba(12,20,22,0.82)';
      ctx.fillRect(0, 0, w, band);
      ctx.fillRect(0, h - band, w, band);
      ctx.fillRect(0, 0, band, h);
      ctx.fillRect(w - band, 0, band, h);
      ctx.strokeStyle = P.rose;
      ctx.lineWidth = 3;
      ctx.strokeRect(band, band, w - band * 2, h - band * 2);
    } else if (run.phase === 'won') {
      const k = reduced || !f.dawn ? 1 : Math.min(1, (t - f.dawn.start) / 900);
      const g = ctx.createRadialGradient(bx, by, 1, bx, by, Math.max(w, h) * 1.1 * k + 1);
      g.addColorStop(0, 'rgba(255,244,207,0.55)');
      g.addColorStop(1, 'rgba(242,211,138,0.08)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    // Rings and particles.
    f.rings = f.rings.filter((r) => t - r.start < r.dur);
    for (const r of f.rings) {
      const k = (t - r.start) / r.dur;
      ctx.save();
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width * (1 - k) + 1;
      ctx.beginPath();
      ctx.arc(r.x, r.y, reduced ? r.reach * 0.8 : r.reach * (0.4 + k * 0.6), 0, Math.PI * 2);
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
    f.slide = null;
    f.particles = [];
    f.rings = [];
    f.flash.clear();
    f.close = null;
    f.dawn = null;
  }

  /** True while something is still moving (the loop can rest when nothing is). */
  function busy() {
    return !!f.slide || f.particles.length > 0 || f.rings.length > 0 || f.flash.size > 0 || f.shake.active;
  }

  return { f, onEvent, frame, reset, busy };
}

export default function LivingMazeCanvas({ stage, run, known, focus, pressed, target, reducedMotion, event, children }: LivingMazeCanvasProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const live = useRef<LivingPaintInput>({ stage, run, known, focus, pressed, target, reducedMotion });
  live.current = { stage, run, known, focus, pressed, target, reducedMotion };
  const painterRef = useRef<ReturnType<typeof createLivingPainter> | null>(null);
  if (!painterRef.current) painterRef.current = createLivingPainter(() => live.current);

  useEffect(() => {
    if (event) painterRef.current?.onEvent(event);
  }, [event?.serial]);

  // A new maze starts clean.
  useEffect(() => {
    painterRef.current?.reset();
  }, [stage.key]);

  // Size the canvas to its box (fixed by CSS from the first render, so nothing shifts).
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

  // The animation loop runs only without reduced motion; with it, the board is painted once per change.
  useEffect(() => {
    const painter = painterRef.current;
    const ctx = ctxRef.current;
    if (!painter || !ctx) return;
    if (reducedMotion) {
      painter.frame(ctx, 0);
      return;
    }
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (document.hidden) { last = now; return; }
      const raw = Math.min(64, now - last);
      last = now;
      painter.frame(ctx, raw);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reducedMotion]);

  useEffect(() => {
    if (reducedMotion && ctxRef.current) painterRef.current?.frame(ctxRef.current, 0);
  });

  return (
    <div ref={wrapRef} data-juice="off" className="relative aspect-square w-full touch-manipulation select-none overflow-hidden rounded-2xl border border-maze-stone bg-maze-night">
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 size-full" />
      {children}
    </div>
  );
}
