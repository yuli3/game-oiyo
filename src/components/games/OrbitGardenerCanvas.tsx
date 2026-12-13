import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react';
import { JUICE, createHitstop, createShake } from '../../lib/games/juice';
import {
  GARDEN_SUN, MIDNIGHT_GREENHOUSE as P, gardenReach, orbitsOverlap, scorchedWorlds, struckWorlds, worldHealth, worldOrbit,
  worldPosition, worldSize, type GardenOutcome, type GardenPlan, type GardenStage,
} from '../../lib/games/orbit-gardener';

// ─── Orbit Gardener board on a 2D canvas (2026-12-14, indie-bar rebuild) ────────────────────────────────────────
// Art direction "midnight greenhouse: night glass, wrought iron and a grow-lamp sun" (MIDNIGHT_GREENHOUSE). The sky
// is seen through greenhouse glass held by iron ribs; the sun is the grow lamp in the middle, its scorch line a
// dashed heat ring. Each planet is a shaded sphere lit from the sun (moss, tide and dune), its flowers drawn as
// five-petal blooms around its rim; orbits are frosted rings, amber where two of them cross, red where they meet
// the scorch line or the belt. The belt is a band of lit rocks. This file draws and animates only: the rules stay
// in lib/games/orbit-gardener.ts, and OrbitGardener.tsx owns the planting, the run clock and the keyboard grid.
// Feel: a planted flower pops in, a pruned one drops away; launch sends a ring out from the lamp; a near miss
// rings between the pair; a collision freezes a beat, shakes and throws shards; withering greys the petals; the
// harvest freezes a beat and showers petals. Reduced motion stops the animation loop: the board is painted only
// when something changes, failures stay marked by rings drawn from the state, and nothing shakes or flies.

export type GardenBoardEventKind = 'select' | 'plant' | 'prune' | 'deny' | 'launch' | 'pass' | 'collision' | 'withered' | 'scorched' | 'struck' | 'harvest';
export interface GardenBoardEvent { kind: GardenBoardEventKind; worlds: readonly number[]; serial: number }

export interface GardenPaintInput {
  stage: GardenStage;
  plan: GardenPlan;
  /** Run day shown (0 while planting). */
  day: number;
  phase: 'planning' | 'running' | 'over';
  outcome: GardenOutcome | null;
  selected: number;
  /** Planet names in the page language. */
  names: readonly string[];
  reducedMotion: boolean;
}

export interface OrbitGardenerCanvasProps extends GardenPaintInput {
  /** Live run day while a garden turns (read every frame, so the clock does not re-render React). */
  dayRef: { current: number };
  event: GardenBoardEvent | null;
  /** A tap on the board near a planet. */
  onPick: (world: number) => void;
  /** The input layer and overlays (title, result). */
  children: ReactNode;
}

/** Sphere tints per planet (inner moss, middle tide, outer dune): light side, body, night side. */
export const WORLD_TINTS = [
  { light: '#c6efcf', body: '#4f9a6a', dark: '#16352a' },
  { light: '#bfe0f6', body: '#3f78a8', dark: '#122a40' },
  { light: '#f4e0b0', body: '#b98d4e', dark: '#3d2c14' },
] as const;

const POP_MS = 320;

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; gravity: number; petal: boolean; spin: number }
interface Ring { x: number; y: number; start: number; dur: number; color: string; reach: number }

