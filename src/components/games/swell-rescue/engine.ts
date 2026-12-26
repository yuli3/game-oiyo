// Swell Rescue: the loop, the controls and the camera. React (SwellRescue.tsx) draws the panels and calls the methods here.
import type { KeptRun } from '../../../lib/games/swell-rescue/save';
import { DT, FLOATER_STRIDE, loadSim, S, SOUL_STRIDE, type Gear, type SimEvent, type SwellSim, type Weather } from '../../../lib/games/swell-rescue/sim';
import { SEAS, gateYaw, lateCall, setUp, stages, type SeaId, type Stage } from '../../../lib/games/swell-rescue/stages';
import { compose, mat4, type Vec3 } from './gl';
import { LOOKS, labLook, stageLook, type Look } from './looks';
import { grab } from './picture';
import { SeaScene, type Marks, type Quality } from './scene';

export type Mode = 'title' | 'play' | 'lab' | 'ended';
export interface Hud {
  mode: Mode; seconds: number; hull: number; knots: number; throttle: number; gate: number; left: number; aboard: number; hold: number;
  hooked: boolean; tension: number; coldest: number; wind: number; waves: number; ran: number;
  /** Something to stop beside is close: the most knots hands can manage, and whether the boat is slow enough. */
  slow: { most: number; ok: boolean } | null;
  /** A breaker is about to strike: which way to turn, or 'steady' once the boat lies right for it. */
  surge: 'left' | 'right' | 'steady' | null;
  /** Far outside the call. */
  far: boolean;
  /** The fire: flames left, share of the trawler's hull left, and what is wrong with the jet's aim. */
  fire: { left: number; hulk: number; aim: 'ok' | 'near' | 'far' | 'turn' | null } | null;
  /** The barrier: being laid, share left on the drum, how close it is to tearing. */
  spill: { laying: boolean; drum: number; strain: number } | null;
  /** Listening: the engine is quiet enough, a whistle was just heard, people not yet seen. */
  ear: { quiet: boolean; heard: boolean; unseen: number } | null;
}
/** The ring on the water that the boat has to be inside, slowly. */
export interface Reach { x: number; y: number; rx: number; ry: number; ok: boolean }
export interface Arrow { visible: boolean; onScreen: boolean; x: number; y: number; angle: number; distance: number; kind: GoalKind }
export type GoalKind = 'gate' | 'soul' | 'home' | 'tow' | 'fire' | 'post' | 'ring' | 'ear';
export interface Sound { jet: number; fire: number; throttle: number; speed: number; wind: number; sea: number; rain: number; wet: number; tension: number; far: number }
export interface LabState extends Weather { hour: number }
export interface EngineOptions {
  canvas: HTMLCanvasElement;
  quality: Quality;
  reducedMotion: boolean;
  lockScale?: boolean;
  onHud(h: Hud): void;
  onEvent(e: SimEvent): void;
  onArrow(a: Arrow): void;
  onSound(s: Sound): void;
  onThunder(): void;
  /** Another person has been reported, in the middle of a call. */
  onLate(): void;
  onSurge(): void;
  onLost(): void;
}

