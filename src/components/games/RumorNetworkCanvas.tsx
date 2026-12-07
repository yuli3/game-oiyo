import { useEffect, useRef, type ReactNode } from 'react';
import { JUICE, createHitstop, createShake } from '../../lib/games/juice';
import { LANTERN_NIGHT as P, personaBends, rumorNodePoint, type RumorPersona, type RumorRun, type RumorStage } from '../../lib/games/rumor-network';

// ─── Rumor Network board on a 2D canvas (2026-12-08, indie-bar rebuild) ─────────────────────────────────────────
// Art direction "lantern night at the harbor: indigo dusk paper and brass" (LANTERN_NIGHT). Every person is a paper
// lantern hung on brass caps; the paper's tint says what they do to the notice (vermilion bends it, jade mends it,
// cream passes it on), and a drawn glyph on the paper says which fact. Ropes join the people; the route taken glows
// brass and the ropes you can take next run with ember dashes. A notice board on a post marks where the original
// can be checked. This file draws and animates only: the rules stay in lib/games/rumor-network.ts, and
// RumorNetwork.tsx lays its role="grid" of transparent buttons over the canvas (rows of people, the same geometry
// as rumorNodePoint) for pointer, keyboard and screen-reader play.
// Feel: a folded note slides along the rope; on arrival a bend splashes vermilion ink and shakes lightly, a mend
// sparkles jade, a check stamps a seal; a bent arrival freezes a beat, shakes and blots the crier in ink; an intact
// one freezes a beat and sends sparks up. Reduced motion keeps every mark (rings and colours) and drops the movement.

export type RumorBoardEventKind = 'send' | 'warp' | 'mend' | 'check' | 'deny' | 'fail' | 'clear';
export interface RumorBoardEvent { kind: RumorBoardEventKind; from: number; node: number; serial: number }

export interface RumorNetworkCanvasProps {
  stage: RumorStage;
  run: RumorRun;
  /** Display name per node, in the page language. */
  names: readonly string[];
  event: RumorBoardEvent | null;
  focusNode: number | null;
  pressedNode: number | null;
  reducedMotion: boolean;
  /** The input layer (role="grid") and overlays (title, result). */
  children: ReactNode;
}

const NOTE_MS = 280;

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; gravity: number }
interface Ring { x: number; y: number; start: number; dur: number; color: string; reach: number }

type Tint = { light: string; dark: string };
const TINT: Record<'bend' | 'mend' | 'relay' | 'host', Tint> = {
  bend: { light: '#f3b29a', dark: P.vermilion },
  mend: { light: '#bfe6d3', dark: P.jade },
  relay: { light: P.paper, dark: '#c9b48a' },
  host: { light: '#fde7a8', dark: P.brass },
};

function tintFor(persona: RumorPersona): Tint {
  if (persona === 'source' || persona === 'target') return TINT.host;
  if (persona === 'editor' || persona === 'guide') return TINT.mend;
  if (personaBends(persona)) return TINT.bend;
  return TINT.relay;
}

