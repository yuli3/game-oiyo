// Deep Probe: the loop, the controls and the pointer to the next job. React (DeepProbe.tsx) draws the panels and calls in.
import { CATCH_SPEED, DT, loadSim, P, S, SURVEY_CELL, SURVEY_CELLS, type DeepSim, type Job, type SimEvent } from '../../../lib/games/deep-probe/sim';
import { JOB_COLOR, Scene, type Quality } from './scene';

export type Mode = 'title' | 'play' | 'ended';
export interface Hud {
  mode: Mode; seconds: number; depth: number; rating: number; battery: number; hull: number; speed: number; altitude: number;
  heat: number; creak: number; silt: number; pingWait: number; jobs: Job[]; allDone: boolean; holding: number; hold: number; homeHold: number;
  /** Bearing of the last faint echo relative to the probe's nose (-1 left .. 1 right), or null. */
  echo: number | null; stung: number; jelly: number; aim: number;
  /** What to fix to finish the job in reach: lining up a photo, or slowing to a hover. */
  hint: 'tooFast' | 'tooFar' | 'turnTo' | 'level' | 'holdStill' | 'matchSpeed' | 'goLow' | 'goOver' | null;
}
/** Events that finish a job, and whose colour their burst takes. */
const WIN_KIND = { sample: 'sample', photo: 'photo', ring: 'rings', got: 'beacon', sensor: 'sensor', surveyed: 'survey', caught: 'float', deliver: 'tow', hook: 'tow' } as const;

export interface Arrow { visible: boolean; onScreen: boolean; x: number; y: number; angle: number; distance: number; kind: Job['kind'] | 'home' | 'echo' }
export interface Sound { thrust: number; speed: number; heat: number; creak: number; depth: number; silt: number }
export interface EngineOptions {
  canvas: HTMLCanvasElement;
  quality: Quality;
  reducedMotion: boolean;
  onHud(h: Hud): void;
  onEvent(e: SimEvent): void;
  onArrow(a: Arrow): void;
  onSound(s: Sound): void;
  onLost(): void;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const KEYS = new Set(['w', 'a', 's', 'd', 'r', 'f', 'e', 'q', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'pageup', 'pagedown', ' ']);

export class Engine {
  mode: Mode = 'title';
  index = 0;
  seed = 1;
  private readonly keys = new Set<string>();
  /** Touch stick: ahead and turn, -1..1; and the rise buttons. */
  private stick = { ahead: 0, turn: 0, on: false };
  private riseHold = 0;
  private look = { id: -1, x: 0, idle: 9 };
  private ahead = 0;
  private turn = 0;
  private rise = 0;
  private auto = false;
  private raf = 0;
  private last = 0;
  private acc = 0;
  /** Hit-stop: seconds the world holds still after a hard knock. */
  private hold = 0;
  private paused = false;
  private disposed = false;
  private hudAt = 0;
  private time = 0;
  private clock = 0;
  private slow = 0;
  private readonly arrow: Arrow = { visible: false, onScreen: false, x: 0, y: 0, angle: 0, distance: 0, kind: 'sample' };
  private unbind: () => void = () => {};

  private constructor(private readonly o: EngineOptions, readonly sim: DeepSim, readonly scene: Scene) {}

  static async create(o: EngineOptions): Promise<Engine> {
    const sim = await loadSim();
    const scene = new Scene(o.canvas, sim, o.quality);
    const e = new Engine(o, sim, scene);
    e.fit();
    e.bind();
    e.showcase();
    e.raf = requestAnimationFrame(e.loop);
    return e;
  }

  private fit() { const r = this.o.canvas.getBoundingClientRect(); this.scene.resize(r.width || 1, r.height || 1); }

  // ---- modes ----------------------------------------------------------------------------------------------------

  /** The title: the autopilot on a mid-depth dive while the camera trails it. */
  showcase(index = 4, seed = 20261226) {
    this.mode = 'title';
    this.open(index, seed);
    this.sim.auto(60 * 25);
    this.sim.events();
  }

  start(index: number, seed: number) {
    this.mode = 'play';
    this.auto = false;
    this.open(index, seed);
  }

  private open(index: number, seed: number) {
    this.index = index; this.seed = seed >>> 0;
    this.sim.start(index, this.seed);
    this.sim.events();
    this.scene.dive();
    this.scene.orbit = 0;
    this.keys.clear();
    this.ahead = this.turn = this.rise = this.acc = 0;
    this.stick = { ahead: 0, turn: 0, on: false };
    this.riseHold = 0;
  }