const ISLANDS: Marks['islands'] = [[-900, 2600, 330, 1], [1500, 3300, 520, 0], [-2700, 1500, 480, 0]];
/** Seconds the bearing of a whistle stays on screen. */
const EAR_SHOWS = 3.2;
/** What deserves a lean-in of the lens. */
const CHEERS: ReadonlySet<string> = new Set(['gate', 'pickup', 'hooked', 'doused', 'closed', 'found', 'won']);
const NO_ISLANDS: Marks['islands'] = [];
/** Metres ahead of the lens and to its side. */
const LENS = [[0, 0], [3, 0], [6, -3], [6, 3], [10, 0]] as const;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Engine {
  mode: Mode = 'title';
  stage: Stage | null = null;
  /** The lever: -0.5 astern .. 1 full ahead. Stays where it is put. */
  lever = 0;
  lab: LabState = { ...SEAS[1].weather, hour: 15 };
  private readonly keys = new Set<string>();
  private steer = { id: -1, x0: 0, y0: 0, x: 0 };
  private look = { id: -1, x: 0, y: 0, idle: 9 };
  private rudder = 0;
  private throttle = 0;
  private auto = false;
  private raf = 0;
  private last = 0;
  private acc = 0;
  private paused = false;
  private disposed = false;
  private slow = 0;
  private quick = 0;
  private hudAt = 0;
  private hitStop = 0;
  private shake = 0;
  private slamKick = 0;
  private lookSet: Look = LOOKS.bay;
  private significant = 1;
  private showTime = 0;
  private weatherDue = 0;
  private skyDue = 0;
  private readonly prevP = new Float32Array(3);
  private readonly prevQ = new Float32Array(4);
  private readonly p = new Float32Array(3);
  private readonly q = new Float32Array(4);
  private readonly boat = mat4();
  private readonly cam = { yaw: 0, turn: 0, tilt: 0, x: 0, y: 6, z: -20, h: 0, near: 0, side: 0, by: 0, hose: 0, hx: 0, hz: 0, high: 0, fx: 0, fz: 0 };
  private clock = 0;
  private surge: Hud['surge'] = null;
  private readonly arrow: Arrow = { visible: false, onScreen: false, x: 0, y: 0, angle: 0, distance: 0, kind: 'gate' };
  private unbind: () => void = () => {};

  private constructor(private readonly o: EngineOptions, readonly sim: SwellSim, readonly scene: SeaScene) {
    scene.reducedMotion = o.reducedMotion;
    scene.onThunder = () => o.onThunder();
    if (o.lockScale) { scene.scale = 1; scene.lockScale = true; }
  }

  static async create(o: EngineOptions, first: SeaId): Promise<Engine> {
    const scene = new SeaScene(o.canvas, o.quality);
    const [sim] = await Promise.all([loadSim(), scene.warm()]);
    const e = new Engine(o, sim, scene);
    scene.resize();
    e.bind();
    e.showcase(first);
    e.raf = requestAnimationFrame(e.loop);
    return e;
  }

  // ---- modes ----------------------------------------------------------------------------------------------------

  private marks(stage: Stage | null, islands: boolean): Marks {
    const gates = stage?.gates ?? [];
    return {
      gates: gates.map(([x, z], i) => [x, z, gateYaw(gates, i)] as const),
      rocks: (stage?.rocks ?? []).map(([x, z, r]) => ({ x, z, r })),
      goods: stage?.spill?.goods === true,
      home: stage?.home ? [stage.home[0], stage.home[1]] : null,
      islands: islands ? ISLANDS : NO_ISLANDS,
    };
  }

  private open(look: Look) {
    this.lookSet = look;
    this.weatherDue = this.skyDue = 0;
    this.scene.setLook(look);
    this.significant = this.sim.significant();
    this.lever = this.throttle = this.rudder = this.acc = this.shake = this.slamKick = this.hitStop = 0;
    this.keys.clear();
    this.steer.id = this.look.id = -1;
    this.sim.step(0, 0, 1);
    this.sim.events();
    this.remember();
    this.p.set(this.prevP); this.q.set(this.prevQ);
    const st = this.sim.state;
    this.cam.hose = this.cam.high = this.cam.side = this.cam.by = this.cam.near = this.cam.fx = this.cam.fz = 0; this.cam.yaw = 0; this.cam.turn = 0; this.cam.tilt = 0; this.cam.h = st[S.pos + 1];
    this.cam.x = st[S.pos]; this.cam.z = st[S.pos + 2] - 20; this.cam.y = this.cam.h + 7;
  }

  /** The title: the autopilot is out in that sea and the camera drifts round it. */
  showcase(sea: SeaId) {
    const stage = stages().find((s) => s.sea === sea && s.kind === 'run')!;
    this.stage = null;
    this.mode = 'title';
    setUp(this.sim, stage, true);
    this.sim.rules(0, false);
    this.sim.auto(300);
    this.scene.setMarks(this.marks({ ...stage, gates: [], rocks: [] }, sea === 'bay' || sea === 'swell'));
    this.open(LOOKS[sea]);
    this.showTime = 0;
  }

  /** `boat` is the hull and fittings brought from the call before, in the endless watch. */
  start(stage: Stage, boat?: { hull: number; gear: Gear }) {
    this.stage = stage;
    this.mode = 'play';
    this.auto = false;
    setUp(this.sim, stage);
    if (boat) this.sim.gear(boat.hull, boat.gear);
    this.late = false;
    this.went = 0;
    this.scene.setMarks(this.marks(stage, stage.sea === 'bay' || stage.sea === 'swell'));
    this.open(stageLook(stage));
  }

  /** The run under way, to be taken up again later. Null when there is none. */
  keep(): KeptRun | null {
    const s = this.stage;
    return this.mode === 'play' && s && !s.daily && !this.auto ? { id: s.id, run: this.sim.save(), ...(s.drawn ? { from: [s.drawn, s.bot] as const } : {}) } : null;
  }
  /** Start a stage from a kept run. False if it does not fit, and then the stage starts fresh. */
  resume(stage: Stage, run: number[], boat?: { hull: number; gear: Gear }): boolean {
    this.start(stage, boat);
    let fits = this.sim.load(run, stage.weather);
    if (!fits && stage.late) {
      // Kept after the second report came in: one more person than the stage starts with.
      this.sim.soul(stage.late[0], stage.late[1], false, stage.warmth);
      fits = this.late = this.sim.load(run, stage.weather);
    }
    if (!fits) { this.start(stage, boat); return false; }
    this.went = Math.hypot(this.sim.state[S.pos], this.sim.state[S.pos + 2]);
    this.open(stageLook(stage));
    return true;
  }

  startLab(l: LabState) {
    this.stage = null;
    this.mode = 'lab';
    this.auto = false;
    this.lab = { ...l };
    this.sim.reset(l);
    this.sim.boat(0, 0, 0);
    this.sim.rules(0, false);
    this.scene.setMarks(this.marks(null, true));
    this.open(this.labSky());
  }

  private labSky(): Look { return labLook(this.lab.hour, clamp((this.lab.wind - 5) / 22, 0, 1)); }

  /** New weather while afloat. The sea and sky are rebuilt a moment after the slider rests. */
  setLab(l: LabState) { this.lab = { ...l }; this.weatherDue = this.weatherDue || 0.12; }

  /** Drop rubber ducks round the boat. */
  ducks(n: number) {
    const st = this.sim.state;
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2, r = 9 + Math.random() * 14;
      this.sim.floater(st[S.pos] + Math.sin(a) * r, st[S.pos + 2] + Math.cos(a) * r, Math.random() * 6.28, 6 + Math.random() * 5);
    }
  }
  clearDucks() { this.sim.clearFloaters(); }

  autopilot(on: boolean) { this.auto = on; }
  setPaused(p: boolean) { this.paused = p; this.last = 0; }

  // ---- input ----------------------------------------------------------------------------------------------------

  /** How hard the engines are driving now, 0..1. */
  get driving() { return Math.max(0, this.sim.state[S.throttle]); }
  private get steering() { return this.mode === 'play' || this.mode === 'lab'; }

  private bind() {
    const c = this.o.canvas;
    const known = new Set(['w', 'a', 's', 'd', 'z', 'q', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']);
    const down = (e: KeyboardEvent) => {
      if (!this.steering || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.getAttribute('role') === 'slider')) return;
      const k = e.key.toLowerCase();
      if (known.has(k)) { this.keys.add(k); this.lever = 0; e.preventDefault(); }
    };
    const up = (e: KeyboardEvent) => { this.keys.delete(e.key.toLowerCase()); };
    const blur = () => { this.keys.clear(); this.steer.id = this.look.id = -1; };
    const at = (e: PointerEvent) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top, r.width] as const; };
    const pd = (e: PointerEvent) => {
      if (!this.steering) return;
      const [x, y, w] = at(e);
      if (e.pointerType !== 'mouse' && x < w * 0.55 && this.steer.id < 0) this.steer = { id: e.pointerId, x0: x, y0: y, x };
      else if (this.look.id < 0) this.look = { id: e.pointerId, x, y, idle: 0 };
      else return;
      try { c.setPointerCapture(e.pointerId); } catch { /* the pointer already left */ }
      e.preventDefault();
    };
    const pm = (e: PointerEvent) => {
      const [x, y] = at(e);
      if (e.pointerId === this.steer.id) this.steer.x = x;
      else if (e.pointerId === this.look.id) {
        this.cam.turn = wrap(this.cam.turn - (x - this.look.x) * 0.006);
        this.cam.tilt = clamp(this.cam.tilt + (y - this.look.y) * 0.004, -0.28, 0.75);
        this.look.x = x; this.look.y = y; this.look.idle = 0;
      }
    };
    const pu = (e: PointerEvent) => { if (e.pointerId === this.steer.id) this.steer.id = -1; if (e.pointerId === this.look.id) this.look.id = -1; };
    const lost = (e: Event) => { e.preventDefault(); this.o.onLost(); };
    const resize = () => this.scene.resize();
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', blur); window.addEventListener('resize', resize);
    c.addEventListener('pointerdown', pd); window.addEventListener('pointermove', pm); window.addEventListener('pointerup', pu); window.addEventListener('pointercancel', pu);
    c.addEventListener('webglcontextlost', lost);
    this.unbind = () => {
      window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); window.removeEventListener('resize', resize);
      c.removeEventListener('pointerdown', pd); window.removeEventListener('pointermove', pm); window.removeEventListener('pointerup', pu); window.removeEventListener('pointercancel', pu);
      c.removeEventListener('webglcontextlost', lost);
    };
  }

  /** The thumb wheel, for the picture of it on touch screens. */
  wheel() { return this.steer.id < 0 ? null : { x: this.steer.x0, y: this.steer.y0, turn: this.turn() }; }
  private turn() { const d = (this.steer.x - this.steer.x0) / 60; return Math.abs(d) < 0.08 ? 0 : clamp((d - Math.sign(d) * 0.08) / 0.92, -1, 1); }

  private readInput() {
    const k = this.keys;
    const has = (...n: string[]) => (n.some((x) => k.has(x)) ? 1 : 0);
    const touch = this.steer.id >= 0;
    const r = touch ? this.turn() : has('d', 'arrowright') - has('a', 'q', 'arrowleft');
    const keyT = has('w', 'z', 'arrowup') - has('s', 'arrowdown') * 0.55;
    const t = keyT || this.lever;
    const go = (a: number, b: number, rate: number) => a + clamp(b - a, -rate * DT, rate * DT);
    this.rudder = go(this.rudder, r, r === 0 ? 5 : 3.6);
    this.throttle = go(this.throttle, t, 2.4);
  }

  // ---- loop -----------------------------------------------------------------------------------------------------

  private remember() { const s = this.sim.state; this.prevP.set(s.subarray(S.pos, S.pos + 3)); this.prevQ.set(s.subarray(S.quat, S.quat + 4)); }

  private readonly loop = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const gap = this.last ? (now - this.last) / 1000 : 0;
    this.last = now;
    if (this.paused) return;
    if (gap > 0.034 && gap < 0.6) { this.slow += gap > 0.07 ? 3 : 1; this.quick = 0; if (this.slow > 24) { this.slow = 0; this.scene.ease(gap > 0.07 ? 0.72 : 0.86); } }
    else if (gap > 0) { this.slow = Math.max(0, this.slow - 1); this.quick += 1; if (gap < 0.018 && this.quick > 600) { this.quick = 0; this.scene.ease(1.12); } }
    this.frame(Math.min(0.1, gap));
  };

  /** Move the world by `dt` and draw. Tests and film shots call this themselves after stop(). */
  frame(dt: number) {
    if (this.weatherDue > 0) {
      this.weatherDue -= dt;
      if (this.weatherDue <= 0) { this.weatherDue = 0; this.sim.weather(this.lab); this.significant = this.sim.significant(); this.lookSet = this.labSky(); this.scene.setLook(this.lookSet, true); this.scene.forget(); this.skyDue = 0.7; }
    } else if (this.skyDue > 0) { this.skyDue -= dt; if (this.skyDue <= 0) this.scene.setLook(this.lookSet); }
    if (this.hitStop > 0) this.hitStop -= dt; else this.acc += dt;
    let steps = 0;
    while (this.acc >= DT && steps < 7) {
      this.remember();
      if (this.mode === 'title' || this.auto) this.sim.auto(1);
      else if (this.mode === 'ended') this.sim.step(0, 0, 1);
      else { this.readInput(); this.sim.step(this.throttle, this.rudder, 1); this.went = Math.max(this.went, Math.hypot(this.sim.state[S.pos], this.sim.state[S.pos + 2])); }
      this.scene.leaveWake(this.sim.state);
      for (const e of this.sim.events()) this.react(e);
      if (this.mode === 'play' && !this.late && this.stage && lateCall(this.sim, this.stage)) { this.late = true; this.o.onLate(); }
      this.acc -= DT; steps += 1;
    }
    if (steps === 7) this.acc = 0;
    this.draw(dt);
  }

  /** A copy of the sea as it looks this moment. */
  /** Farthest the player has taken the boat from where it started, m. */
  went = 0;
  /** Whether the second report of this call has come in. */
  private late = false;
  /** A short lean-in of the lens when something goes well, 1..0. */
  private cheer = 0;
  photograph(): HTMLCanvasElement | null { this.draw(0); return grab(this.o.canvas); }

  stop() { cancelAnimationFrame(this.raf); this.raf = 0; }
  go() { if (!this.raf) { this.last = 0; this.raf = requestAnimationFrame(this.loop); } }

  private react(e: SimEvent) {
    if (this.mode === 'title' || this.mode === 'ended') return;
    const calm = this.o.reducedMotion;
    if (e.type === 'slam') { this.slamKick = Math.min(1, e.value / 9); if (!calm) this.shake = Math.max(this.shake, Math.min(0.55, e.value * 0.05)); }
    if (e.type === 'bump' && !calm) { this.shake = 1; this.hitStop = 0.07; }
    if (e.type === 'breaker' && !calm) { this.shake = Math.max(this.shake, 0.4 + e.value * 0.6); this.hitStop = 0.05; }
    if (e.type === 'ran' && !calm) this.shake = Math.max(this.shake, 0.4);
    if (e.type === 'snapped' && !calm) { this.shake = 0.7; this.hitStop = 0.05; }
    if (!calm && CHEERS.has(e.type)) this.cheer = 1;
    this.o.onEvent(e);
    if (e.type === 'won' || e.type === 'wrecked' || e.type === 'capsized' || e.type === 'cold' || e.type === 'late' || e.type === 'lost' || e.type === 'burnt') { this.mode = 'ended'; this.auto = false; }
  }

  /** What to head for next. */
  private goal(): { x: number; z: number; kind: GoalKind } | null {
    const s = this.stage, st = this.sim.state;
    if (!s || this.mode !== 'play') return null;
    if (s.kind === 'run') { const g = s.gates?.[st[S.gate]]; return g ? { x: g[0], z: g[1], kind: 'gate' } : null; }
    const home = s.home ? { x: s.home[0], z: s.home[1], kind: 'home' as const } : null;
    const job = st[S.job];
    if (job === 1 && st[S.flames] + st[S.flames + 1] + st[S.flames + 2] > 0) return { x: st[S.towPos], z: st[S.towPos + 2], kind: 'fire' };
    if (job === 2) return st[S.closed] ? null : this.ringMark();
    if (s.kind === 'tow') return st[S.hooked] ? home : { x: st[S.towPos], z: st[S.towPos + 2], kind: 'tow' };
    let best: { x: number; z: number; kind: 'soul' } | null = null, d = Infinity;
    const v = this.sim.souls;
    for (let i = 0; i < st[S.souls]; i += 1) {
      const o = i * SOUL_STRIDE;
      if (v[o + 3] || !v[o + 7]) continue;
      const k = Math.hypot(v[o] - st[S.pos], v[o + 2] - st[S.pos + 2]);
      if (k < d) { d = k; best = { x: v[o], z: v[o + 2], kind: 'soul' }; }
    }
    if (best) return best;
    if (job === 3 && st[S.unseen] > 0) return st[S.earAge] < EAR_SHOWS ? { x: st[S.pos] + Math.sin(st[S.earTo]) * st[S.earFar], z: st[S.pos + 2] + Math.cos(st[S.earTo]) * st[S.earFar], kind: 'ear' } : null;
    return home;
  }

  /** Laying the barrier: the post first, then on round the spill, then the post again once most of the way round. */
  private ringMark(): { x: number; z: number; kind: GoalKind } {
    const st = this.sim.state, at = this.sim.oil, line = this.sim.boom;
    const post = { x: st[S.post], z: st[S.post + 1], kind: 'post' as const };
    if (!st[S.laying]) return post;
    const n = at.length / 2;
    let cx = 0, cz = 0, r = 0, swept = 0;
    for (let i = 0; i < n; i += 1) { cx += at[i * 2] / n; cz += at[i * 2 + 1] / n; }
    for (let i = 0; i < n; i += 1) r = Math.max(r, Math.hypot(at[i * 2] - cx, at[i * 2 + 1] - cz));
    const bearing = (x: number, z: number) => Math.atan2(x - cx, z - cz);
    for (let i = 3; i < line.length; i += 2) swept += wrap(bearing(line[i - 1], line[i]) - bearing(line[i - 3], line[i - 2]));
    if (Math.abs(swept) > 4.4) return post;
    const here = bearing(st[S.pos], st[S.pos + 2]);
    const way = Math.abs(swept) > 0.25 ? Math.sign(swept) : Math.sign(wrap(Math.atan2(this.boat[8], this.boat[10]) - bearing(st[S.pos], st[S.pos + 2]))) || 1;
    const next = here + way * 0.75;
    return { x: cx + Math.sin(next) * (r + 11), z: cz + Math.cos(next) * (r + 11), kind: 'ring' };
  }

  /** Where the last whistle came from, seen from the lens: -1 left .. 1 right. */
  earPan(): number { return -Math.sin(wrap(this.sim.state[S.earTo] - this.cam.yaw - this.cam.turn)); }

  private draw(dt: number) {
    const st = this.sim.state;
    const a = clamp(this.acc / DT, 0, 1);
    for (let i = 0; i < 3; i += 1) this.p[i] = this.prevP[i] + (st[S.pos + i] - this.prevP[i]) * a;
    let dot = 0;
    for (let i = 0; i < 4; i += 1) dot += this.prevQ[i] * st[S.quat + i];
    const sign = dot < 0 ? -1 : 1;
    let n = 0;
    for (let i = 0; i < 4; i += 1) { this.q[i] = this.prevQ[i] + (st[S.quat + i] * sign - this.prevQ[i]) * a; n += this.q[i] ** 2; }
    n = Math.sqrt(n);
    for (let i = 0; i < 4; i += 1) this.q[i] /= n;
    compose(this.boat, this.p, this.q);

    const view = this.camera(dt);
    this.scene.heave = this.significant;
    this.scene.render(this.sim, this.boat, view, dt, clamp(st[S.phase] - (1 - a) / 3, 0, 1));
    this.point();
    this.o.onSound({
      throttle: this.mode === 'title' || this.mode === 'ended' ? 0.35 : Math.abs(st[S.throttle]), speed: clamp(st[S.speed] / 14, 0, 1), wind: clamp(Math.hypot(st[S.wind], st[S.wind + 2]) / 30, 0, 1),
      sea: clamp(this.significant / 8, 0.05, 1), rain: this.lookSet.rain, wet: st[S.wet], tension: st[S.hooked] ? st[S.tension] : 0, far: this.mode === 'title' ? 0.4 : 0,
      jet: this.mode === 'play' ? st[S.jetOn] * (st[S.jetHit] >= 0 ? 1 : 0.6) : 0, fire: st[S.job] === 1 ? ((st[S.flames] + st[S.flames + 1] + st[S.flames + 2]) / 3) * clamp(1.25 - st[S.aimAt] / 130, 0, 1) : 0,
    });
    const surge = this.abeam();
    if (surge && !this.surge) this.o.onSurge();
    this.surge = surge;
    this.hudAt += dt;
    if (this.hudAt > 0.09) { this.hudAt = 0; this.report(); }
  }

  /** Which way to turn for a crest that will break on the side within three seconds. The core works that sea out ahead of time. */
  private abeam(): Hud['surge'] {
    const st = this.sim.state;
    if (this.mode === 'title' || this.mode === 'ended' || !st[S.alarm]) return null;
    return st[S.steady] ? 'steady' : st[S.alarm] > 0 ? 'left' : 'right';
  }

  /** The reach of the crew's arms round the next person, on screen. */
  reach(): Reach | null {
    const st = this.sim.state, g = this.goal();
    if (!g || g.kind !== 'soul' || st[S.nearDistance] > 70) return null;
    const h = this.sim.seaAt(g.x, g.z) + 0.4;
    const mid = this.scene.project([g.x, h, g.z]);
    if (mid.behind) return null;
    const [ex, ey, ez] = this.scene.eyeAt;
    const d = Math.hypot(g.x - ex, g.z - ez) || 1;
    const side = this.scene.project([g.x + ((g.z - ez) / d) * 8.5, h, g.z - ((g.x - ex) / d) * 8.5]);
    const rx = Math.hypot(side.x - mid.x, side.y - mid.y);
    return { x: mid.x, y: mid.y, rx, ry: Math.max(rx * 0.16, rx * Math.min(1, (ey - h) / Math.hypot(d, ey - h))), ok: st[S.nearSpeed] < st[S.nearMost] };
  }

  private report() {
    const st = this.sim.state, v = this.sim.souls;
    const near = this.mode === 'play' && st[S.nearDistance] >= 0 && st[S.nearDistance] < 60;
    const goal = this.goal();
    let coldest = 1, aboard = 0;
    if (this.mode !== 'ended') this.clock = st[S.seconds];
    for (let i = 0; i < st[S.souls]; i += 1) { if (v[i * SOUL_STRIDE + 3]) aboard += 1; else coldest = Math.min(coldest, v[i * SOUL_STRIDE + 4]); }
    const job = this.mode === 'play' ? st[S.job] : 0;
    const flames = [0, 1, 2].filter((i) => st[S.flames + i] > 0).length;
    const wide = Math.abs(st[S.aimOff]);
    this.o.onHud({
      fire: job === 1 && flames ? { left: flames, hulk: st[S.hulk], aim: st[S.heat] > 0.02 ? 'near' : st[S.jetHit] >= 0 ? 'ok' : st[S.aimAt] > 80 ? null : wide > 0.3 ? 'turn' : st[S.aimAt] > st[S.reach] ? 'far' : null } : null,
      spill: job === 2 && !st[S.closed] ? { laying: st[S.laying] > 0, drum: st[S.drum], strain: st[S.strain] } : null,
      ear: job === 3 && st[S.unseen] > 0 ? { quiet: st[S.quiet] > 0, heard: st[S.earAge] < EAR_SHOWS, unseen: st[S.unseen] } : null,
      mode: this.mode, seconds: this.clock, hull: st[S.health], knots: st[S.speed] * 1.944, throttle: this.throttle, gate: st[S.gate], left: st[S.left], aboard, hold: st[S.hold],
      hooked: st[S.hooked] > 0, tension: st[S.tension], coldest, wind: Math.hypot(st[S.wind], st[S.wind + 2]), waves: this.significant, ran: st[S.ran],
      slow: near ? { most: Math.floor(st[S.nearMost] * 1.944), ok: st[S.nearSpeed] < st[S.nearMost] } : null, surge: this.surge,
      far: goal !== null && Math.hypot(goal.x - st[S.pos], goal.z - st[S.pos + 2]) > 700,
    });
  }

  /** Highest water round the lens and just in front of it, so no crest ever swallows the camera. */
  private waterBefore(ex: number, ez: number, x: number, z: number) {
    const d = Math.hypot(x - ex, z - ez) || 1, ux = (x - ex) / d, uz = (z - ez) / d;
    let top = -Infinity;
    for (const [on, off] of LENS) top = Math.max(top, this.sim.seaAt(ex + ux * on - uz * off, ez + uz * on + ux * off) - on * 0.12);
    return top;
  }

  private camera(dt: number) {
    const c = this.cam;
    const [x, y, z] = this.p;
    const calm = this.o.reducedMotion;
    const size = this.scene.size;
    const tall = size.h > size.w;
    const heading = Math.atan2(this.boat[8], this.boat[10]);
    const rough = Math.min(1, this.significant / 9);
    // In big seas the camera follows late, so the boat is seen to climb and drop.
    c.h += (y - c.h) * (1 - Math.exp(-dt * (calm ? 1.4 : 3.2 - rough * 1.5)));
    this.cheer = Math.max(0, this.cheer - dt * 1.7);
    let fov = (tall ? 62 : 48) * (1 - 0.075 * Math.sin(this.cheer * this.cheer * Math.PI)) * (Math.PI / 180);
    let eye: Vec3, at: Vec3;
    if (this.mode === 'title') {
      this.showTime += dt;
      const t = this.showTime * (calm ? 0.02 : 0.055) + 2.5;
      const d = tall ? 24 : 21;
      eye = [x + Math.sin(heading + t) * d, 0, z + Math.cos(heading + t) * d];
      eye[1] = Math.max(c.h + 3.4 + Math.sin(this.showTime * 0.13) * 1.4, this.sim.seaAt(eye[0], eye[2]) + 1.7);
      // Leave the title words their side of the picture.
      const side: Vec3 = [Math.cos(heading + t), 0, -Math.sin(heading + t)];
      const push = tall ? 0 : -6.5;
      at = [x + side[0] * push, c.h + (tall ? -1.6 : 1.2), z + side[2] * push];
      fov = (tall ? 58 : 44) * (Math.PI / 180);
    } else {
      if (this.look.id < 0) { this.look.idle += dt; if (this.look.idle > 1.6) { const k = 1 - Math.exp(-dt * 1.8); c.turn -= c.turn * k; c.tilt -= c.tilt * k; } }
      c.yaw += wrap(heading - c.yaw) * (1 - Math.exp(-dt * 2.3));
      // Close to someone in the water the camera climbs, so the cabin does not hide them.
      const goal = this.goal();
      const close = goal && (goal.kind === 'soul' || goal.kind === 'home' || goal.kind === 'tow') ? clamp((46 - Math.hypot(goal.x - x, goal.z - z)) / 22, 0, 1) : 0;
      c.near += (close - c.near) * (1 - Math.exp(-dt * 1.3));
      // Alongside, it swings to their side of the boat and looks between the two, and stays for the lift.
      const beside = goal?.kind === 'soul' ? clamp((24 - Math.hypot(goal.x - x, goal.z - z)) / 11, 0, 1) : 0;
      const ease = 1 - Math.exp(-dt * (beside > 0 ? 1.7 : 0.75));
      if (goal && beside > 0) {
        c.side += (-clamp(Math.sin(Math.atan2(goal.x - x, goal.z - z) - heading) * 1.4, -1, 1) - c.side) * ease;
        c.fx += ((goal.x - x) - c.fx) * (1 - Math.exp(-dt * 3)); c.fz += ((goal.z - z) - c.fz) * (1 - Math.exp(-dt * 3));
      } else { c.fx *= Math.exp(-dt * 0.9); c.fz *= Math.exp(-dt * 0.9); }
      c.by += (beside - c.by) * ease;
      // With the water cannon on it stands off to one side, so the jet and the fire show past the cabin.
      const hose = goal?.kind === 'fire' ? clamp((85 - Math.hypot(goal.x - x, goal.z - z)) / 25, 0, 1) : 0;
      c.hose += (hose - c.hose) * (1 - Math.exp(-dt * 1.2));
      if (goal?.kind === 'fire') { const k = c.hose < 0.02 ? 1 : 1 - Math.exp(-dt * 3); c.hx += (goal.x - x - c.hx) * k; c.hz += (goal.z - z - c.hz) * k; }
      // Laying the barrier wants a look at the whole ring.
      c.high += ((this.mode === 'play' && this.sim.state[S.laying] ? 1 : 0) - c.high) * (1 - Math.exp(-dt * 0.9));
      const w = c.yaw + c.turn + c.side * c.by * 0.75 - c.hose * (tall ? 0.24 : 0.42);
      // In big seas the camera rides low, so the next crest stands above the boat and cuts the horizon.
      const up = 0.24 - rough * rough * 0.17 + c.tilt + c.near * (0.46 - c.by * 0.12) + c.high * (0.27 - rough * 0.1) + c.hose * 0.05;
      // A longer lens from further back stacks the wave trains up behind the boat.
      const lens = rough * rough * (1 - c.by);
      const d = (tall ? 22 : 19) + lens * 9 - c.by * 3.5 + c.high * 15 - c.hose * 1.5;
      eye = [x - Math.sin(w) * Math.cos(up) * d, 0, z - Math.cos(w) * Math.cos(up) * d];
      const water = this.waterBefore(eye[0], eye[2], x, z);
      const want = Math.max(c.h + 1.6 + Math.sin(up) * d - rough * 0.8, water + 2.4);
      c.y += (want - c.y) * (1 - Math.exp(-dt * 7));
      eye[1] = Math.max(c.y, water + 1.5);
      this.slamKick *= Math.exp(-dt * 5);
      const lead = 7 * (1 - c.by) + c.high * 5;
      at = [x + Math.sin(w) * lead + c.fx * c.by * 0.5, c.h + (tall ? 0.6 : 2.0 - c.near * 1.4) - this.slamKick * 0.7, z + Math.cos(w) * lead + c.fz * c.by * 0.5];
      if (c.hose > 0.01) { const k = c.hose * (tall ? 0.55 : 0.5); at[0] += (x + c.hx - at[0]) * k; at[2] += (z + c.hz - at[2]) * k; }
      if (c.high > 0.01) {
        const o = this.sim.oil, n = o.length / 2;
        let ox = 0, oz = 0;
        for (let i = 0; i < n; i += 1) { ox += (o[i * 2] - x) / n; oz += (o[i * 2 + 1] - z) / n; }
        at[0] += ox * 0.22 * c.high; at[2] += oz * 0.22 * c.high;
      }
      if (this.shake > 0.002) {
        const j = this.shake * 0.42;
        eye = [eye[0] + (Math.random() - 0.5) * j, eye[1] + (Math.random() - 0.5) * j, eye[2] + (Math.random() - 0.5) * j];
        this.shake *= Math.exp(-dt * 6);
      }
      fov -= lens * 0.2;
      if (!calm) fov += clamp(this.sim.state[S.speed] / 14, 0, 1) * 0.1;
    }
    return this.shot ?? { eye, at, fov };
  }
  /** A fixed camera, for key art and tests. */
  shot: { eye: Vec3; at: Vec3; fov: number } | null = null;

  private point() {
    const a = this.arrow, g = this.goal();
    a.visible = g !== null;
    if (g) {
      const size = this.scene.size;
      const q = this.scene.project([g.x, this.sim.seaAt(g.x, g.z) + ({ gate: 6, home: 8, fire: 11, post: 6, soul: 3.4, tow: 3.4, ring: 1.5, ear: 2 }[g.kind]), g.z]);
      const m = 34, top = size.w < 640 ? 140 : 96, low = 120;
      const inside = !q.behind && q.x > m && q.x < size.w - m && q.y > top && q.y < size.h - low;
      let { x, y } = q;
      if (!inside) {
        const cx = size.w / 2, cy = (top + size.h - low) / 2;
        let dx = x - cx, dy = y - cy;
        if (q.behind) { dx = -dx; dy = Math.abs(dy) + size.h * 0.4; }
        const k = Math.min((cx - m) / Math.max(1e-3, Math.abs(dx)), (cy - top) / Math.max(1e-3, Math.abs(dy)));
        x = cx + dx * k; y = cy + dy * k;
        a.angle = Math.atan2(dy, dx);
      } else a.angle = Math.PI / 2;
      // Clear of the ring round somebody in the water.
      const ring = inside ? this.reach() : null;
      if (ring) y = Math.max(top, Math.min(y, ring.y - ring.ry - 36));
      a.x = x; a.y = y; a.onScreen = inside; a.kind = g.kind;
      a.distance = Math.hypot(g.x - this.p[0], g.z - this.p[2]);
    }
    this.o.onArrow(a);
  }

  /** What is going on, in words, for tests and for tools that cannot see the canvas. */
  describe() {
    const st = this.sim.state;
    return {
      mode: this.mode, went: this.went, stage: this.stage?.id ?? null, seconds: st[S.seconds], ran: st[S.ran], boat: { x: st[S.pos], y: st[S.pos + 1], z: st[S.pos + 2], knots: st[S.speed] * 1.944, hull: st[S.health] },
      gate: st[S.gate], left: st[S.left], hooked: st[S.hooked] > 0, rocks: st[S.toll], drops: st[S.toll + 1], breakers: st[S.toll + 2], over: ['no', 'won', 'lost'][st[S.over]], goal: this.goal(), fire: [st[S.flames], st[S.flames + 1], st[S.flames + 2]], hulk: st[S.hulk], spill: [st[S.laying], st[S.drum], st[S.strain], st[S.closed]], unseen: st[S.unseen], scorch: st[S.scorch], ducks: st[S.floaters], duck: st[S.floaters] ? [...this.sim.floaters.subarray(0, FLOATER_STRIDE)] : null,
    };
  }

  dispose() {
    this.disposed = true;
    this.stop();
    this.unbind();
    this.scene.dispose();
  }
}