function hash(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * One five-petal bloom. `scale` follows the pop animation and may dip to or below zero at its ends: nothing is drawn
 * then, and every radius is clamped, so the canvas is never handed a negative ellipse radius.
 */
export function drawFlower(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, scale: number, petal: string, heart: string) {
  if (!(scale > 0) || !(size > 0)) return;
  const r = Math.max(0.1, size * scale);
  ctx.save();
  ctx.translate(x, y);
  for (let k = 0; k < 5; k += 1) {
    const a = (k / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, Math.max(0.1, r * 0.5), Math.max(0.1, r * 0.3), a, 0, Math.PI * 2);
    ctx.fillStyle = petal;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(0.1, r * 0.32), 0, Math.PI * 2);
  ctx.fillStyle = heart;
  ctx.fill();
  ctx.restore();
}

/** Pop curve for a new flower: 0 → overshoot → 1 (easeOutBack); may return ≤ 0 at the very start. */
export function popScale(k: number): number {
  if (k >= 1) return 1;
  const c = 1.9;
  const t = k - 1;
  return 1 + (c + 1) * t * t * t + c * t * t;
}

function mix(a: string, b: string, k: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(v + (pb[i]! - v) * k)).join(',')})`;
}

/** The board's drawing and effects state, apart from React so a test can paint every stage with a stub context. */
export function createGardenPainter(read: () => GardenPaintInput) {
  const f = {
    particles: [] as Particle[],
    rings: [] as Ring[],
    pops: [] as { world: number; flower: number; start: number }[],
    clock: 0,
    shake: createShake({ reducedMotion: () => read().reducedMotion }),
    hitstop: createHitstop({ reducedMotion: () => read().reducedMotion }),
    size: { w: 0, h: 0 },
  };

  function frame0() {
    const { w, h } = f.size;
    const s = read().stage;
    return { cx: w / 2, cy: h / 2, k: Math.min(w, h) / 2 / gardenReach(s) };
  }

  /** Canvas point of planet i at the input's day. */
  function planetAt(i: number) {
    const { stage, plan, day } = read();
    const { cx, cy, k } = frame0();
    const p = worldPosition(stage.worlds[i]!, plan[i]!, day);
    return { x: cx + p.x * k, y: cy + p.y * k, r: worldSize(plan[i]!) * k };
  }

  /** The planet under a board point (CSS pixels), with a finger-sized margin, or -1. */
  function hit(x: number, y: number): number {
    const { stage } = read();
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < stage.worlds.length; i += 1) {
      const p = planetAt(i);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d <= Math.max(26, p.r + 14) && d < bestD) { best = i; bestD = d; }
    }
    return best;
  }

  function burst(x: number, y: number, n: number, colors: readonly string[], speed: number, gravity: number, petal = false, up = false) {
    for (let i = 0; i < n; i += 1) {
      const a = up ? -Math.PI / 2 + (Math.random() - 0.5) * 2 : Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.8);
      const max = 520 + Math.random() * 520;
      f.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: max, max, size: petal ? 3 + Math.random() * 2.5 : 1.4 + Math.random() * 2.2, color: colors[i % colors.length]!, gravity, petal, spin: Math.random() * 6 });
    }
  }

  /** A new board event: rings, bursts, a pop, a stop or a shake. Reduced motion keeps rings and drops the rest. */
  function onEvent(event: GardenBoardEvent) {
    const { plan, reducedMotion: reduced } = read();
    const { cx, cy, k } = frame0();
    const ring = (x: number, y: number, color: string, reach: number, dur = 520) => f.rings.push({ x, y, start: f.clock, dur, color, reach });
    const at = event.worlds.map(planetAt);
    switch (event.kind) {
      case 'select':
        for (const p of at) ring(p.x, p.y, P.lamp, p.r * 2.2, 360);
        break;
      case 'plant':
        for (const [n, p] of at.entries()) {
          const i = event.worlds[n]!;
          f.pops.push({ world: i, flower: plan[i]! - 1, start: f.clock });
          ring(p.x, p.y, P.bloom, p.r * 2.4);
          if (!reduced) burst(p.x, p.y, 8, [P.bloom, P.leaf], 0.07, 0, true);
        }
        break;
      case 'prune':
        for (const p of at) {
          ring(p.x, p.y, P.iron, p.r * 1.8, 360);
          if (!reduced) burst(p.x, p.y - p.r, 4, [P.leaf, P.bloom], 0.04, 0.00025, true);
        }
        break;
      case 'deny':
        for (const p of at) ring(p.x, p.y, P.scorch, p.r * 1.6, 300);
        f.shake.kick(2, 120);
        break;
      case 'launch':
        ring(cx, cy, P.lamp, GARDEN_SUN * k * 4, 800);
        ring(cx, cy, P.frost, GARDEN_SUN * k * 2.4, 600);
        break;
      case 'pass': {
        const [a, b] = at;
        if (a && b) ring((a.x + b.x) / 2, (a.y + b.y) / 2, P.lamp, Math.max(a.r, b.r) * 3, 600);
        break;
      }
      case 'collision': {
        const [a, b] = at;
        const x = a && b ? (a.x + b.x) / 2 : cx;
        const y = a && b ? (a.y + b.y) / 2 : cy;
        ring(x, y, P.scorch, 60, 900);
        if (!reduced) burst(x, y, 36, [P.scorch, P.frost, P.iron, WORLD_TINTS[event.worlds[0] ?? 0]!.body], 0.2, 0.0001);
        f.hitstop.trigger(JUICE.hitstop.boss);
        f.shake.kick(JUICE.shake.heavy, JUICE.shake.failMs);
        break;
      }
      case 'withered':
        for (const p of at) {
          ring(p.x, p.y, P.iron, p.r * 3, 900);
          if (!reduced) burst(p.x, p.y, 14, ['#8a8f7a', '#6b6f5e', P.iron], 0.05, 0.0003, true);
        }
        f.hitstop.trigger(JUICE.hitstop.hit);
        f.shake.kick(JUICE.shake.fail, JUICE.shake.failMs);
        break;
      case 'scorched':
        for (const p of at) {
          ring(p.x, p.y, P.scorch, p.r * 3, 900);
          if (!reduced) burst(p.x, p.y, 18, [P.scorch, P.lamp], 0.12, -0.00005);
        }
        f.hitstop.trigger(JUICE.hitstop.hit);
        f.shake.kick(JUICE.shake.fail, JUICE.shake.failMs);
        break;
      case 'struck':
        for (const p of at) {
          ring(p.x, p.y, P.scorch, p.r * 3, 900);
          if (!reduced) burst(p.x, p.y, 20, ['#8b7a66', '#5c5045', P.frost], 0.14, 0.0001);
        }
        f.hitstop.trigger(JUICE.hitstop.hit);
        f.shake.kick(JUICE.shake.fail, JUICE.shake.failMs);
        break;
      case 'harvest':
        ring(cx, cy, P.lamp, 120, 1000);
        for (const p of at) ring(p.x, p.y, P.leaf, p.r * 2.6, 800);
        if (!reduced) for (const p of at) burst(p.x, p.y, 16, [P.bloom, P.lamp, P.frost, P.leaf], 0.16, 0.00012, true, true);
        f.hitstop.trigger(65);
        f.shake.kick(JUICE.shake.light, JUICE.shake.durationMs);
        break;
    }
  }

  function draw(ctx: CanvasRenderingContext2D, raw: number, dt: number) {
    const input = read();
    const { stage: s, plan, phase, outcome, selected, names, reducedMotion: reduced } = input;
    const { w, h } = f.size;
    if (w <= 0 || h <= 0) return;
    const t = f.clock;
    const off = f.shake.sample(raw);
    const { cx, cy, k } = frame0();
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    ctx.translate(off.x, off.y);

    // Night sky through greenhouse glass.
    const sky = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.75);
    sky.addColorStop(0, P.pane);
    sky.addColorStop(1, P.night);
    ctx.fillStyle = sky;
    ctx.fillRect(-8, -8, w + 16, h + 16);
    for (let i = 0; i < 40; i += 1) {
      const x = hash(i * 3 + 1) * w;
      const y = hash(i * 7 + 2) * h;
      const tw = reduced ? 0.6 : 0.4 + 0.3 * Math.sin(t / 1100 + i * 1.3);
      ctx.fillStyle = `rgba(228,243,234,${(0.12 + hash(i) * 0.35) * tw})`;
      ctx.fillRect(x, y, 1.3, 1.3);
    }
    // Iron ribs: an arched roof and panes, with a cold highlight along each rib.
    ctx.save();
    ctx.strokeStyle = 'rgba(61,92,87,0.55)';
    ctx.lineWidth = 2;
    for (let i = 1; i < 6; i += 1) {
      const x = (i / 6) * w;
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.lineTo(x, h * 0.14 + Math.abs(i - 3) * h * 0.04);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0, h * 0.3);
    ctx.quadraticCurveTo(w / 2, -h * 0.08, w, h * 0.3);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, h * 0.7);
    ctx.lineTo(w, h * 0.7);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(228,243,234,0.07)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 6; i += 1) {
      const x = (i / 6) * w + 1.5;
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.lineTo(x, h * 0.16 + Math.abs(i - 3) * h * 0.04);
      ctx.stroke();
    }
    // Condensation on the glass.
    for (let i = 0; i < 18; i += 1) {
      const x = hash(i * 11 + 5) * w;
      const y = h * 0.72 + hash(i * 13 + 3) * h * 0.26;
      ctx.fillStyle = 'rgba(228,243,234,0.09)';
      ctx.beginPath();
      ctx.arc(x, y, 1 + hash(i) * 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // The scorch line: a warm haze from the lamp out to a dashed heat ring.
    if (s.scorch > GARDEN_SUN) {
      const heat = ctx.createRadialGradient(cx, cy, GARDEN_SUN * k, cx, cy, s.scorch * k);
      heat.addColorStop(0, 'rgba(239,106,67,0.22)');
      heat.addColorStop(1, 'rgba(239,106,67,0.04)');
      ctx.fillStyle = heat;
      ctx.beginPath();
      ctx.arc(cx, cy, s.scorch * k, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.strokeStyle = P.scorch;
      ctx.globalAlpha = 0.8;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 5]);
      ctx.lineDashOffset = reduced ? 0 : -t / 60;
      ctx.beginPath();
      ctx.arc(cx, cy, s.scorch * k, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // The asteroid belt: lit rocks drifting in a band.
    if (s.belt) {
      const [lo, hi] = s.belt;
      ctx.save();
      ctx.fillStyle = 'rgba(139,122,102,0.10)';
      ctx.beginPath();
      ctx.arc(cx, cy, hi * k, 0, Math.PI * 2);
      ctx.arc(cx, cy, lo * k, 0, Math.PI * 2, true);
      ctx.fill();
      const rocks = Math.round(hi * 0.55);
      for (let i = 0; i < rocks; i += 1) {
        const a = hash(i * 5 + 9) * Math.PI * 2 + (reduced ? 0 : t / 40000);
        const r = (lo + hash(i * 17 + 1) * (hi - lo)) * k;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        const size = (1.4 + hash(i * 3) * 2.4) * Math.max(0.8, k);
        const lit = ctx.createRadialGradient(x - Math.cos(a) * size * 0.5, y - Math.sin(a) * size * 0.5, 0, x, y, size * 1.3);
        lit.addColorStop(0, '#c9b8a0');
        lit.addColorStop(1, '#3a3129');
        ctx.fillStyle = lit;
        ctx.beginPath();
        for (let v = 0; v < 6; v += 1) {
          const va = (v / 6) * Math.PI * 2 + i;
          const vr = size * (0.7 + 0.4 * hash(i * 31 + v));
          ctx.lineTo(x + Math.cos(va) * vr, y + Math.sin(va) * vr);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // The grow-lamp sun.
    const flicker = reduced ? 1 : 0.92 + 0.08 * Math.sin(t / 170) * Math.sin(t / 61);
    const glow = ctx.createRadialGradient(cx, cy, GARDEN_SUN * k * 0.4, cx, cy, GARDEN_SUN * k * 3.2);
    glow.addColorStop(0, `rgba(245,196,94,${0.55 * flicker})`);
    glow.addColorStop(1, 'rgba(245,196,94,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, GARDEN_SUN * k * 3.2, 0, Math.PI * 2);
    ctx.fill();
    const core = ctx.createRadialGradient(cx - GARDEN_SUN * k * 0.3, cy - GARDEN_SUN * k * 0.3, 1, cx, cy, GARDEN_SUN * k);
    core.addColorStop(0, '#fff6d8');
    core.addColorStop(0.5, P.lamp);
    core.addColorStop(1, '#c47f1e');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(cx, cy, GARDEN_SUN * k, 0, Math.PI * 2);
    ctx.fill();
    // Lamp filament.
    ctx.strokeStyle = 'rgba(122,72,12,0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i <= 12; i += 1) {
      const x = cx - GARDEN_SUN * k * 0.5 + (i / 12) * GARDEN_SUN * k;
      const y = cy + Math.sin(i * 1.6) * GARDEN_SUN * k * 0.16;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Orbits: where each planet would sit with no flowers (dotted iron), and where it sits now.
    const scorched = new Set(scorchedWorlds(s, plan));
    const struck = new Set(struckWorlds(s, plan));
    const failed = phase === 'over' && outcome && outcome.fate !== 'harvest' ? new Set(outcome.culprits) : new Set<number>();
    for (let i = 0; i < s.worlds.length; i += 1) {
      const wd = s.worlds[i]!;
      const r = worldOrbit(wd, plan[i]!) * k;
      if (plan[i]! > 0 && phase === 'planning') {
        ctx.save();
        ctx.strokeStyle = 'rgba(61,92,87,0.8)';
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 5]);
        ctx.beginPath();
        ctx.arc(cx, cy, wd.base * k, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      const crosses = s.worlds.some((_, j) => j !== i && orbitsOverlap(s, plan, i, j));
      const danger = scorched.has(i) || struck.has(i) || failed.has(i);
      ctx.save();
      ctx.strokeStyle = danger ? P.scorch : crosses ? P.lamp : 'rgba(228,243,234,0.32)';
      ctx.lineWidth = selected === i && phase === 'planning' ? 2.4 : 1.4;
      ctx.globalAlpha = danger || crosses ? 0.85 : 1;
      if (crosses && !danger) ctx.setLineDash([7, 4]);
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(1, r), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Planets.
    for (let i = 0; i < s.worlds.length; i += 1) {
      const wd = s.worlds[i]!;
      const n = plan[i]!;
      const { x, y, r } = planetAt(i);
      const tint = WORLD_TINTS[i % WORLD_TINTS.length]!;
      const health = phase === 'planning' ? 100 : worldHealth(wd, n, input.day);
      const dry = n < wd.need && phase !== 'planning' ? Math.min(1, (40 - health) / 40) : 0;
      // Lit from the sun: the bright side faces the middle.
      const toSun = Math.atan2(cy - y, cx - x);
      const lx = x + Math.cos(toSun) * r * 0.45;
      const ly = y + Math.sin(toSun) * r * 0.45;
      const body = ctx.createRadialGradient(lx, ly, r * 0.1, x, y, r * 1.05);
      body.addColorStop(0, dry ? mix(tint.light, '#9a9a8a', dry) : tint.light);
      body.addColorStop(0.5, dry ? mix(tint.body, '#6b6f5e', dry) : tint.body);
      body.addColorStop(1, tint.dark);
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1, r), 0, Math.PI * 2);
      ctx.fill();
      // Atmosphere rim on the lit side.
      ctx.save();
      ctx.strokeStyle = 'rgba(228,243,234,0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1, r), toSun - 1.2, toSun + 1.2);
      ctx.stroke();
      ctx.restore();

      // Flowers around the rim.
      const petal = dry ? mix(P.bloom, '#8a8f7a', dry) : P.bloom;
      for (let fl = 0; fl < n; fl += 1) {
        const a = toSun + Math.PI + ((fl - (n - 1) / 2) / Math.max(1, n)) * Math.PI * 1.7;
        const pop = f.pops.find((p) => p.world === i && p.flower === fl);
        const scale = pop && !reduced ? popScale((t - pop.start) / POP_MS) : 1;
        drawFlower(ctx, x + Math.cos(a) * r * 0.98, y + Math.sin(a) * r * 0.98, Math.max(2.6, r * 0.42), scale, petal, P.lamp);
      }

      // Health ring while the garden turns.
      if (phase !== 'planning') {
        ctx.save();
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(11,25,27,0.6)';
        ctx.beginPath();
        ctx.arc(x, y, r + 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = n >= wd.need ? P.leaf : P.scorch;
        ctx.beginPath();
        ctx.arc(x, y, r + 4, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * health) / 100);
        ctx.stroke();
        ctx.restore();
      }

      // Selected planet while planting.
      if (phase === 'planning' && selected === i) {
        ctx.save();
        ctx.strokeStyle = P.lamp;
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.lineDashOffset = reduced ? 0 : -t / 50;
        ctx.beginPath();
        ctx.arc(x, y, r + 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // A failed planet stays ringed (this is what reduced motion keeps).
      if (failed.has(i)) {
        ctx.save();
        ctx.strokeStyle = P.scorch;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(x, y, r + 9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Name label.
      ctx.save();
      ctx.font = '600 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const label = names[i] ?? '';
      const lw = ctx.measureText(label).width;
      const ty = Math.min(h - 16, y + r + 8);
      ctx.fillStyle = 'rgba(11,25,27,0.7)';
      ctx.fillRect(x - lw / 2 - 3, ty - 1, lw + 6, 15);
      ctx.fillStyle = selected === i && phase === 'planning' ? P.lamp : P.frost;
      ctx.fillText(label, x, ty);
      ctx.restore();
    }
    f.pops = f.pops.filter((p) => t - p.start < POP_MS && plan[p.world]! > p.flower);

    // Rings and particles.
    f.rings = f.rings.filter((ring) => t - ring.start < ring.dur);
    for (const ring of f.rings) {
      const q = (t - ring.start) / ring.dur;
      ctx.save();
      ctx.globalAlpha = 1 - q;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = 3 * (1 - q) + 1;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, Math.max(1, reduced ? ring.reach * 0.8 : ring.reach * (0.4 + q * 0.7)), 0, Math.PI * 2);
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
      if (p.petal) ctx.ellipse(p.x, p.y, Math.max(0.1, p.size), Math.max(0.1, p.size * 0.55), p.spin + p.life / 200, 0, Math.PI * 2);
      else ctx.arc(p.x, p.y, Math.max(0.1, p.size), 0, Math.PI * 2);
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
    f.pops = [];
  }

  /** Whether effects are still moving (the reduced-motion board repaints only until they settle). */
  function busy() {
    return f.rings.length > 0 || f.particles.length > 0 || f.pops.length > 0;
  }

  return { f, onEvent, frame, reset, hit, busy };
}

export default function OrbitGardenerCanvas({ stage, plan, day, phase, outcome, selected, names, reducedMotion, dayRef, event, onPick, children }: OrbitGardenerCanvasProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const live = useRef<GardenPaintInput>({ stage, plan, day, phase, outcome, selected, names, reducedMotion });
  live.current = { stage, plan, day: phase === 'running' ? dayRef.current : day, phase, outcome, selected, names, reducedMotion };
  const painterRef = useRef<ReturnType<typeof createGardenPainter> | null>(null);
  if (!painterRef.current) painterRef.current = createGardenPainter(() => ({ ...live.current, day: live.current.phase === 'running' ? dayRef.current : live.current.day }));
  const paintRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (event) painterRef.current?.onEvent(event);
    paintRef.current?.();
  }, [event?.serial]);

  // A new garden starts with a clean sky.
  useEffect(() => {
    painterRef.current?.reset();
  }, [stage.key]);

  // Reduced motion has no loop: repaint whenever what the board shows changes.
  useEffect(() => {
    paintRef.current?.();
  }, [stage, plan, day, phase, outcome, selected, names, reducedMotion]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    const painter = painterRef.current;
    if (!canvas || !wrap || !painter) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      painter.f.size = { w: rect.width, h: rect.height };
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paintRef.current?.();
    };

    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      raf = 0;
      const raw = Math.min(64, now - last);
      last = now;
      if (!document.hidden) painter.frame(ctx, raw);
      // The loop runs only with motion allowed (or, under reduced motion, until the last ring has faded).
      if (!live.current.reducedMotion || painter.busy()) raf = requestAnimationFrame(tick);
    };
    paintRef.current = () => {
      if (raf) return;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    };
    resize();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
    ro?.observe(wrap);
    paintRef.current();
    return () => {
      if (raf) cancelAnimationFrame(raf);
      paintRef.current = null;
      ro?.disconnect();
    };
  }, []);

  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const i = painterRef.current?.hit(e.clientX - rect.left, e.clientY - rect.top) ?? -1;
    if (i >= 0) onPick(i);
  };

  return (
    <div ref={wrapRef} data-juice="off" onPointerDown={pick} className="relative aspect-10/9 w-full touch-manipulation select-none overflow-hidden rounded-2xl border border-greenhouse-iron bg-greenhouse-night">
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 size-full" />
      {children}
    </div>
  );
}