function hash(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function drawGlyph(ctx: CanvasRenderingContext2D, persona: RumorPersona, x: number, y: number, s: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = P.ink;
  ctx.fillStyle = P.ink;
  ctx.lineWidth = Math.max(1.4, s * 0.13);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const pin = (withSlash: boolean, withCheck: boolean) => {
    ctx.beginPath();
    ctx.arc(0, -s * 0.12, s * 0.28, Math.PI * 0.85, Math.PI * 2.15);
    ctx.lineTo(0, s * 0.42);
    ctx.closePath();
    ctx.stroke();
    if (withSlash) {
      ctx.beginPath();
      ctx.moveTo(-s * 0.42, s * 0.38);
      ctx.lineTo(s * 0.42, -s * 0.46);
      ctx.strokeStyle = P.vermilion;
      ctx.stroke();
    }
    if (withCheck) {
      ctx.beginPath();
      ctx.moveTo(-s * 0.12, -s * 0.12);
      ctx.lineTo(-s * 0.02, -s * 0.02);
      ctx.lineTo(s * 0.14, -s * 0.24);
      ctx.stroke();
    }
  };
  const bars = (ox: number, scale: number) => {
    for (let i = 0; i < 3; i += 1) {
      const h = s * (0.22 + i * 0.2) * scale;
      ctx.fillRect(ox + (i - 1) * s * 0.24 * scale - s * 0.07 * scale, s * 0.36 - h, s * 0.15 * scale, h);
    }
  };
  switch (persona) {
    case 'source': {
      // A scroll: the original.
      ctx.strokeRect(-s * 0.3, -s * 0.32, s * 0.6, s * 0.64);
      for (let i = 0; i < 3; i += 1) {
        ctx.beginPath();
        ctx.moveTo(-s * 0.18, -s * 0.16 + i * s * 0.16);
        ctx.lineTo(s * 0.18, -s * 0.16 + i * s * 0.16);
        ctx.stroke();
      }
      break;
    }
    case 'target': {
      // A crier's bell.
      ctx.beginPath();
      ctx.moveTo(-s * 0.34, s * 0.24);
      ctx.quadraticCurveTo(-s * 0.3, -s * 0.36, 0, -s * 0.38);
      ctx.quadraticCurveTo(s * 0.3, -s * 0.36, s * 0.34, s * 0.24);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, s * 0.34, s * 0.08, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'relay': {
      ctx.beginPath();
      ctx.moveTo(-s * 0.32, -s * 0.1);
      ctx.lineTo(s * 0.32, -s * 0.1);
      ctx.moveTo(-s * 0.32, s * 0.12);
      ctx.lineTo(s * 0.32, s * 0.12);
      ctx.stroke();
      break;
    }
    case 'boaster': bars(0, 1); break;
    case 'hurrier': pin(true, false); break;
    case 'guide': pin(false, true); break;
    case 'dreamer': {
      // Half sun, half moon.
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.32, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.32, Math.PI * 0.5, Math.PI * 1.5);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'gossip': {
      ctx.beginPath();
      ctx.ellipse(0, -s * 0.06, s * 0.38, s * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-s * 0.16, s * 0.2);
      ctx.lineTo(-s * 0.26, s * 0.42);
      ctx.lineTo(s * 0.02, s * 0.22);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-s * 0.14, -s * 0.06, s * 0.05, 0, Math.PI * 2);
      ctx.arc(s * 0.02, -s * 0.06, s * 0.05, 0, Math.PI * 2);
      ctx.arc(s * 0.18, -s * 0.06, s * 0.05, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'editor': {
      ctx.beginPath();
      ctx.moveTo(-s * 0.3, 0);
      ctx.lineTo(-s * 0.08, s * 0.24);
      ctx.lineTo(s * 0.32, -s * 0.28);
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

export interface RumorPaintInput { stage: RumorStage; run: RumorRun; names: readonly string[]; focusNode: number | null; pressedNode: number | null; reducedMotion: boolean }

/** The board's drawing and effects state, apart from React so a test can paint every stage with a stub context. */
export function createRumorPainter(read: () => RumorPaintInput) {
  const f = {
    note: null as null | { from: number; to: number; start: number; kind: RumorBoardEventKind; landed: boolean },
    particles: [] as Particle[],
    rings: [] as Ring[],
    clock: 0,
    shake: createShake({ reducedMotion: () => read().reducedMotion }),
    hitstop: createHitstop({ reducedMotion: () => read().reducedMotion }),
    size: { w: 0, h: 0 },
  };

  function point(node: number) {
    const { w, h } = f.size;
    const p = rumorNodePoint(read().stage, node);
    return { x: p.x * w, y: p.y * h };
  }

  function radius() {
    const { w, h } = f.size;
    const s = read().stage;
    const rowH = h / s.layers.length;
    const cols = Math.max(...s.layers.map((l) => l.length));
    return Math.max(10, Math.min(24, rowH * 0.3, (w / cols) * 0.2));
  }

  function burst(x: number, y: number, n: number, colors: readonly string[], speed: number, gravity: number, up = false) {
    for (let i = 0; i < n; i += 1) {
      const a = up ? -Math.PI / 2 + (Math.random() - 0.5) * 1.6 : Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.8);
      const max = 420 + Math.random() * 480;
      f.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: max, max, size: 1.5 + Math.random() * 2.5, color: colors[i % colors.length]!, gravity });
    }
  }

  function land(kind: RumorBoardEventKind, node: number) {
    const { x, y } = point(node);
    const r = radius();
    const reduced = read().reducedMotion;
    const ring = (color: string, reach: number, dur = 520) => f.rings.push({ x, y, start: f.clock, dur, color, reach: r * reach });
    switch (kind) {
      case 'send':
        ring(P.ember, 1.9);
        if (!reduced) burst(x, y, 8, [P.ember, P.brass], 0.09, 0);
        break;
      case 'warp':
        ring(P.vermilion, 2.2);
        if (!reduced) burst(x, y, 16, [P.vermilion, '#7a2414'], 0.13, 0.0003);
        f.shake.kick(JUICE.shake.light, JUICE.shake.durationMs);
        break;
      case 'mend':
        ring(P.jade, 2.2);
        if (!reduced) burst(x, y, 14, [P.jade, '#bfe6d3', P.ember], 0.1, -0.00005);
        break;
      case 'check':
        ring(P.jade, 1.6, 400);
        ring(P.paper, 2.4, 620);
        break;
      case 'deny':
        ring(P.rope, 1.4, 300);
        f.shake.kick(2, 120);
        break;
      case 'fail':
        ring(P.vermilion, 3, 900);
        if (!reduced) burst(x, y, 34, [P.vermilion, '#7a2414', P.ink], 0.2, 0.0004);
        f.hitstop.trigger(JUICE.hitstop.boss);
        f.shake.kick(JUICE.shake.fail, JUICE.shake.failMs);
        break;
      case 'clear':
        ring(P.ember, 3.2, 1000);
        ring(P.jade, 2.2, 700);
        if (!reduced) burst(x, y, 40, [P.ember, P.brass, P.paper, P.jade], 0.22, -0.00008, true);
        f.hitstop.trigger(65);
        f.shake.kick(JUICE.shake.light, JUICE.shake.durationMs);
        break;
    }
  }

  function draw(ctx: CanvasRenderingContext2D, raw: number, dt: number) {
    const { stage: s, run: r, names: labels, focusNode: focus, pressedNode: pressed, reducedMotion: reduced } = read();
    const { w, h } = f.size;
    if (w <= 0 || h <= 0) return;
    const t = f.clock;
    const off = f.shake.sample(raw);
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    ctx.translate(off.x, off.y);

    // Sky and harbor water.
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, P.dusk);
    sky.addColorStop(0.75, P.ink);
    sky.addColorStop(1, '#0d1226');
    ctx.fillStyle = sky;
    ctx.fillRect(-8, -8, w + 16, h + 16);
    for (let i = 0; i < 28; i += 1) {
      const x = hash(i * 3 + 1) * w;
      const y = hash(i * 7 + 2) * h * 0.7;
      const tw = reduced ? 0.5 : 0.35 + 0.3 * Math.sin(t / 900 + i);
      ctx.fillStyle = `rgba(244,231,200,${(0.15 + hash(i) * 0.3) * tw})`;
      ctx.fillRect(x, y, 1.4, 1.4);
    }
    ctx.strokeStyle = 'rgba(217,164,65,0.10)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 5; i += 1) {
      const y = h - 6 - i * 7;
      const drift = reduced ? 0 : Math.sin(t / 1400 + i) * 6;
      ctx.beginPath();
      ctx.moveTo(w * 0.08 + drift, y);
      ctx.lineTo(w * 0.92 - drift, y);
      ctx.stroke();
    }

    const rad = radius();
    const visited = new Set(r.path);
    const onPath = (a: number, b: number) => r.path.some((p, i) => p === a && r.path[i + 1] === b);
    const choices = r.phase === 'playing' ? s.links[r.node] ?? [] : [];
    const last = s.personas.length - 1;
    // Nodes still reachable from where the notice is now.
    const reach = new Set<number>([r.node]);
    for (const layer of s.layers) for (const n of layer) if (reach.has(n)) s.links[n]!.forEach((m) => reach.add(m));

    // Ropes.
    for (let n = 0; n < s.links.length; n += 1) {
      for (const m of s.links[n]!) {
        const a = point(n);
        const b = point(m);
        const used = onPath(n, m);
        const next = r.phase === 'playing' && n === r.node;
        ctx.beginPath();
        const skip = rumorNodePoint(s, m).y - rumorNodePoint(s, n).y > 1.5 / s.layers.length;
        ctx.moveTo(a.x, a.y + rad * 0.9);
        if (skip) {
          const bow = (a.x + b.x) / 2 < w / 2 ? -w * 0.14 : w * 0.14;
          ctx.quadraticCurveTo((a.x + b.x) / 2 + bow, (a.y + b.y) / 2, b.x, b.y - rad);
        } else {
          ctx.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 + rad * 0.6, b.x, b.y - rad);
        }
        if (used) {
          ctx.strokeStyle = P.brass;
          ctx.lineWidth = 3.2;
          ctx.setLineDash([]);
        } else if (next) {
          ctx.strokeStyle = P.ember;
          ctx.lineWidth = 2.4;
          ctx.setLineDash([6, 5]);
          ctx.lineDashOffset = reduced ? 0 : -t / 40;
        } else {
          ctx.strokeStyle = reach.has(n) && reach.has(m) ? 'rgba(138,118,80,0.75)' : 'rgba(138,118,80,0.3)';
          ctx.lineWidth = skip ? 1.6 : 1.4;
          ctx.setLineDash(skip ? [2, 4] : []);
        }
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Lanterns.
    for (let n = 0; n < s.personas.length; n += 1) {
      const { x, y } = point(n);
      const persona = s.personas[n]!;
      const current = n === r.node;
      const choice = choices.includes(n);
      const lit = visited.has(n);
      const away = !lit && !reach.has(n);
      ctx.save();
      ctx.globalAlpha = away ? 0.42 : 1;
      // Glow from the flame inside.
      if (current || choice || lit) {
        const flicker = reduced ? 1 : 0.85 + 0.15 * Math.sin(t / 110 + n * 1.7) * Math.sin(t / 47 + n);
        const pulse = choice && !reduced ? 0.75 + 0.25 * Math.sin(t / 260) : 1;
        const strength = (current ? 0.6 : choice ? 0.38 : 0.2) * flicker * pulse;
        const g = ctx.createRadialGradient(x, y, rad * 0.3, x, y, rad * 2.4);
        g.addColorStop(0, `rgba(242,195,91,${strength})`);
        g.addColorStop(1, 'rgba(242,195,91,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, rad * 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      const scale = pressed === n ? 0.92 : 1;
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      // String it hangs from.
      ctx.strokeStyle = P.rope;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, -rad - 4);
      ctx.lineTo(0, -rad - 1);
      ctx.stroke();
      // Paper body with light from inside.
      const tint = tintFor(persona);
      const body = ctx.createRadialGradient(-rad * 0.25, -rad * 0.3, rad * 0.1, 0, 0, rad * 1.05);
      body.addColorStop(0, lit || current ? '#fff6dc' : tint.light);
      body.addColorStop(0.55, tint.light);
      body.addColorStop(1, tint.dark);
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.ellipse(0, 0, rad * 0.86, rad, 0, 0, Math.PI * 2);
      ctx.fill();
      // Ribs and shade.
      ctx.strokeStyle = 'rgba(20,26,51,0.22)';
      ctx.lineWidth = 1;
      for (const k of [-0.45, 0, 0.45]) {
        ctx.beginPath();
        ctx.ellipse(0, 0, rad * 0.86 * Math.abs(k || 0.02), rad, 0, 0, Math.PI * 2);
        if (k !== 0) ctx.stroke();
      }
      for (const k of [-0.5, 0.5]) {
        ctx.beginPath();
        ctx.moveTo(-rad * 0.84 * Math.sqrt(1 - k * k), rad * k);
        ctx.lineTo(rad * 0.84 * Math.sqrt(1 - k * k), rad * k);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(20,26,51,0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, rad * 0.86, rad, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Brass caps.
      const cap = ctx.createLinearGradient(-rad * 0.5, 0, rad * 0.5, 0);
      cap.addColorStop(0, '#8c6320');
      cap.addColorStop(0.45, '#f0c96a');
      cap.addColorStop(1, '#8c6320');
      ctx.fillStyle = cap;
      ctx.fillRect(-rad * 0.46, -rad - 2, rad * 0.92, 4);
      ctx.fillRect(-rad * 0.38, rad - 2, rad * 0.76, 4);
      drawGlyph(ctx, persona, 0, 0, rad * 1.05);
      ctx.restore();

      // Notice board on a post.
      if (s.boards[n]) {
        const bx = x + rad * 1.05;
        const by = y - rad * 0.2;
        const active = current && r.phase === 'playing' && r.checksLeft > 0;
        ctx.save();
        ctx.globalAlpha = away ? 0.42 : 1;
        ctx.fillStyle = '#5a4226';
        ctx.fillRect(bx + rad * 0.3, by, 2, rad * 1.1);
        ctx.fillStyle = active ? P.brass : '#7a5a33';
        ctx.fillRect(bx, by - rad * 0.42, rad * 0.72, rad * 0.5);
        ctx.fillStyle = P.paper;
        ctx.fillRect(bx + rad * 0.12, by - rad * 0.34, rad * 0.3, rad * 0.32);
        ctx.strokeStyle = active ? P.ember : 'rgba(20,26,51,0.6)';
        ctx.lineWidth = active ? 2 : 1;
        ctx.strokeRect(bx, by - rad * 0.42, rad * 0.72, rad * 0.5);
        ctx.restore();
      }

      // Ink blot on a bent arrival.
      if (n === last && r.phase === 'lost') {
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = 'rgba(200,68,44,0.55)';
        ctx.beginPath();
        for (let i = 0; i <= 16; i += 1) {
          const a = (i / 16) * Math.PI * 2;
          const rr = rad * (1.05 + 0.35 * hash(i + 11));
          ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Focus ring for keyboard play.
      if (focus === n) {
        ctx.save();
        ctx.strokeStyle = P.ember;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(x, y, rad * 1.45, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Name label.
      ctx.save();
      ctx.globalAlpha = away ? 0.5 : 1;
      ctx.font = '600 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const cell = w / (s.layers.find((l) => l.includes(n))?.length ?? 1);
      let label = labels[n] ?? '';
      while (label.length > 2 && ctx.measureText(label).width > cell - 6) label = `${label.slice(0, -2)}…`;
      ctx.fillStyle = 'rgba(13,18,38,0.65)';
      const lw = ctx.measureText(label).width;
      ctx.fillRect(x - lw / 2 - 3, y + rad + 2, lw + 6, 15);
      ctx.fillStyle = current ? P.ember : P.paper;
      ctx.fillText(label, x, y + rad + 3);
      ctx.restore();
    }

    // The note in flight.
    const note = f.note;
    if (note) {
      const k = Math.min(1, (t - note.start) / NOTE_MS);
      const a = point(note.from);
      const b = point(note.to);
      const e = 1 - (1 - k) * (1 - k);
      const x = a.x + (b.x - a.x) * e;
      const y = a.y + (b.y - a.y) * e - Math.sin(e * Math.PI) * rad * 0.8;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(e * Math.PI * 0.5 - 0.3);
      ctx.fillStyle = P.paper;
      ctx.strokeStyle = P.brass;
      ctx.lineWidth = 1.2;
      ctx.fillRect(-6, -4.5, 12, 9);
      ctx.strokeRect(-6, -4.5, 12, 9);
      ctx.beginPath();
      ctx.moveTo(-6, -4.5);
      ctx.lineTo(0, 1);
      ctx.lineTo(6, -4.5);
      ctx.stroke();
      ctx.restore();
      if (k >= 1 && !note.landed) {
        note.landed = true;
        f.note = null;
        land(note.kind, note.to);
      }
    }

    // Rings and particles.
    f.rings = f.rings.filter((ring) => t - ring.start < ring.dur);
    for (const ring of f.rings) {
      const k = (t - ring.start) / ring.dur;
      ctx.save();
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = 3 * (1 - k) + 1;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, reduced ? ring.reach * 0.8 : ring.reach * (0.5 + k * 0.6), 0, Math.PI * 2);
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


  /** A new board event: a note in flight, or an instant mark (checks, refusals, reduced motion). */
  function onEvent(event: RumorBoardEvent) {
    if (event.kind === 'deny' || event.kind === 'check' || read().reducedMotion) land(event.kind, event.node);
    else f.note = { from: event.from, to: event.node, start: f.clock, kind: event.kind, landed: false };
  }

  /** Advances the clocks by a frame (hit-stop freezes the effects, not the rules) and paints it. */
  function frame(ctx: CanvasRenderingContext2D, raw: number) {
    const dt = f.hitstop.consume(raw);
    f.clock += dt;
    draw(ctx, raw, dt);
  }

  function reset() {
    f.note = null;
    f.particles = [];
    f.rings = [];
  }

  return { f, onEvent, frame, reset };
}

export default function RumorNetworkCanvas({ stage, run, names, event, focusNode, pressedNode, reducedMotion, children }: RumorNetworkCanvasProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const live = useRef<RumorPaintInput>({ stage, run, names, focusNode, pressedNode, reducedMotion });
  live.current = { stage, run, names, focusNode, pressedNode, reducedMotion };
  const painterRef = useRef<ReturnType<typeof createRumorPainter> | null>(null);
  if (!painterRef.current) painterRef.current = createRumorPainter(() => live.current);

  useEffect(() => {
    if (event) painterRef.current?.onEvent(event);
  }, [event?.serial]);

  // A new network starts with a clean sky.
  useEffect(() => {
    painterRef.current?.reset();
  }, [stage.key]);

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
    };
    resize();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
    ro?.observe(wrap);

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
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
    };
  }, []);

  return (
    <div ref={wrapRef} data-juice="off" className="relative aspect-9/10 w-full touch-manipulation select-none overflow-hidden rounded-2xl border border-rumor-brass/40 bg-rumor-ink">
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 size-full" />
      {children}
    </div>
  );
}
