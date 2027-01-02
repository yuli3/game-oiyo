import { useEffect, useRef, type ReactNode } from 'react';
import { JUICE, createHitstop, createShake } from '../../lib/games/juice';
import { OLIVE_CABIN as P, SHIP_RED, shipAlarms, shipCrewAsleep, shipStorm, type ShipRun, type ShipStage, type System } from '../../lib/games/one-room-spaceship';

// ─── One-Room Spaceship cabin on a 2D canvas (2026-12-14, indie-bar rebuild) ───────────────────────────────────
// Art direction "olive enamel cabin with brass fittings, the home planet in the window" (OLIVE_CABIN). The top of the
// board is the cabin's one arched window: stars stream past while the engine runs and the home planet (the
// prototype's painting) grows as the route closes. Below it four enamel consoles, one per system, each with its
// prototype sprite, a lit gauge and a brass bezel. A brass captain's badge stands at the captain's console, a crew
// badge at the crew's (asleep on a night shift), and a console with an alarm flashes with its countdown.
// This file draws and animates only: the rules stay in lib/games/one-room-spaceship.ts, and OneRoomSpaceship.tsx lays
// a role="grid" of four transparent buttons over the consoles (the same geometry as shipConsoleRect) for pointer,
// keyboard and screen-reader play.
// Performance: the board paints on demand. A frame loop runs only while the ship flies (stars move, needles ease) or
// an effect is still playing; on the title card, a paused flight, a result screen or with reduced motion it paints
// once per change and stops. The wrapper's size comes from CSS (aspect ratio) in the server render, so nothing
// shifts when the canvas mounts.

export type ShipBoardEventKind = 'station' | 'launch' | 'alarm' | 'fix' | 'miss' | 'deny' | 'fail' | 'clear';
export interface ShipBoardEvent { kind: ShipBoardEventKind; system: System | null; serial: number }

/** The share of the board height taken by the window band; the consoles fill the rest. */
export const SHIP_WINDOW_SHARE = 0.3;
/** Consoles in reading order, two per row: the grid overlay uses the same order. */
export const SHIP_CONSOLE_ORDER: readonly (readonly System[])[] = [['oxygen', 'cooling'], ['power', 'thrust']];

export interface ShipPaintInput {
  stage: ShipStage;
  run: ShipRun;
  /** Console labels in the page language. */
  labels: Record<System, string>;
  /** Short words drawn on the board: captain, crew, asleep, route. */
  words: { captain: string; crew: string; asleep: string; route: string };
  paused: boolean;
  focus: System | null;
  pressed: System | null;
  reducedMotion: boolean;
  /** Systems whose readings this screen hides (Duo split view): the gauge shows empty with a dash. */
  hidden?: readonly System[];
}

/** A console's rectangle in board pixels. */
export function shipConsoleRect(system: System, w: number, h: number): { x: number; y: number; w: number; h: number } {
  const top = h * SHIP_WINDOW_SHARE;
  const row = SHIP_CONSOLE_ORDER.findIndex((r) => r.includes(system));
  const col = SHIP_CONSOLE_ORDER[row]!.indexOf(system);
  const cw = w / 2;
  const ch = (h - top) / 2;
  return { x: col * cw, y: top + row * ch, w: cw, h: ch };
}

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; gravity: number }
interface Ring { x: number; y: number; start: number; dur: number; color: string; reach: number }

type Sprites = Partial<Record<System | 'home', HTMLImageElement>>;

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
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

const GAUGE_OF: Record<System, 'oxygen' | 'heat' | 'power' | 'distance'> = { oxygen: 'oxygen', cooling: 'heat', power: 'power', thrust: 'distance' };

/** Whether a gauge is in the red (heat counts the other way). */
function inRed(system: System, value: number): boolean {
  if (system === 'cooling') return value > SHIP_RED.high;
  if (system === 'thrust') return false;
  return value < SHIP_RED.low;
}