  autopilot(on: boolean) { this.auto = on; }
  setPaused(p: boolean) { this.paused = p; this.last = 0; if (p) this.keys.clear(); }
  ping() { if (this.mode === 'play' && !this.auto) this.sim.ping(); }
  /** Touch controls from the panel. */
  setStick(ahead: number, turn: number, on: boolean) { this.stick = { ahead: clamp(ahead, -1, 1), turn: clamp(turn, -1, 1), on }; }
  setRise(v: number) { this.riseHold = clamp(v, -1, 1); }

  // ---- input ----------------------------------------------------------------------------------------------------

  private bind() {
    const c = this.o.canvas;
    const down = (e: KeyboardEvent) => {
      if (this.mode !== 'play' || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(t.tagName) && e.key === ' ') return;
      const k = e.key.toLowerCase();
      if (!KEYS.has(k)) return;
      e.preventDefault();
      if (k === ' ') { if (!e.repeat) this.ping(); return; }
      this.keys.add(k);
    };
    const up = (e: KeyboardEvent) => { this.keys.delete(e.key.toLowerCase()); };
    const blur = () => { this.keys.clear(); this.look.id = -1; };
    const pd = (e: PointerEvent) => {
      if (this.look.id >= 0 || e.pointerType === 'touch') return;
      this.look = { id: e.pointerId, x: e.clientX, idle: 0 };
      try { c.setPointerCapture(e.pointerId); } catch { /* the pointer already left */ }
    };
    const pm = (e: PointerEvent) => {
      if (e.pointerId !== this.look.id) return;
      this.scene.orbit = clamp(this.scene.orbit - (e.clientX - this.look.x) * 0.006, -2.6, 2.6);
      this.look.x = e.clientX; this.look.idle = 0;
    };
    const pu = (e: PointerEvent) => { if (e.pointerId === this.look.id) this.look.id = -1; };
    const lost = (e: Event) => { e.preventDefault(); this.o.onLost(); };
    const resize = () => this.fit();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(c);
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', blur); window.addEventListener('resize', resize);
    c.addEventListener('pointerdown', pd); window.addEventListener('pointermove', pm); window.addEventListener('pointerup', pu); window.addEventListener('pointercancel', pu);
    c.addEventListener('webglcontextlost', lost);
    this.unbind = () => {
      ro?.disconnect();
      window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); window.removeEventListener('resize', resize);
      c.removeEventListener('pointerdown', pd); window.removeEventListener('pointermove', pm); window.removeEventListener('pointerup', pu); window.removeEventListener('pointercancel', pu);
      c.removeEventListener('webglcontextlost', lost);
    };
  }

  private readInput() {
    const k = this.keys;
    const has = (...n: string[]) => (n.some((x) => k.has(x)) ? 1 : 0);
    let a = has('w', 'arrowup') - has('s', 'arrowdown');
    let t = has('d', 'arrowright') - has('a', 'arrowleft');
    let r = has('r', 'e', 'pageup') - has('f', 'q', 'pagedown');
    if (this.stick.on) { a = this.stick.ahead; t = this.stick.turn; }
    if (this.riseHold) r = this.riseHold;
    const go = (from: number, to: number, rate: number) => from + clamp(to - from, -rate * DT, rate * DT);
    this.ahead = go(this.ahead, a, 3);
    this.turn = go(this.turn, t, t === 0 ? 6 : 4);
    this.rise = go(this.rise, r, 4);
  }

  // ---- loop -----------------------------------------------------------------------------------------------------