/** The board's drawing and effects state, apart from React so a test can paint every stage with a stub context. */
export function createShipPainter(read: () => ShipPaintInput) {
  const f = {
    particles: [] as Particle[],
    rings: [] as Ring[],
    clock: 0,
    travel: 0,
    flash: 0,
    shake: createShake({ reducedMotion: () => read().reducedMotion }),
    hitstop: createHitstop({ reducedMotion: () => read().reducedMotion }),
    size: { w: 0, h: 0 },
    shown: { oxygen: 75, heat: 25, power: 75, distance: 0 },
    sprites: {} as Sprites,
  };

  function centre(system: System | null) {
    const { w, h } = f.size;
    if (!system) return { x: w / 2, y: h * SHIP_WINDOW_SHARE * 0.5 };
    const r = shipConsoleRect(system, w, h);
    return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  }

  function burst(x: number, y: number, n: number, colors: readonly string[], speed: number, gravity: number, up = false) {
    for (let i = 0; i < n; i += 1) {
      const a = up ? -Math.PI / 2 + (Math.random() - 0.5) * 1.8 : Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.8);
      const max = 380 + Math.random() * 480;
      f.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: max, max, size: 1.5 + Math.random() * 2.5, color: colors[i % colors.length]!, gravity });
    }
  }

  /** A new board event: rings, bursts, shakes and stops. Reduced motion keeps the rings and drops the movement. */
  function onEvent(event: ShipBoardEvent) {
    const { x, y } = centre(event.system);
    const reduced = read().reducedMotion;
    const reach = Math.min(f.size.w, f.size.h) * 0.16;
    const ring = (color: string, k: number, dur = 520) => f.rings.push({ x, y, start: f.clock, dur, color, reach: reach * k });
    switch (event.kind) {
      case 'station':
        ring(P.lamp, 1);
        if (!reduced) burst(x, y, 6, [P.lamp, P.brass], 0.08, 0);
        break;
      case 'launch':
        f.flash = 1;
        ring(P.lamp, 2.2, 700);
        f.shake.kick(JUICE.shake.light, JUICE.shake.durationMs);
        break;
      case 'alarm':
        ring(P.alarm, 1.3, 600);
        break;
      case 'fix':
        ring(P.coolant, 1.4);
        if (!reduced) burst(x, y, 16, [P.coolant, P.lamp, P.cream], 0.12, -0.00005);
        break;
      case 'miss':
        ring(P.alarm, 2, 700);
        if (!reduced) burst(x, y, 22, [P.alarm, P.flare, '#4a1a10'], 0.16, 0.0003);
        f.hitstop.trigger(JUICE.hitstop.hit + 5);
        f.shake.kick(JUICE.shake.heavy, JUICE.shake.durationMs);
        break;
      case 'deny':
        ring(P.flare, 0.8, 300);
        f.shake.kick(2, 120);
        break;
      case 'fail':
        ring(P.alarm, 3, 900);
        if (!reduced) burst(x, y, 36, [P.alarm, P.flare, P.void], 0.2, 0.0004);
        f.hitstop.trigger(JUICE.hitstop.boss);
        f.shake.kick(JUICE.shake.fail, JUICE.shake.failMs);
        break;
      case 'clear':
        f.flash = 1;
        ring(P.lamp, 3, 1000);
        ring(P.coolant, 2, 700);
        if (!reduced) burst(x, y, 40, [P.lamp, P.brass, P.cream, P.coolant], 0.22, -0.00008, true);
        f.hitstop.trigger(65);
        f.shake.kick(JUICE.shake.light, JUICE.shake.durationMs);
        break;
    }
  }

  function drawWindow(ctx: CanvasRenderingContext2D, input: ShipPaintInput, w: number, top: number, t: number) {
    const { stage, run, reducedMotion: reduced } = input;
    const pad = 8;
    const wx = pad;
    const wy = pad;
    const ww = w - pad * 2;
    const wh = top - pad * 1.5;
    // Brass frame with an arched top.
    ctx.save();
    const frame = ctx.createLinearGradient(0, wy, 0, wy + wh);
    frame.addColorStop(0, '#e6c983');
    frame.addColorStop(0.5, P.brass);
    frame.addColorStop(1, '#6e5526');
    ctx.fillStyle = frame;
    roundRect(ctx, wx - 3, wy - 3, ww + 6, wh + 6, Math.min(48, wh * 0.5));
    ctx.fill();
    roundRect(ctx, wx, wy, ww, wh, Math.min(44, wh * 0.46));
    ctx.clip();
    // Deep space.
    const space = ctx.createLinearGradient(0, wy, 0, wy + wh);
    space.addColorStop(0, '#05080b');
    space.addColorStop(1, '#0e1a16');
    ctx.fillStyle = space;
    ctx.fillRect(wx, wy, ww, wh);
    // The home planet rises from the lower right as the route closes.
    const progress = Math.min(1, f.shown.distance / Math.max(1, stage.target));
    const home = f.sprites.home;
    const pr = wh * (0.9 + progress * 1.4);
    const px = wx + ww * (0.98 - progress * 0.18);
    const py = wy + wh * (1.75 - progress * 0.75);
    if (home && home.complete && home.naturalWidth > 0) {
      // The painting's planet sits at about (0.62, 0.9) of the image with a radius of about 0.6 of its height.
      const scale = pr / (home.naturalHeight * 0.62);
      ctx.globalAlpha = 0.85;
      ctx.drawImage(home, px - home.naturalWidth * 0.62 * scale, py - home.naturalHeight * 0.9 * scale, home.naturalWidth * scale, home.naturalHeight * scale);
      ctx.globalAlpha = 1;
    } else {
      const g = ctx.createRadialGradient(px - pr * 0.3, py - pr * 0.4, pr * 0.1, px, py, pr);
      g.addColorStop(0, '#9fbf86');
      g.addColorStop(0.7, '#3d6b4c');
      g.addColorStop(1, '#152a22');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }
    // Stars stream past while the engine runs.
    const speed = run.captain === 'thrust' ? 1 : run.crew === 'thrust' ? 0.7 : 0.15;
    for (let i = 0; i < 46; i += 1) {
      const depth = 0.3 + hash(i * 5 + 3) * 0.7;
      const sx = wx + ((hash(i * 3 + 1) * ww - f.travel * depth * 0.6) % ww + ww) % ww;
      const sy = wy + hash(i * 7 + 2) * wh;
      const len = reduced || run.phase !== 'flying' ? 1.4 : 1.4 + speed * depth * 10;
      ctx.fillStyle = `rgba(237,241,218,${0.25 + depth * 0.6})`;
      ctx.fillRect(sx, sy, len, 1.4);
    }
    // An ion storm: a green-gold shimmer over the glass.
    if (shipStorm(stage, run.beat) && run.phase === 'flying') {
      const a = reduced ? 0.18 : 0.12 + 0.08 * Math.sin(t / 180);
      ctx.fillStyle = `rgba(201,163,90,${a})`;
      ctx.fillRect(wx, wy, ww, wh);
    }
    if (f.flash > 0) {
      ctx.fillStyle = `rgba(236,217,139,${f.flash * 0.45})`;
      ctx.fillRect(wx, wy, ww, wh);
    }
    // Glass glint.
    ctx.strokeStyle = 'rgba(237,241,218,0.12)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(wx + ww * 0.08, wy + wh * 0.85);
    ctx.lineTo(wx + ww * 0.28, wy + wh * 0.12);
    ctx.stroke();
    ctx.restore();

    // Route bar on the sill.
    const bx = wx + 12;
    const bw = ww - 24;
    const by = wy + wh - 22;
    ctx.save();
    ctx.fillStyle = 'rgba(11,18,15,0.78)';
    roundRect(ctx, bx - 6, by - 4, bw + 12, 20, 8);
    ctx.fill();
    ctx.fillStyle = '#2a3a2e';
    roundRect(ctx, bx + 64, by + 3, bw - 64 - 54, 6, 3);
    ctx.fill();
    const routeHidden = input.hidden?.includes('thrust') ?? false;
    const fillW = routeHidden ? 0 : (bw - 64 - 54) * progress;
    const bar = ctx.createLinearGradient(bx + 64, 0, bx + 64 + fillW, 0);
    bar.addColorStop(0, P.brass);
    bar.addColorStop(1, P.lamp);
    ctx.fillStyle = bar;
    roundRect(ctx, bx + 64, by + 3, Math.max(6, fillW), 6, 3);
    ctx.fill();
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = P.lamp;
    ctx.textAlign = 'left';
    let route = input.words.route;
    while (route.length > 2 && ctx.measureText(route).width > 58) route = `${route.slice(0, -2)}…`;
    ctx.fillText(route, bx, by + 6);
    ctx.textAlign = 'right';
    ctx.fillStyle = P.cream;
    ctx.fillText(routeHidden ? '—' : `${Math.floor(f.shown.distance)}/${stage.target}`, bx + bw, by + 6);
    ctx.restore();
  }

  function drawBadge(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, kind: 'captain' | 'crew' | 'asleep', label: string) {
    ctx.save();
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
    if (kind === 'captain') {
      g.addColorStop(0, '#fbeab0');
      g.addColorStop(0.6, P.brass);
      g.addColorStop(1, '#6e5526');
    } else {
      g.addColorStop(0, '#d3e0c4');
      g.addColorStop(0.6, '#8aa07a');
      g.addColorStop(1, '#3a4a33');
    }
    ctx.fillStyle = g;
    ctx.globalAlpha = kind === 'asleep' ? 0.55 : 1;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(11,18,15,0.7)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // A helmet: dome and visor.
    ctx.fillStyle = 'rgba(11,18,15,0.82)';
    ctx.beginPath();
    ctx.arc(x, y + r * 0.08, r * 0.5, Math.PI, 0);
    ctx.lineTo(x + r * 0.5, y + r * 0.32);
    ctx.lineTo(x - r * 0.5, y + r * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = kind === 'captain' ? P.lamp : P.coolant;
    roundRect(ctx, x - r * 0.34, y - r * 0.08, r * 0.68, r * 0.22, r * 0.1);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const lw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(11,18,15,0.8)';
    ctx.fillRect(x - lw / 2 - 3, y + r + 1, lw + 6, 15);
    ctx.fillStyle = kind === 'captain' ? P.lamp : P.cream;
    ctx.fillText(label, x, y + r + 2);
    ctx.restore();
  }

  function drawConsole(ctx: CanvasRenderingContext2D, input: ShipPaintInput, system: System, t: number) {
    const { run, stage, labels, focus, pressed, reducedMotion: reduced } = input;
    const { w, h } = f.size;
    const box = shipConsoleRect(system, w, h);
    const inset = 5;
    const scale = pressed === system ? 0.95 : 1;
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.translate(-cx, -cy);
    const x = box.x + inset;
    const y = box.y + inset;
    const bw = box.w - inset * 2;
    const bh = box.h - inset * 2;
    const alarm = run.phase === 'flying' ? shipAlarms(stage, run.beat).find((a) => a.system === system) : undefined;
    const captainHere = run.captain === system;
    const crewHere = run.crew === system;
    // Brass bezel and olive enamel face, lit from the top left.
    const bezel = ctx.createLinearGradient(x, y, x + bw, y + bh);
    bezel.addColorStop(0, '#e2c47c');
    bezel.addColorStop(0.5, P.brass);
    bezel.addColorStop(1, '#5c4620');
    ctx.fillStyle = bezel;
    roundRect(ctx, x, y, bw, bh, 12);
    ctx.fill();
    const face = ctx.createLinearGradient(x, y, x, y + bh);
    face.addColorStop(0, captainHere ? '#556e49' : '#4a6140');
    face.addColorStop(0.55, P.enamel);
    face.addColorStop(1, '#263222');
    ctx.fillStyle = face;
    roundRect(ctx, x + 3, y + 3, bw - 6, bh - 6, 10);
    ctx.fill();
    // Alarm: the console flashes red.
    if (alarm) {
      const pulse = reduced ? 0.4 : 0.25 + 0.25 * (0.5 + 0.5 * Math.sin(t / 120));
      ctx.fillStyle = `rgba(226,96,63,${pulse})`;
      roundRect(ctx, x + 3, y + 3, bw - 6, bh - 6, 10);
      ctx.fill();
    }
    // Rivets.
    ctx.fillStyle = 'rgba(11,18,15,0.45)';
    for (const [rx, ry] of [[x + 9, y + 9], [x + bw - 9, y + 9], [x + 9, y + bh - 9], [x + bw - 9, y + bh - 9]] as const) {
      ctx.beginPath();
      ctx.arc(rx, ry, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    // Label.
    ctx.font = '800 13px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    let label = labels[system];
    while (label.length > 2 && ctx.measureText(label).width > bw - 60) label = `${label.slice(0, -2)}…`;
    // A dark plate under the label keeps it readable on a lit or flashing face (measured >= 4.5:1).
    ctx.fillStyle = 'rgba(11,18,15,0.6)';
    roundRect(ctx, x + 8, y + 8, ctx.measureText(label).width + 8, 19, 5);
    ctx.fill();
    ctx.fillStyle = P.cream;
    ctx.fillText(label, x + 12, y + 11);
    // Sprite from the prototype, or a drawn lamp while it loads.
    const icon = Math.min(bh * 0.42, bw * 0.34);
    const ix = x + 12;
    const iy = y + 30;
    const sprite = f.sprites[system];
    if (sprite && sprite.complete && sprite.naturalWidth > 0) {
      ctx.drawImage(sprite, ix, iy, icon, icon);
    } else {
      const g = ctx.createRadialGradient(ix + icon * 0.4, iy + icon * 0.4, 2, ix + icon / 2, iy + icon / 2, icon / 2);
      g.addColorStop(0, P.lamp);
      g.addColorStop(1, '#5c4620');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(ix + icon / 2, iy + icon / 2, icon / 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Gauge: a lit vertical tube on the right with its value.
    const key = GAUGE_OF[system];
    const raw = f.shown[key];
    const value = system === 'thrust' ? Math.min(100, (raw / Math.max(1, stage.target)) * 100) : raw;
    const gx = x + bw - 28;
    const gy = y + 12;
    const gh = bh - 40;
    ctx.fillStyle = 'rgba(11,18,15,0.75)';
    roundRect(ctx, gx, gy, 14, gh, 6);
    ctx.fill();
    const concealed = input.hidden?.includes(system) ?? false;
    const red = !concealed && system !== 'thrust' && inRed(system, raw);
    const level = concealed ? 0 : Math.max(0, Math.min(100, value)) / 100;
    const tube = ctx.createLinearGradient(gx, 0, gx + 14, 0);
    const lit = system === 'cooling' ? (red ? P.alarm : P.coolant) : red ? P.alarm : system === 'thrust' ? P.lamp : '#b9d27c';
    tube.addColorStop(0, lit);
    tube.addColorStop(0.5, '#f6f3df');
    tube.addColorStop(1, lit);
    ctx.fillStyle = tube;
    roundRect(ctx, gx + 2, gy + 2 + (gh - 4) * (1 - level), 10, Math.max(2, (gh - 4) * level), 4);
    ctx.fill();
    // Red line on the tube.
    const line = system === 'cooling' ? SHIP_RED.high / 100 : SHIP_RED.low / 100;
    if (system !== 'thrust') {
      ctx.fillStyle = P.flare;
      ctx.fillRect(gx - 3, gy + 2 + (gh - 4) * (1 - line), 20, 1.5);
    }
    ctx.font = '800 13px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    const text = concealed ? '—' : system === 'thrust' ? (captainHere || crewHere ? `+${captainHere ? '1.6' : '1.1'}` : '+0.2') : `${Math.round(raw)}%`;
    ctx.fillStyle = 'rgba(11,18,15,0.8)';
    const tw = ctx.measureText(text).width;
    ctx.fillRect(x + bw - 8 - tw - 4, y + bh - 25, tw + 8, 18);
    ctx.fillStyle = red ? P.flare : P.lamp;
    ctx.fillText(text, x + bw - 8, y + bh - 9);
    // Badges.
    const br = Math.max(9, Math.min(14, bh * 0.12));
    if (captainHere) drawBadge(ctx, ix + icon + br + 4, iy + br, br, 'captain', input.words.captain);
    if (crewHere) drawBadge(ctx, ix + br, y + bh - br - 20, br, 'crew', input.words.crew);
    if (system === 'thrust' && run.crew === null && run.phase === 'flying' && shipCrewAsleep(stage, run.beat)) {
      drawBadge(ctx, ix + br, y + bh - br - 20, br, 'asleep', input.words.asleep);
    }
    // Alarm countdown, big in the middle.
    if (alarm) {
      const left = alarm.due - run.beat;
      ctx.font = '900 30px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(11,18,15,0.75)';
      ctx.beginPath();
      ctx.arc(x + bw * 0.5, y + bh * 0.56, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = P.flare;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = P.flare;
      ctx.fillText(String(left), x + bw * 0.5, y + bh * 0.56 + 1);
    }
    // Keyboard focus ring.
    if (focus === system) {
      ctx.strokeStyle = P.lamp;
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 4]);
      roundRect(ctx, x - 1, y - 1, bw + 2, bh + 2, 13);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  function draw(ctx: CanvasRenderingContext2D, raw: number, dt: number) {
    const input = read();
    const { w, h } = f.size;
    if (w <= 0 || h <= 0) return;
    const t = f.clock;
    const off = f.shake.sample(raw);
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    ctx.translate(off.x, off.y);
    // Cabin wall: dark olive with a lamp's warm wash from above.
    const wall = ctx.createLinearGradient(0, 0, 0, h);
    wall.addColorStop(0, P.hull);
    wall.addColorStop(1, P.void);
    ctx.fillStyle = wall;
    ctx.fillRect(-8, -8, w + 16, h + 16);
    const lamp = ctx.createRadialGradient(w / 2, h * SHIP_WINDOW_SHARE, 10, w / 2, h * SHIP_WINDOW_SHARE, w * 0.8);
    lamp.addColorStop(0, 'rgba(236,217,139,0.10)');
    lamp.addColorStop(1, 'rgba(236,217,139,0)');
    ctx.fillStyle = lamp;
    ctx.fillRect(0, 0, w, h);
    drawWindow(ctx, input, w, h * SHIP_WINDOW_SHARE, t);
    for (const row of SHIP_CONSOLE_ORDER) for (const system of row) drawConsole(ctx, input, system, t);
    // A lost ship: the cabin lights fail to red.
    if (input.run.phase === 'lost') {
      ctx.fillStyle = 'rgba(226,96,63,0.16)';
      ctx.fillRect(0, 0, w, h);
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
      ctx.arc(ring.x, ring.y, input.reducedMotion ? ring.reach * 0.8 : ring.reach * (0.5 + k * 0.6), 0, Math.PI * 2);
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
    const input = read();
    const dt = f.hitstop.consume(raw);
    f.clock += dt;
    const flying = input.run.phase === 'flying' && !input.paused;
    if (flying && !input.reducedMotion) {
      const speed = input.run.captain === 'thrust' ? 1 : input.run.crew === 'thrust' ? 0.7 : 0.15;
      f.travel += dt * 0.06 * speed;
    }
    // Needles ease toward the rule values; reduced motion (or no frame time) snaps.
    const k = input.reducedMotion || dt <= 0 ? 1 : Math.min(1, dt / 180);
    const target = { oxygen: input.run.oxygen, heat: input.run.heat, power: input.run.power, distance: input.run.distance };
    for (const key of Object.keys(target) as (keyof typeof target)[]) f.shown[key] += (target[key] - f.shown[key]) * k;
    f.flash = Math.max(0, f.flash - dt / 500);
    draw(ctx, raw, dt);
  }

  /** Whether another frame is needed: the ship moving, a needle still easing, or an effect still playing. */
  function busy(): boolean {
    const input = read();
    if (input.run.phase === 'flying' && !input.paused && !input.reducedMotion) return true;
    const r = input.run;
    const easing = Math.abs(f.shown.oxygen - r.oxygen) + Math.abs(f.shown.heat - r.heat) + Math.abs(f.shown.power - r.power) + Math.abs(f.shown.distance - r.distance) > 0.05;
    return easing || f.particles.length > 0 || f.rings.length > 0 || f.shake.active || f.hitstop.frozen || f.flash > 0;
  }

  /** A new stage or a restored flight: clear the effects and put the needles where the rules are. */
  function reset() {
    const r = read().run;
    f.particles = [];
    f.rings = [];
    f.flash = 0;
    f.shown = { oxygen: r.oxygen, heat: r.heat, power: r.power, distance: r.distance };
  }

  return { f, onEvent, frame, busy, reset };
}

export interface OneRoomSpaceshipCanvasProps extends ShipPaintInput {
  event: ShipBoardEvent | null;
  /** Bumped when a stage starts or a flight is restored. */
  resetKey: string;
  /** The input layer (role="grid") and overlays (title, result). */
  children: ReactNode;
}

const SPRITES: Record<System | 'home', string> = {
  oxygen: '/prototypes/one-room-spaceship-oxygen.webp',
  cooling: '/prototypes/one-room-spaceship-cooling.webp',
  power: '/prototypes/one-room-spaceship-power.webp',
  thrust: '/prototypes/one-room-spaceship-thrust.webp',
  home: '/prototypes/one-room-spaceship-home.webp',
};

export default function OneRoomSpaceshipCanvas({ event, resetKey, children, ...paint }: OneRoomSpaceshipCanvasProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const live = useRef<ShipPaintInput>(paint);
  live.current = paint;
  const painterRef = useRef<ReturnType<typeof createShipPainter> | null>(null);
  if (!painterRef.current) painterRef.current = createShipPainter(() => live.current);
  // Starts the frame loop if it is not running; the loop stops itself when nothing moves.
  const kickRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    if (event) painterRef.current?.onEvent(event);
    kickRef.current();
  }, [event?.serial]);

  useEffect(() => {
    painterRef.current?.reset();
    kickRef.current();
  }, [resetKey]);

  // Repaint on every change the board shows (each beat, a move, pause, focus, press).
  useEffect(() => {
    kickRef.current();
  }, [paint.run, paint.paused, paint.focus, paint.pressed, paint.reducedMotion, paint.labels, paint.words]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    const painter = painterRef.current;
    if (!canvas || !wrap || !painter) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      const raw = last ? Math.min(64, now - last) : 16;
      last = now;
      painter.frame(ctx, document.hidden ? 0 : raw);
      if (painter.busy() && !document.hidden) raf = requestAnimationFrame(tick);
      else { raf = 0; last = 0; }
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };
    kickRef.current = kick;
    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      painter.f.size = { w: rect.width, h: rect.height };
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      kick();
    };
    resize();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
    ro?.observe(wrap);
    // Sprites load after the board is up; each one repaints once when it arrives.
    for (const [key, src] of Object.entries(SPRITES) as [System | 'home', string][]) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = kick;
      img.src = src;
      painter.f.sprites[key] = img;
    }
    const onVisible = () => { if (!document.hidden) kick(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      kickRef.current = () => undefined;
      ro?.disconnect();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  return (
    <div ref={wrapRef} data-juice="off" className="relative aspect-10/11 w-full touch-manipulation select-none overflow-hidden rounded-2xl border border-ship-brass/40 bg-ship-hull">
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 size-full" />
      {children}
    </div>
  );
}