  private readonly loop = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const gap = this.last ? (now - this.last) / 1000 : 0;
    this.last = now;
    if (this.paused) return;
    // A slow device gets a smaller picture rather than a slideshow.
    if (gap > 0.04 && gap < 0.5) { this.slow += 1; if (this.slow > 40 && this.scene.scale > 0.55) { this.slow = 0; this.scene.scale *= 0.85; this.fit(); } }
    else if (gap > 0) this.slow = Math.max(0, this.slow - 0.5);
    this.frame(Math.min(0.1, gap));
  };

  /** Move the world by `dt` and draw. Tests call this themselves after stop(). */
  frame(dt: number) {
    if (this.hold > 0) { this.hold -= dt; dt = 0; }
    this.acc += dt;
    this.time += dt;
    let steps = 0;
    while (this.acc >= DT && steps < 8) {
      if (this.mode === 'title' || this.auto) {
        const ph = this.sim.auto(1);
        if (this.mode === 'title' && ph !== 0) this.showcase(this.index, this.seed + 1);
      } else if (this.mode === 'ended') this.sim.step(0, 0, 0);
      else { this.readInput(); this.sim.step(this.ahead, this.turn, this.rise, 1); }
      for (const e of this.sim.events()) this.react(e);
      this.acc -= DT; steps += 1;
    }
    if (steps === 8) this.acc = 0;
    if (this.mode === 'title') {
      this.scene.orbit = 1.1 + Math.sin(this.time * 0.07) * 0.9;
      const r = this.o.canvas.getBoundingClientRect();
      this.scene.shift = r.width > r.height ? 3.2 : 0;
    } else {
      this.scene.shift = 0;
      if (this.look.id < 0) { this.look.idle += dt; if (this.look.idle > 2) this.scene.orbit *= Math.exp(-dt * 1.5); }
    }
    this.scene.draw(this.time, dt);
    this.point();
    const st = this.sim.state;
    this.o.onSound({
      thrust: this.mode === 'ended' ? 0 : Math.abs(st[S.thrust]), speed: clamp(st[S.speed] / 2.5, 0, 1), heat: clamp(st[S.heat], 0, 1),
      creak: clamp(st[S.creak], 0, 1), depth: clamp(st[S.depth] / 11000, 0, 1), silt: clamp(st[S.silt], 0, 1),
    });
    this.hudAt += dt;
    if (this.hudAt > 0.1) { this.hudAt = 0; this.report(); }
  }

  stop() { cancelAnimationFrame(this.raf); this.raf = 0; }
  go() { if (!this.raf) { this.last = 0; this.raf = requestAnimationFrame(this.loop); } }

  private react(e: SimEvent) {
    if (this.mode === 'title') return;
    if (this.mode === 'ended') return;
    this.o.onEvent(e);
    const calm = this.o.reducedMotion ? 0.25 : 1;
    if (e.type === 'bump') {
      // e.value is how fast the probe hit, in m/s (damage starts at 0.9).
      this.scene.shake = Math.min(1, this.scene.shake + clamp((e.value - 0.6) / 2.4, 0.15, 1) * calm);
      this.scene.puff(this.sim.state, clamp((e.value - 0.6) / 2, 0.25, 1));
      if (e.value > 1.4) this.hold = clamp(0.03 + (e.value - 1.4) * 0.03, 0.03, 0.09);
    } else if (e.type in WIN_KIND) {
      // A job done: a burst of its colour where it happened, a tiny pause and a nudge, so it lands.
      const st = this.sim.state, jobs = this.sim.jobs();
      const j = e.type === 'ring' ? null : jobs[Math.round(e.value)];
      const at = j && e.type !== 'photo' && e.type !== 'caught' ? [j.x, j.y + 0.6, j.z] : [st[S.pos], st[S.pos + 1], st[S.pos + 2]];
      this.scene.burst(at[0], at[1], at[2], JOB_COLOR[WIN_KIND[e.type as keyof typeof WIN_KIND]]);
      this.scene.shake = Math.min(1, this.scene.shake + 0.12 * calm);
      if (e.type !== 'ring' && e.type !== 'cell') this.hold = 0.06;
    } else if (e.type === 'sting' || e.type === 'hot') this.scene.shake = Math.min(1, this.scene.shake + 0.35 * calm);
    else if (e.type === 'crushed') this.scene.shake = calm;
    if (e.type === 'won' || e.type === 'crushed' || e.type === 'flat') { this.mode = 'ended'; this.auto = false; this.report(); }
  }

  /** What to head for: the nearest job whose place is known, then the lift; or the bearing of the last echo. */
  goal(): { x: number; y: number; z: number; kind: Arrow['kind'] } | null {
    if (this.mode !== 'play') return null;
    const st = this.sim.state, plan = this.sim.plan;
    const px = st[S.pos], py = st[S.pos + 1], pz = st[S.pos + 2];
    if (st[S.allDone] > 0) return { x: plan[P.lift], y: plan[P.lift + 1] - 1, z: plan[P.lift + 2], kind: 'home' };
    let best: { x: number; y: number; z: number; kind: Arrow['kind'] } | null = null, d = Infinity;
    const bigs = this.sim.bigs();
    const jobs = this.sim.jobs();
    // A crate on the cable: the way is home.
    if (jobs.some((j) => j.kind === 'tow' && !j.done && j.count > 0)) return { x: plan[P.lift], y: plan[P.lift + 1] - 1, z: plan[P.lift + 2], kind: 'tow' };
    for (const j of jobs) {
      if (j.done) continue;
      if (j.kind === 'beacon' && j.count === 0) continue;
      let at = { x: j.x, y: j.y, z: j.z };
      if (j.kind === 'photo') { const o = j.extra * 6; if (o + 2 < bigs.length) at = { x: bigs[o], y: bigs[o + 1], z: bigs[o + 2] }; }
      if (j.kind === 'survey') {
        // Point at the nearest cell not mapped yet.
        let near = Infinity;
        const half = (SURVEY_CELL * SURVEY_CELLS) / 2;
        for (let c = 0; c < SURVEY_CELLS * SURVEY_CELLS; c += 1) {
          if ((j.count >>> 0) & (1 << c)) continue;
          const x = j.x - half + SURVEY_CELL * ((c % SURVEY_CELLS) + 0.5), z = j.z - half + SURVEY_CELL * (Math.floor(c / SURVEY_CELLS) + 0.5);
          const k = Math.hypot(x - px, z - pz);
          if (k < near) { near = k; at = { x, y: this.sim.groundAt(x, z) + 2, z }; }
        }
      }
      const k = Math.hypot(at.x - px, at.y - py, at.z - pz);
      if (k < d) { d = k; best = { ...at, kind: j.kind }; }
    }
    if (best) return best;
    if (Number.isFinite(st[S.echo]) && st[S.echoAge] < 12) {
      const b = st[S.echo];
      return { x: px + Math.sin(b) * 30, y: py, z: pz + Math.cos(b) * 30, kind: 'echo' };
    }
    return null;
  }

  private point() {
    const a = this.arrow, g = this.goal();
    a.visible = g !== null;
    if (g) {
      const r = this.o.canvas.getBoundingClientRect(), w = r.width, h = r.height;
      const q = this.scene.project([g.x, g.y + 1.5, g.z]);
      const m = 34, top = w < 640 ? 130 : 90, low = w < 640 ? 170 : 110;
      const inside = q.front && q.x > m && q.x < w - m && q.y > top && q.y < h - low;
      let { x, y } = q;
      if (!inside) {
        const cx = w / 2, cy = (top + h - low) / 2;
        let dx = x - cx, dy = y - cy;
        if (!q.front) { dx = -dx; dy = -dy; }
        const k = Math.min((cx - m) / Math.max(1e-3, Math.abs(dx)), (cy - top) / Math.max(1e-3, Math.abs(dy)));
        x = cx + dx * k; y = cy + dy * k;
        a.angle = Math.atan2(dy, dx);
      } else a.angle = Math.PI / 2;
      const st = this.sim.state;
      a.x = x; a.y = y; a.onScreen = inside; a.kind = g.kind;
      a.distance = Math.hypot(g.x - st[S.pos], g.y - st[S.pos + 1], g.z - st[S.pos + 2]);
    }
    this.o.onArrow(a);
  }

  hud(): Hud {
    const st = this.sim.state, plan = this.sim.plan;
    if (this.mode !== 'ended') this.clock = st[S.time];
    const echo = Number.isFinite(st[S.echo]) && st[S.echoAge] < 6 ? -Math.sin(wrap(st[S.echo] - st[S.yaw])) : null;
    return {
      mode: this.mode, seconds: this.clock, depth: st[S.depth], rating: plan[P.rating], battery: st[S.battery], hull: st[S.hull], speed: st[S.speed], altitude: st[S.altitude],
      heat: st[S.heat], creak: st[S.creak], silt: st[S.silt], pingWait: st[S.pingWait], jobs: this.sim.jobs(), allDone: st[S.allDone] > 0, holding: st[S.holding], hold: st[S.hold],
      homeHold: st[S.homeHold], echo, stung: st[S.stung], jelly: st[S.jelly], aim: st[S.aim], hint: this.hint(),
    };
  }

  /** The nearest job in reach and what keeps it from counting, mirroring the rules in dive.rs. */
  private hint(): Hud['hint'] {
    if (this.mode !== 'play') return null;
    const st = this.sim.state, plan = this.sim.plan;
    const px = st[S.pos], py = st[S.pos + 1], pz = st[S.pos + 2], yaw = st[S.yaw], speed = st[S.speed];
    const bigs = this.sim.bigs();
    for (const j of this.sim.jobs()) {
      if (j.done) continue;
      if (j.kind === 'photo') {
        const o = j.extra * 6;
        if (o + 2 >= bigs.length) continue;
        const dx = bigs[o] - px, dy = bigs[o + 1] - py, dz = bigs[o + 2] - pz, d = Math.hypot(dx, dy, dz), flat = Math.hypot(dx, dz) || 1e-3;
        const reach = Math.min(14, plan[P.zone] === 0 ? 14 : plan[P.lamps] * 0.75);
        if (d > reach * 1.6) continue;
        if (speed > 1.6 && d < 9) return 'tooFast';
        if ((dx * Math.sin(yaw) + dz * Math.cos(yaw)) / flat < 0.87) return 'turnTo';
        if (Math.abs(dy / Math.max(d, 1e-3)) > 0.55) return 'level';
        if (d > reach) return 'tooFar';
        return 'holdStill';
      }
      if (j.kind === 'float') {
        const d = Math.hypot(j.x - px, j.y - py, j.z - pz);
        if (d < 10 && Math.hypot(st[S.vel] - j.vel[0], st[S.vel + 1] - j.vel[1], st[S.vel + 2] - j.vel[2]) > CATCH_SPEED) return 'matchSpeed';
        continue;
      }
      if (j.kind === 'survey') {
        const half = (SURVEY_CELL * SURVEY_CELLS) / 2;
        if (Math.abs(px - j.x) > half || Math.abs(pz - j.z) > half) continue;
        if (py - this.sim.groundAt(px, pz) >= 6.5) return 'goLow';
        if (speed >= 2.8) return 'tooFast';
        continue;
      }
      if (j.kind === 'sample' || j.kind === 'sensor' || (j.kind === 'beacon' && j.count > 0) || (j.kind === 'tow' && j.count === 0)) {
        const reach = j.kind === 'sample' ? 3.2 : j.kind === 'sensor' || j.kind === 'tow' ? 3.4 : 3.5;
        if (Math.hypot(j.x - px, j.y - py, j.z - pz) < reach + 1.3) return st[S.holding] >= 0 ? 'holdStill' : 'tooFast';
      }
    }
    // Stopped against rock with the goal behind it: the arrow points through the hill, so say to climb over.
    const g = this.goal();
    if (g && speed < 0.4) {
      const dx = g.x - px, dz = g.z - pz, far = Math.hypot(dx, dz);
      if (far > 8) {
        const ux = dx / far, uz = dz / far;
        for (const r of [3, 6, 9]) if (this.sim.groundAt(px + ux * r, pz + uz * r) > py - 1.5) return 'goOver';
      }
    }
    return null;
  }

  private report() { this.o.onHud(this.hud()); }

  /** What is going on, in words, for tests and for tools that cannot see the canvas. */
  describe() {
    const st = this.sim.state, plan = this.sim.plan;
    return {
      mode: this.mode, dive: this.index + 1, seed: this.seed, seconds: Math.round(st[S.time]), phase: ['diving', 'home', 'crushed', 'flat'][st[S.phase]] ?? 'diving',
      probe: { x: +st[S.pos].toFixed(1), y: +st[S.pos + 1].toFixed(1), z: +st[S.pos + 2].toFixed(1), heading: +st[S.yaw].toFixed(2), depth: Math.round(st[S.depth]), altitude: +st[S.altitude].toFixed(1), speed: +st[S.speed].toFixed(2) },
      battery: Math.round(st[S.battery] * 100), hull: Math.round(st[S.hull]), rating: Math.round(plan[P.rating]), quirks: [plan[P.quirk], plan[P.quirk + 1]].filter((q) => q > 0),
      jobs: this.sim.jobs().map((j) => ({ kind: j.kind, done: j.done, hold: +j.hold.toFixed(2), at: [Math.round(j.x), Math.round(j.y), Math.round(j.z)] })),
      goal: this.goal(), allDone: st[S.allDone] > 0, stars: st[S.stars],
    };
  }

  dispose() {
    this.disposed = true;
    this.stop();
    this.unbind();
    this.scene.dispose();
  }
}
