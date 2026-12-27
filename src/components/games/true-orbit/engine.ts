/**
 * The page's side of True Orbit: the frame loop, the camera, the pace of time and the fingers. What happens is decided by
 * the Rust core, what it looks like by the C++ core; words and buttons live in ../TrueOrbit.tsx.
 */
import { FrameBudgetGovernor } from '../../../lib/games/gravity-atlas/frame-governor';
import { BASE, BODY, BODY_IDS, CRAFT, fromDate, headlessCore, Stage, toDate, type BodyId, type Core, type PatchId } from './core';
import type { FlightMission, LandingMission, Mission } from './missions';
import {
  blankBurns, burnPace, burnt, cutBurn, cutError, cutZone, GAUGE_END, gaugeAt, openFlight, openLanding, planFlight, scoreFlight, scoreLanding, startTime, tune, type Burn,
  type PlanResult, type Score,
} from './sim';
import solved from './solved.json';
import type { Perks, Run } from './run';
import { daylight, offers, rescue, settle } from './voyage';

export type Mode = 'title' | 'plan' | 'fly' | 'land' | 'explore';
export type Label = { id: string; x: number; y: number; r: number; kind: 'body' | 'ghost' | 'burn' | 'craft' | 'site' | 'mate' };
export interface FlyHud {
  t: number;
  speed: number;
  height: number;
  around: BodyId;
  /** 'search': all stands still while a way to save the flight is looked for. */
  shot: Shot['kind'] | 'search';
  goals: boolean[];
}
export interface LandHud {
  alt: number;
  /** m/s, down is positive. */
  sink: number;
  side: number;
  fuel: number;
  throttle: number;
  /** Metres to the site and speed over the ground, seen from the camera: right and ahead. */
  site: [number, number];
  drift: [number, number];
  room: number;
  slope: number;
  seconds: number;
  wanted: number;
  auto: boolean;
  /** Nothing moves yet: the player is still reading. */
  waiting: boolean;
  /** Down, one way or the other. */
  over: boolean;
  /** Instruments and helpers that are out. */
  /** Seconds since the height was last measured, where the altimeter only works now and then. */
  stale: number | null;
  alone: boolean;
}
export type EngineEvent =
  | { type: 'plan'; burns: Burn[]; result: PlanResult; tuning: boolean }
  | { type: 'tuned'; met: boolean }
  | { type: 'shown' }
  /** A burn is about to start: its number, its speed and how wide the exact cut is on the gauge. */
  | { type: 'ready'; burn: number; dv: number; zone: number; back: boolean; dark: boolean }
  | { type: 'ignite'; dv: number }
  /** `given`: share of the planned speed so far. */
  | { type: 'gauge'; x: number; given: number }
  | { type: 'cut'; error: number }
  /** A burn did not go as planned and there is another to put it right with: back to the sliders. `leak`: the engine's doing. */
  | { type: 'replan'; burn: number; dv: number; leak: boolean }
  /** The target has been moved. */
  | { type: 'moved' }
  | { type: 'coast' }
  | { type: 'pass'; goal: number; met: boolean }
  | { type: 'time'; t: number }
  | { type: 'fly'; hud: FlyHud }
  | { type: 'land'; hud: LandHud }
  | { type: 'near' }
  | { type: 'touch'; ok: boolean }
  | { type: 'flown'; score: Score; result: PlanResult; slip: Slip | null; planned: boolean }
  | { type: 'landed'; score: Score; touch: number[]; fuel: number; seconds: number }
  | { type: 'focus'; id: BodyId }
  | { type: 'lost' };

/** A cut that was not on time. */
export interface Slip {
  burn: number;
  /** m/s, more than planned is positive. */
  dv: number;
}
interface Shot {
  kind: 'coast' | 'burn' | 'pass' | 'meet' | 'end';
  t0: number;
  t1: number;
  /** Real seconds. */
  len: number;
  goal?: number;
  burn?: number;
}
export interface EngineOptions {
  canvas: HTMLCanvasElement;
  reducedMotion: boolean;
  high: boolean;
  onEvent(e: EngineEvent): void;
  onLabels(labels: Label[]): void;
}
type V3 = [number, number, number];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (v: number) => v * v * (3 - 2 * v);
const NEVER = 1e300;
/** Seconds of getting ready for a burn, and of watching it after the cut. */
const READY = 1.5;
const TAIL = 1.3;

export const PARENT: Partial<Record<BodyId, BodyId>> = {
  moon: 'earth', io: 'jupiter', europa: 'jupiter', ganymede: 'jupiter', callisto: 'jupiter', titan: 'saturn',
  enceladus: 'saturn', triton: 'neptune', charon: 'pluto',
};
const MOONS = (id: BodyId) => BODY_IDS.filter((b) => PARENT[b] === id);

/** Places to try a landing outside the missions. */
export const SPOTS: { patch: PatchId; body: 'moon' | 'mars'; lat: number; lon: number }[] = [
  { patch: 'apollo11', body: 'moon', lat: 0.674, lon: 23.473 },
  { patch: 'apollo15', body: 'moon', lat: 26.132, lon: 3.634 },
  { patch: 'tycho', body: 'moon', lat: -43.0, lon: -11.0 },
  { patch: 'jezero', body: 'mars', lat: 18.445, lon: 77.451 },
  { patch: 'gale', body: 'mars', lat: -4.59, lon: 137.44 },
];
/** The planets' formulas hold from 1800 to 2050. */
export const FIRST_DAY = fromDate(Date.UTC(1801, 0, 1));
export const LAST_DAY = fromDate(Date.UTC(2049, 11, 31));

export class Engine {
  mode: Mode = 'title';
  readonly core: Core;
  private readonly x: Core['x'];
  private readonly gov: FrameBudgetGovernor;
  private readonly soft: boolean;
  private raf = 0;
  private last = 0;
  private clock = 0;
  private restless = 2;
  /** The title picture is hidden until its maps are here, so nothing is drawn for it before that. */
  private hold = false;
  /** The page has its own picture for the first title. */
  private first = true;
  private size = { w: 0, h: 0, css: 1 };
  private dead = false;
  private visible = true;
  private watch: IntersectionObserver;

  // Camera: where it is heading, and where it is.
  private cam = { focus: BODY.earth as number, yaw: 0.6, pitch: 0.3, dist: 3e4, fov: 45 };
  private at = { yaw: 0.6, pitch: 0.3, dist: 3e4 };
  private travel = { on: false, s: 1, len: 1.6 };
  private shift = { x: 0, y: 0, tx: 0, ty: 0 };
  private shake = 0;

  // Plan and flight.
  private flight: FlightMission | null = null;
  private burns: Burn[] = [];
  private plan: PlanResult | null = null;
  private planDirty = false;
  private tuner: { it: Generator<{ burns: Burn[]; result: PlanResult }>; since: number; from?: Burn[]; to?: Burn[]; k: number } | null = null;
  private helped = false;
  /** Burns that would mend a flight gone wrong. */
  private cure: Burn[] | null = null;
  private pathFrame: number = BODY.earth;
  private shots: Shot[] = [];
  private shot = 0;
  private shotAt = 0;
  private hudAt = 0;
  private passed: boolean[] = [];
  /** The burns as they were really made. */
  private made: Burn[] = [];
  private planned = false;
  private slips: Slip[] = [];
  /** The last burn already made, while the rest of the plan is put right on the way. */
  private done = -1;
  /** Looking for a way to save a flight, a little in every frame. */
  private search: ReturnType<typeof rescue> | null = null;
  private held = false;
  private fix: { burn: number; dv: number; leak: boolean } | null = null;
  private gauge: { x: number; lit: boolean; cutAt: number; beat: number } = { x: 0, lit: false, cutAt: -1, beat: 0 };

  // Landing.
  private lander: LandingMission | null = null;
  private movedSite = false;
  private free = false;
  private t = 0;
  private spare = 0;
  private stick = { x: 0, y: 0 };
  private wanted = 0;
  private auto = false;
  private after = 0;
  private seconds = 0;
  private wasNear = false;

  // Free roaming.
  private rate = 1;
  private lastTime = 0;

  private fingers = new Map<number, { x: number; y: number }>();
  private pinch = 0;
  private moved = 0;
  private undo: (() => void)[] = [];

  static async create(o: EngineOptions): Promise<Engine | null> {
    const stage = await Stage.open(o.canvas);
    return stage && new Engine(stage, o);
  }

  private constructor(
    private readonly stage: Stage,
    private readonly o: EngineOptions,
  ) {
    this.core = stage.core;
    this.x = stage.core.x;
    const gl = stage.bridge.gl;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    // Without a graphics chip, begin coarse and let the governor decide. The title is then a still picture.
    this.soft = /swiftshader|llvmpipe|software|basic render/i.test(name);
    this.gov = new FrameBudgetGovernor({ initialScale: this.soft ? 0.35 : 1 });
    if (o.high) this.gov.lock(1);
    this.watch = new IntersectionObserver((e) => (this.visible = e.some((q) => q.isIntersecting)));
    this.watch.observe(o.canvas);
    this.fingersOn();
    this.t = fromDate(Date.now());
    this.title();
    this.raf = requestAnimationFrame(this.frame);
  }

  // ---- Scenes ----------------------------------------------------------------------------------------------------

  /** Behind the title: Earth as it is lit this minute. */
  title() {
    this.leave('title');
    this.t = fromDate(Date.now());
    this.x.set_time(this.t);
    this.x.show(0, 0, BODY.earth, NEVER, NEVER, NEVER, 0);
    // A bare blue ball is no title picture: the page shows it once the Earth has its map.
    this.hold = true;
    this.go(BODY.earth, { yaw: this.x.view_sunny(BODY.earth, 68), pitch: 0.12, dist: 21000 }, true);
    // Without a graphics chip that picture stays, and nothing is fetched or drawn until the player picks something.
    const still = this.soft && this.first;
    this.first = false;
    if (still) return;
    void Promise.allSettled([this.stage.sky(), this.stage.world('earth')]).then(() => {
      if (this.dead) return;
      if (this.mode === 'title') {
        this.hold = false;
        this.wake();
      }
      this.o.onEvent({ type: 'shown' });
      // The Moon is a speck here, but most missions want it next.
      if (!this.soft) void this.stage.world('moon').then(this.wake);
    });
  }

  /** Load what a mission needs, then set it up. Gives the mission back as it is flown: a made-up landing gets its exact place here. */
  async mission(m: Mission, burns?: Burn[], helped = false, perks?: Perks): Promise<Mission> {
    if (m.kind === 'landing') return this.landing(m, false, perks);
    void this.stage.sky().then(this.wake);
    await Promise.all(m.worlds.map((w) => this.stage.world(w)));
    if (this.dead) return m;
    this.leave('plan');
    this.flight = m;
    this.done = -1;
    this.fix = null;
    this.slips = [];
    this.helped = helped;
    this.burns = burns ?? blankBurns(m);
    this.t = startTime(m);
    openFlight(this.core, m);
    this.x.set_time(this.t);
    this.planDirty = true;
    this.look('whole', true);
    return m;
  }
  setBurns(burns: Burn[]) {
    if (this.mode !== 'plan') return;
    this.tuner = null;
    this.burns = burns.map((b, i) => (i <= this.done ? this.burns[i] : b));
    this.planDirty = true;
  }
  /** Which part of the plan to look at: all of it, the pass of goal n, or the craft. */
  look(what: 'whole' | 'craft' | number, jump = false) {
    const m = this.flight;
    if (!m) return;
    const g = typeof what === 'number' ? m.goals[what] : null;
    if (g && g.kind === 'flyby') {
      const b = BODY[g.body];
      this.pathFrame = b;
      const r = this.x.body_radius(b);
      this.go(b, { yaw: this.x.view_sunny(b, 45), pitch: 0.55, dist: Math.max(r * 7, (r + Math.min(g.height[1], r * 40)) * 3.2) }, jump);
    } else if (what === 'craft') {
      this.x.craft_at(this.t);
      this.go(CRAFT, { yaw: this.sunSide(), pitch: 0.16, dist: 0.017 }, jump);
    } else {
      this.whole(m, jump);
    }
    this.planDirty = true;
  }
  /** Stand where the start and the worlds to reach are all in the picture, the long way of the journey along the long side. */
  private whole(m: FlightMission, jump: boolean) {
    const b = BODY[m.frame];
    this.pathFrame = b;
    const pitch = m.tilt ?? 0.7;
    let yaw = b === BODY.sun ? 0.9 : this.x.view_sunny(b, 40);
    let dist = m.eye;
    const far = m.goals.find((g) => g.kind === 'flyby' && BODY[g.body] !== b) as { body: BodyId } | undefined;
    if (far) {
      const k = 7;
      this.x.mark_body(k, BODY[far.body], startTime(m) + m.span * 0.62, b);
      const d = [0, 1, 2].map((i) => this.core.io(120 + k * 4 + i) - this.core.world(b, i));
      this.core.setIo(123 + k * 4, 0);
      const reach = Math.hypot(d[0], d[1]);
      const c = this.o.canvas;
      const aspect = c.clientWidth / Math.max(1, c.clientHeight);
      const half = Math.tan((this.cam.fov * Math.PI) / 360) / Math.min(1, aspect ** 0.55);
      const to = Math.atan2(d[1], d[0]);
      if (aspect > 1) {
        // Out to the left or right, whichever shows more of the day side.
        const sun = this.x.view_sunny(b, 0);
        yaw = Math.cos(to + Math.PI / 2 - sun) > Math.cos(to - Math.PI / 2 - sun) ? to + Math.PI / 2 : to - Math.PI / 2;
        dist = Math.max(dist, reach / (half * aspect * (1 - Math.abs(this.shift.tx)) * 0.86));
      } else {
        yaw = to + Math.PI;
        dist = Math.max(dist, (reach * Math.sin(pitch)) / (half * 0.42));
      }
      if (b === BODY.sun) dist = Math.max(dist, reach / (half * Math.min(1, aspect) * 0.92));
    }
    this.go(b, { yaw, pitch, dist }, jump);
  }
  /** The helper: search for a plan that works, starting from the sliders. */
  help() {
    if (this.mode !== 'plan' || !this.flight || this.tuner) return;
    this.helped = true;
    const m = this.flight;
    this.tuner = { it: this.done < 0 ? tune(this.core, m, this.burns) : rescue(this.core, m, this.burns, this.done + 1), since: this.clock, k: 0 };
    // A made-up mission comes with a plan that works.
    const known = this.done < 0 ? m.answer : this.cure;
    if (known) Object.assign(this.tuner, { from: this.burns, to: known });
  }
  get wasHelped() {
    return this.helped;
  }

  fly() {
    const m = this.flight;
    if (this.mode !== 'plan' || !m) return;
    this.tuner = null;
    this.made = this.burns.map((b) => [...b] as Burn);
    this.plan = planFlight(this.core, m, this.made);
    this.planned = this.plan.met;
    this.mode = 'fly';
    if (this.done < 0) this.passed = m.goals.map(() => false);
    this.shots = this.schedule(this.done < 0 ? startTime(m) : this.t, this.done);
    this.shot = -1;
    this.nextShot();
  }
  /** What there is to see from `now` on, once burn number `done` has been made. */
  private schedule(now: number, done: number): Shot[] {
    const m = this.flight!;
    const r = this.plan!;
    const t0 = startTime(m);
    type Stop = { t: number; kind: 'burn' | 'pass' | 'meet'; i: number };
    const stops: Stop[] = [];
    this.made.forEach((b, i) => i > done && Math.hypot(b[1], b[2], b[3]) > 0.04 && stops.push({ t: t0 + b[0], kind: 'burn', i }));
    m.goals.forEach((g, i) => ((g.kind === 'flyby' && !m.goals.some((o) => o.kind === 'orbit' && o.body === g.body)) || g.kind === 'meet') && !this.passed[i] && stops.push({ t: r.goals[i].t, kind: g.kind === 'meet' ? 'meet' : 'pass', i }));
    stops.sort((a, b) => a.t - b.t);
    const orbit = m.goals.some((g) => g.kind === 'orbit' || g.kind === 'tilt');
    const shots: Shot[] = [];
    for (const s of stops) {
      if (s.t < now - 1) continue;
      if (s.t > r.end + 1 || (r.hit >= 0 && s.t >= r.end - 1 && s.kind !== 'burn')) break;
      let w = 9;
      if (s.kind === 'pass') {
        const g = m.goals[s.i] as { body: BodyId };
        const b = BODY[g.body];
        const near = this.x.body_radius(b) + Math.max(r.goals[s.i].a, 0);
        w = (2.6 * near) / Math.sqrt((2 * this.x.body_gm(b)) / near + 1);
      }
      const from = Math.max(now, s.t - w);
      if (from - now > 1) shots.push({ kind: 'coast', t0: now, t1: from, len: 3.2 + Math.min(2.6, Math.log10((from - now) / 600 + 1)) });
      const to = Math.max(from + 0.5, Math.min(r.end, s.t + w));
      shots.push({ kind: s.kind, t0: from, t1: to, len: 5.2, goal: s.kind === 'burn' ? undefined : s.i, burn: s.kind === 'burn' ? s.i : undefined });
      now = to;
    }
    if (orbit || r.hit >= 0 || !shots.length) shots.push({ kind: 'end', t0: now, t1: Math.max(now, r.end), len: 5 });
    return shots;
  }
  /** On to the next burn, or to the end if there is none. A burn cannot be skipped: it is the player's. */
  skip() {
    if (this.mode !== 'fly' || this.burning || this.search) return;
    if (this.fix) return this.replan();
    const next = this.shots.findIndex((s, i) => i > this.shot && s.kind === 'burn');
    if (next < 0) return this.finishFlight();
    this.shot = next - 1;
    this.nextShot();
  }
  private get burning() {
    return this.mode === 'fly' && this.shots[this.shot]?.kind === 'burn' && this.gauge.cutAt < 0;
  }
  /** Cut the engine. What it has given by now is what the flight goes on with. */
  cut() {
    const g = this.gauge;
    if (!this.burning || !g.lit) return;
    const s = this.shots[this.shot];
    const m = this.flight!;
    const i = s.burn!;
    const b = this.burns[i];
    const dv = Math.hypot(b[1], b[2], b[3]);
    const slip = cutError(g.x, this.helped, m.rules);
    const leak = i === 0 ? (m.rules?.leak ?? 0) : 0;
    let error = slip + leak;
    // The engine cannot burn what is not there.
    if (m.tank !== undefined) error = Math.min(error, Math.max(0, m.tank - this.made.slice(0, i).reduce((q, k) => q + Math.hypot(k[1], k[2], k[3]), 0)) / dv - 1);
    g.cutAt = this.shotAt;
    if (slip) this.slips.push({ burn: i, dv: dv * slip });
    if (Math.abs(error) > 1e-9) {
      this.made[i] = cutBurn(b, error);
      this.plan = planFlight(this.core, m, this.made);
      s.t1 = Math.max(startTime(m) + b[0] + 0.5, Math.min(s.t1, this.plan.end));
      this.shots = [...this.shots.slice(0, this.shot + 1), ...this.schedule(s.t1, i)];
      if (!this.plan.met && i + 1 < m.burns.length && this.plan.end > s.t1 + 60) this.fix = { burn: i, dv: dv * (slip || error), leak: !slip };
    }
    this.o.onEvent({ type: 'cut', error: slip });
  }
  /** Back to the sliders on the way, with what has been burnt left as it is. If nothing can mend it any more, the flight is over. */
  private replan() {
    const f = this.fix!;
    const m = this.flight!;
    this.burns = this.made.map((b, i) => (i > f.burn && startTime(m) + b[0] < this.t + 60 ? ([this.t + 60 - startTime(m), b[1], b[2], b[3]] as Burn) : ([...b] as Burn)));
    this.cure = null;
    this.search = rescue(this.core, m, this.burns, f.burn + 1);
    this.o.onEvent({ type: 'fly', hud: { t: this.t, speed: this.speedNow(this.shots[this.shot]), height: this.core.craft(18), around: BODY_IDS[this.core.craft(6)], shot: 'search', goals: [...this.passed] } });
  }
  private searching() {
    // The picture stands still, so most of the time can go to the search.
    const until = performance.now() + 40;
    do {
      const n = this.search!.next();
      if (n.value?.result.met) this.cure = n.value.burns;
      if (n.done || this.cure) return this.answered();
    } while (performance.now() < until);
  }
  private answered() {
    const f = this.fix!;
    this.search = null;
    this.fix = null;
    // The search has been trying other burns: put back the path that was flown.
    planFlight(this.core, this.flight!, this.made);
    if (!this.cure && !f.leak) return this.finishFlight();
    this.done = f.burn;
    this.mode = 'plan';
    this.core.setCraft(16, 0);
    this.planDirty = true;
    this.o.onEvent({ type: 'replan', ...f });
    this.look('whole');
  }
  /** The plan on the sliders reaches its goals. */
  get sound() {
    return !!this.plan?.met;
  }
  get locked() {
    return this.done;
  }

  private async landing(plain: LandingMission, free: boolean, perks?: Perks): Promise<LandingMission> {
    let m = plain;
    void this.stage.sky().then(this.wake);
    await this.stage.ground(m.body);
    await Promise.all([...(m.patch ? [this.stage.patch(m.patch)] : []), ...m.worlds.map((w) => this.stage.world(w))]);
    if (this.dead) return m;
    this.leave('land');
    if (m.voyage && m.fuel === undefined) m = settle(this.core, m, perks);
    this.movedSite = false;
    this.lander = m;
    this.free = free;
    this.t = startTime(m);
    openLanding(this.core, m);
    this.x.set_time(this.t);
    this.x.land_step(this.t, 0, 0, 0, 0, 0);
    this.x.show(0, 0, BODY[m.body], NEVER, NEVER, NEVER, m.ring);
    this.stick = { x: 0, y: 0 };
    this.wanted = m.sink;
    this.auto = false;
    this.helped = false;
    this.waiting = true;
    this.spare = this.after = this.seconds = 0;
    this.wasNear = false;
    this.go(CRAFT, { yaw: Math.PI - (m.heading * Math.PI) / 180 + (this.o.canvas.clientWidth > this.o.canvas.clientHeight ? 0.3 : 0.13), pitch: 0.3, dist: 0.036 }, true);
    // Most of the ground first, so the descent does not begin over gaps.
    for (let i = 0; i < 40; i++) {
      this.x.terrain_warm(60);
      this.draw();
      if (this.x.terrain_warm(3) === 0) break;
      if (i % 3 === 2) await new Promise((r) => setTimeout(r));
      if (this.dead) return m;
    }
    this.last = 0;
    return m;
  }
  /** The descent holds still until the player does something. */
  begin() {
    this.waiting = false;
    this.wake();
  }
  private waiting = false;
  private freeze = 0;
  steer(x: number, y: number) {
    if (x || y) this.waiting = false;
    this.stick = { x: clamp(x, -1, 1), y: clamp(y, -1, 1) };
  }
  /** The rate of descent to hold, m/s. */
  sinkAt(v: number) {
    this.waiting = false;
    // No faster than the lever goes.
    this.wanted = clamp(v, 0, Math.max(12, (this.lander?.sink ?? 0) * 1.35));
  }
  autopilot(on: boolean) {
    if (on && this.lander?.faults?.alone) return;
    this.waiting = false;
    this.auto = on;
    if (on) this.helped = true;
    else this.wanted = clamp(-this.core.craft(19), 0.5, 60);
  }

  // ---- Free roaming ----------------------------------------------------------------------------------------------

  explore(id: BodyId = 'earth') {
    this.leave('explore');
    this.x.clear_craft();
    this.t = fromDate(Date.now());
    this.rate = 1;
    this.x.set_time(this.t);
    this.x.show(0, 1, BODY.sun, NEVER, NEVER, NEVER, 0);
    void this.stage.sky().then(this.wake);
    this.visit(id);
  }
  visit(id: BodyId) {
    const b = BODY[id];
    void this.stage.world(id).then(this.wake);
    for (const n of [...MOONS(id), ...(PARENT[id] ? [PARENT[id]!] : [])]) void this.stage.world(n).then(this.wake);
    const r = this.x.body_radius(b);
    const wide = id === 'saturn' ? 7 : id === 'sun' ? 5.5 : 3.9;
    this.go(b, { yaw: id === 'sun' ? 1 : this.x.view_sunny(b, 48), pitch: id === 'saturn' ? 0.38 : 0.16, dist: r * wide }, false);
    this.o.onEvent({ type: 'focus', id });
  }
  /** Stand back far enough to see the planets' paths. */
  overview(outer: boolean) {
    this.go(BODY.sun, { yaw: 0.9, pitch: 0.95, dist: outer ? 1.25e10 : 7.4e8 }, false);
    this.o.onEvent({ type: 'focus', id: 'sun' });
  }
  setRate(r: number) {
    this.rate = r;
  }
  setTime(t: number) {
    this.t = clamp(t, FIRST_DAY, LAST_DAY);
  }
  get time() {
    return this.t;
  }
  /** Distances now, for the fact card: to the Sun and to Earth, km. */
  facts(id: BodyId) {
    const p = (b: number): V3 => [this.core.world(b, 0), this.core.world(b, 1), this.core.world(b, 2)];
    const a = p(BODY[id]);
    const e = p(BODY.earth);
    const r = this.x.body_radius(BODY[id]);
    return { sun: Math.hypot(...a), earth: Math.hypot(a[0] - e[0], a[1] - e[1], a[2] - e[2]), radius: r, gravity: (this.x.body_gm(BODY[id]) / r / r) * 1000 };
  }
  /** Land at a real place outside the missions, at the next good daylight there. */
  landAt(i: number): Promise<unknown> {
    const s = SPOTS[i];
    const t = daylight(this.core, s.body, s.lat, s.lon, fromDate(Date.now()), 0.24, 0.62);
    return this.landing({
      id: 'free', kind: 'landing', chapter: 'planets', date: new Date(toDate(t)).toISOString(), body: s.body, worlds: s.body === 'moon' ? ['earth'] : [],
      patch: s.patch, lat: s.lat, lon: s.lon, back: 900, alt: s.body === 'moon' ? 700 : 1100, heading: 280, speed: s.body === 'moon' ? 26 : 18,
      sink: s.body === 'moon' ? 12 : 38, ring: 50,
    }, true);
  }
  get isFree() {
    return this.free;
  }

  // ---- The frame -------------------------------------------------------------------------------------------------

  /** Everything stands still while the player is asked something. */
  pause(on: boolean) {
    this.held = on;
    this.last = 0;
    this.wake();
  }
  private leave(to: Mode) {
    this.held = false;
    this.search = null;
    this.fix = null;
    this.mode = to;
    this.hold = false;
    this.tuner = null;
    this.flight = null;
    this.lander = null;
    this.free = false;
    this.shake = 0;
    if (to !== 'plan') this.x.clear_craft();
    for (let k = 0; k < 8; k++) this.core.setIo(123 + k * 4, 0);
    this.x.show_goal(0, 0);
    this.wake();
  }
  private wake = () => {
    this.restless = 1.6;
  };
  private go(focus: number, to: { yaw: number; pitch: number; dist: number }, jump: boolean) {
    const near = focus === this.cam.focus && !this.travel.on;
    const quick = jump || this.o.reducedMotion;
    // Turning the short way round.
    const turn = Math.PI * 2;
    to.yaw += Math.round((this.at.yaw - to.yaw) / turn) * turn;
    Object.assign(this.cam, to, { focus });
    if (near && !quick) return this.wake();
    this.x.view_go(focus, quick ? 1 : 0);
    Object.assign(this.at, to);
    this.travel = { on: !quick, s: quick ? 1 : 0, len: 1.7 };
    this.wake();
  }
  /** A bearing from which the craft is lit, seen a little from behind. */
  private sunSide(): number {
    const c = (i: number): V3 => [this.core.craft(i), this.core.craft(i + 1), this.core.craft(i + 2)];
    const out = unit(c(7));
    const v = c(3);
    const f = unit(v.map((q, i) => q - out[i] * dot(v, out)) as V3);
    const side = cross(out, f);
    const sun = unit(c(0)).map((q) => -q) as V3;
    let best = 2.4;
    let most = -9;
    for (const y of [2.4, -2.4, 0.8, -0.8]) {
      const l = Math.cos(y) * dot(f, sun) + Math.sin(y) * dot(side, sun) + (Math.abs(y) > 2 ? 0.25 : 0);
      if (l > most) [best, most] = [y, l];
    }
    return best;
  }

  private resize() {
    const c = this.o.canvas;
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (!w || !h) return false;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    dpr = Math.min(dpr, Math.sqrt(3.2e6 / (w * h)));
    const s = Math.max(0.2, dpr * this.gov.scale);
    const W = Math.max(64, Math.round(w * s));
    const H = Math.max(64, Math.round(h * s));
    if (W !== this.size.w || H !== this.size.h) {
      this.size = { w: W, h: H, css: W / w };
      this.stage.bridge.resize(W, H);
      this.wake();
    }
    return true;
  }
  /** Part of the picture is under the controls: keep the subject in the rest. Shares of the width and height. */
  panel(left: number, bottom: number) {
    this.shift.tx = left;
    this.shift.ty = bottom;
    this.wake();
  }

  private frame = (now: number) => {
    if (this.dead) return;
    this.raf = requestAnimationFrame(this.frame);
    if (document.hidden || !this.visible) {
      this.last = 0;
      return;
    }
    const gap = this.last ? (now - this.last) / 1000 : 0;
    this.last = now;
    this.step(Math.min(gap, 0.1), gap);
  };
  /** The picture as it stands, for a share card. Copy it at once: the browser clears it after this turn. */
  picture(): HTMLCanvasElement {
    this.draw();
    return this.o.canvas;
  }
  /** One frame. Tests may call it with their own clock. */
  step(dt: number, gap = 0) {
    this.clock += dt;
    if (this.stage.bridge.gl.isContextLost()) {
      this.dispose();
      this.o.onEvent({ type: 'lost' });
      return;
    }
    // A crash stops the picture for a blink.
    if (this.freeze > 0) {
      this.freeze -= dt;
      return;
    }
    if (this.hold || this.held) return;
    if (this.mode === 'plan') this.planning();
    else if (this.mode === 'fly') this.flying(dt);
    else if (this.mode === 'land') this.descending(dt);
    else if (this.mode === 'explore') this.roaming(dt);
    else this.cam.yaw += this.o.reducedMotion || this.soft ? 0 : dt * 0.018;
    this.camera(dt);
    this.restless -= dt;
    if (this.restless < 0 && (this.mode === 'plan' || (this.mode === 'title' && this.soft))) {
      this.last = 0; // a still picture needs no new frames
      return;
    }
    if (gap && this.gov.recordFrame(gap)) this.size.w = 0;
    this.draw();
  }
  private camera(dt: number) {
    const c = this.cam;
    const a = this.at;
    const k = this.o.reducedMotion ? 1 : 1 - Math.exp(-dt * 9);
    const moving = Math.abs(c.yaw - a.yaw) + Math.abs(c.pitch - a.pitch) + Math.abs(Math.log(c.dist / a.dist));
    a.yaw += (c.yaw - a.yaw) * k;
    a.pitch += (c.pitch - a.pitch) * k;
    a.dist *= (c.dist / a.dist) ** k;
    const s = this.shift;
    const off = Math.abs(s.tx - s.x) + Math.abs(s.ty - s.y);
    s.x += (s.tx - s.x) * k;
    s.y += (s.ty - s.y) * k;
    if (this.travel.on) {
      this.travel.s = Math.min(1, this.travel.s + dt / this.travel.len);
      if (this.travel.s >= 1) this.travel.on = false;
    }
    if (moving > 1e-4 || off > 1e-3 || this.travel.on) this.restless = Math.max(this.restless, 0.8);
    this.shake *= Math.exp(-dt * 4);
  }
  private draw() {
    if (!this.resize()) return;
    const x = this.x;
    // On a tall screen the width decides how much fits, and the controls take a share of the height.
    const tall = this.mode === 'plan' || this.mode === 'explore' ? 1 + 0.5 * Math.max(0, this.shift.y) : 1;
    x.view_set(this.at.yaw, this.at.pitch, this.at.dist * tall, this.cam.fov);
    x.view_blend(this.travel.on ? this.travel.s : 1);
    x.view_shift(this.shift.x, this.shift.y);
    x.view_shake(this.o.reducedMotion ? 0 : this.shake);
    x.render(this.size.w, this.size.h, Math.max(1, this.size.css), this.t, this.clock);
    this.labels();
  }

  private labels() {
    const out: Label[] = [];
    const get = (slot: number, id: string, kind: Label['kind'], least = 1) => {
      const l = this.core.label(slot);
      if (l.seen >= least && l.x > 0.01 && l.x < 0.99 && l.y > 0.02 && l.y < 0.98)
        out.push({ id, kind, x: l.x, y: l.y, r: l.r / this.size.css });
    };
    if (this.mode === 'plan' && this.flight) {
      this.burns.forEach((b, i) => i > this.done && Math.hypot(b[1], b[2], b[3]) > 0.04 && get(24 + i, `burn${i}`, 'burn'));
      this.flight.goals.forEach((g, i) => (g.kind === 'flyby' || g.kind === 'meet') && get(28 + i, g.kind === 'meet' ? 'mate' : `ghost${i}`, g.kind === 'meet' ? 'mate' : 'ghost'));
    }
    if (this.mode === 'plan' || this.mode === 'fly') {
      if (this.cam.focus !== CRAFT) get(20, 'craft', 'craft');
      if (this.flight?.target && this.mode === 'fly') get(30, 'mate', 'mate');
    }
    if (this.mode === 'land') get(21, 'site', 'site');
    if (this.mode === 'explore' || this.mode === 'plan' || this.mode === 'fly') {
      const near = (b: BodyId) => {
        const p = PARENT[b];
        // A moon's name only once its world is wide enough apart on the screen.
        if (!p) return true;
        const [a, c] = [this.core.label(BODY[b]), this.core.label(BODY[p])];
        return this.cam.focus === BODY[b] || this.cam.focus === BODY[p] || Math.hypot((a.x - c.x) * this.size.w, (a.y - c.y) * this.size.h) / this.size.css > 40;
      };
      const wanted = this.mode === 'explore' ? BODY_IDS : BODY_IDS.filter((b) => this.flight!.worlds.includes(b) || b === 'sun');
      const order = [...wanted].sort((a, b) => Number(BODY[b] === this.cam.focus) - Number(BODY[a] === this.cam.focus) || Number(!!PARENT[a]) - Number(!!PARENT[b]));
      for (const b of order) if (near(b)) get(BODY[b], b, 'body');
    }
    // Names that would sit on one another: the first keeps its place.
    const W = this.o.canvas.clientWidth;
    const H = this.o.canvas.clientHeight;
    const kept: Label[] = [];
    for (const l of out)
      if (l.kind === 'ghost' || !kept.some((k) => Math.abs(k.x - l.x) * W < 58 && Math.abs(k.y + (k.r - l.r) / H - l.y) * H < 20)) kept.push(l);
    this.o.onLabels(kept);
  }

  // ---- Planning --------------------------------------------------------------------------------------------------

  private planning() {
    const m = this.flight;
    if (!m) return;
    const q = this.tuner;
    if (q) {
      if (q.to) {
        // Nothing found in time: slide to the plan worked out beforehand.
        q.k = Math.min(1, q.k + 1 / 40);
        this.burns = q.to.map((b, i) => b.map((v, j) => q.from![i][j] + (v - q.from![i][j]) * smooth(q.k)) as Burn);
        this.planDirty = true;
        if (q.k >= 1) this.tuned();
      } else {
        const until = performance.now() + 11;
        do {
          const n = q.it.next();
          if (n.value) {
            this.burns = n.value.burns;
            this.planDirty = true;
          }
          if (n.done) {
            if (this.plan && planFlight(this.core, m, this.burns).met) this.tuned();
            else if (this.done >= 0 || !solved[m.id as 'raise']) this.untuned();
            else [q.from, q.to] = [this.burns, (solved as unknown as Record<string, Burn[]>)[m.id]];
            break;
          }
        } while (performance.now() < until);
        if (this.tuner === q && !q.to && this.clock - q.since > 3.5 && this.done < 0 && solved[m.id as 'raise']) [q.from, q.to] = [this.burns, (solved as unknown as Record<string, Burn[]>)[m.id]];
      }
    }
    if (!this.planDirty) return;
    this.planDirty = false;
    this.wake();
    const x = this.x;
    // Where the way passes the moon is told as it is before the brake there.
    const stop = m.burns.length - 1;
    const near = m.goals.length > 1 && m.goals[0].kind === 'flyby' && m.goals[1].kind === 'orbit' && stop > 1 ? planFlight(this.core, m, this.burns.slice(0, stop)).goals[0].t : undefined;
    this.plan = { ...planFlight(this.core, m, this.burns), near };
    x.craft_at(this.t);
    const t0 = startTime(m);
    const cut = this.burns.map((b) => (Math.hypot(b[1], b[2], b[3]) > 0.04 ? t0 + b[0] : NEVER));
    x.show(1, m.frame === 'sun' ? 1 : 0, this.pathFrame, cut[0] ?? NEVER, cut[1] ?? NEVER, cut[2] ?? NEVER, 0);
    this.burns.forEach((b, i) => x.mark_path(i, t0 + b[0], this.pathFrame));
    m.goals.forEach((g, i) => {
      const r = this.plan!.goals[i];
      if (g.kind === 'flyby' && BODY[g.body] !== this.pathFrame) x.mark_body(4 + i, BODY[g.body], r.t, this.pathFrame);
      else if (g.kind === 'meet') x.mark_target(4 + i, r.t);
      else this.core.setIo(123 + (4 + i) * 4, 0);
    });
    this.goalRing(m);
    this.o.onEvent({ type: 'plan', burns: this.burns, result: this.plan, tuning: !!this.tuner });
  }
  private goalRing(m: FlightMission) {
    const g = m.goals[0];
    const r = this.x.body_radius(BODY[m.body]);
    if (m.target) this.x.show_goal(r + m.target.alt, r + m.target.alt);
    else if (g.kind === 'orbit' && r + g.ap[1] < m.eye) this.x.show_goal(r + (g.ap[0] + g.ap[1]) / 2, 0.1);
    else this.x.show_goal(0, 0);
  }
  private untuned() {
    this.tuner = null;
    this.planDirty = true;
    this.o.onEvent({ type: 'tuned', met: false });
  }
  private tuned() {
    this.tuner = null;
    this.planDirty = true;
    this.o.onEvent({ type: 'tuned', met: true });
  }

  // ---- Flying the plan -------------------------------------------------------------------------------------------

  private nextShot() {
    const m = this.flight!;
    const s = this.shots[++this.shot];
    if (!s) return this.finishFlight();
    this.shotAt = 0;
    if (s.kind !== 'burn') this.o.onEvent({ type: 'coast' });
    const x = this.x;
    x.set_time(s.t0);
    x.craft_at(s.t0);
    if (s.kind === 'burn') {
      this.go(CRAFT, { yaw: this.sunSide(), pitch: 0.15, dist: 0.019 }, false);
      const b = this.burns[s.burn!];
      this.gauge = { x: 0, lit: false, cutAt: -1, beat: Math.random() * 6.3 };
      this.o.onEvent({ type: 'ready', burn: s.burn!, dv: Math.hypot(b[1], b[2], b[3]), zone: cutZone(this.helped, m.rules), back: burnPace(b, false).back, dark: !!m.rules?.dark });
    } else if (s.kind === 'pass') {
      const g = m.goals[s.goal!] as { body: BodyId };
      const b = BODY[g.body];
      this.pathFrame = b;
      const r = x.body_radius(b);
      const near = r + clamp(this.plan!.goals[s.goal!].a, 0, r * 60);
      this.go(b, { yaw: x.view_sunny(b, 40), pitch: 0.3, dist: Math.max(r * 3.6, near * 2.5) }, false);
    } else if (s.kind === 'meet') {
      this.go(CRAFT, { yaw: this.sunSide(), pitch: 0.2, dist: 0.03 }, false);
    } else {
      this.whole(m, false);
    }
    const t0 = startTime(m);
    const cut = this.burns.map((b) => t0 + b[0]);
    x.show(1, m.frame === 'sun' ? 1 : 0, this.pathFrame, cut[0] ?? NEVER, cut[1] ?? NEVER, cut[2] ?? NEVER, 0);
  }
  private flying(dt: number) {
    if (this.search) return this.searching();
    const m = this.flight!;
    const s = this.shots[this.shot];
    if (!s) return;
    this.shotAt += dt;
    let k = clamp(this.shotAt / s.len, 0, 1);
    let fire = 0;
    if (s.kind === 'burn') {
      const b = this.burns[s.burn!];
      const g = this.gauge;
      const at = startTime(m) + b[0];
      if (g.cutAt < 0) {
        // The world waits a blink before the burn until the engine is cut.
        k = 0;
        this.t = s.t0 + Math.max(0, at - 0.5 - s.t0) * clamp(this.shotAt / READY, 0, 1);
        if (this.shotAt >= READY) {
          if (!g.lit) this.o.onEvent({ type: 'ignite', dv: Math.hypot(b[1], b[2], b[3]) });
          g.lit = true;
          const pace = burnPace(b, m.id === 'raise', m.rules);
          g.x = gaugeAt(this.shotAt - READY, pace, !!m.rules?.rough, g.beat);
          fire = Math.min(1, g.x * 9) * (pace.ease > 1 ? 0.6 + 0.4 * Math.min(1, g.x) : g.x < 0.6 ? 1 : 0.72);
          this.o.onEvent({ type: 'gauge', x: g.x, given: burnt(g.x, m.rules?.fine) });
          if (g.x >= GAUGE_END) this.cut();
        }
      } else {
        k = clamp((this.shotAt - g.cutAt) / TAIL, 0, 1);
        this.t = at + (s.t1 - at) * k;
        fire = clamp(1 - k * 7, 0, 1) * 0.7;
      }
    } else this.t = s.t0 + (s.t1 - s.t0) * (s.kind === 'pass' || s.kind === 'meet' ? k : smooth(k));
    this.x.set_time(this.t);
    this.x.craft_at(this.t);
    if (s.kind === 'burn') {
      this.point(this.burns[s.burn!]);
      this.shake = Math.max(this.shake, fire * 0.5);
    }
    this.core.setCraft(16, fire);
    if (m.target) this.x.mark_target(6, this.t);
    this.plan!.goals.forEach((g, i) => {
      if (!this.passed[i] && (m.goals[i].kind === 'flyby' || m.goals[i].kind === 'meet') && this.t >= g.t) {
        this.passed[i] = true;
        this.o.onEvent({ type: 'pass', goal: i, met: g.met });
      }
    });
    if (this.clock - this.hudAt > 0.1) {
      this.hudAt = this.clock;
      this.o.onEvent({
        type: 'fly',
        hud: { t: this.t, speed: this.speedNow(s), height: this.core.craft(18), around: BODY_IDS[this.core.craft(6)], shot: s.kind, goals: [...this.passed] },
      });
    }
    if (k < 1) return;
    if (this.fix && s.kind === 'burn') this.replan();
    else this.nextShot();
  }
  /** Speed for the read-out. The path takes a burn in one instant, so while the engine runs its push so far is added. */
  private speedNow(s: Shot): number {
    const v = this.core.craft(30);
    const g = this.gauge;
    if (s.kind !== 'burn' || g.cutAt >= 0) return v;
    const [, pro, normal, radial] = this.burns[s.burn!];
    const part = burnt(g.x, this.flight!.rules?.fine) / 1000;
    return Math.hypot(v + pro * part, normal * part, radial * part);
  }
  /** Turn the craft so that its engine pushes the way the burn does. */
  private point(b: Burn) {
    const c = (i: number): V3 => [this.core.craft(i), this.core.craft(i + 1), this.core.craft(i + 2)];
    const f = unit(c(3));
    const n = unit(cross(c(7), c(3)));
    const o = cross(f, n);
    const d = unit(f.map((_, i) => f[i] * b[1] + n[i] * b[2] + o[i] * b[3]) as V3);
    const out = unit(c(7));
    const g = unit(out.map((q, i) => q - d[i] * dot(out, d)) as V3);
    d.forEach((v, i) => this.core.setCraft(10 + i, v));
    g.forEach((v, i) => this.core.setCraft(13 + i, v));
  }
  private finishFlight() {
    const m = this.flight!;
    const r = this.plan!;
    this.mode = 'title';
    this.core.setCraft(16, 0);
    const slip = [...this.slips].sort((a, b) => Math.abs(b.dv) - Math.abs(a.dv))[0] ?? null;
    this.o.onEvent({ type: 'flown', score: scoreFlight(m, r, this.helped, !slip), result: r, slip, planned: this.planned });
  }

  // ---- Landing ---------------------------------------------------------------------------------------------------

  private descending(dt: number) {
    const m = this.lander!;
    const c = this.core;
    const flying = c.craft(22) === 0;
    if (this.waiting) this.x.land_step(this.t, 0, 0, 0, 0, 0);
    else if (flying) {
      this.spare += dt;
      const n = Math.floor(this.spare * 120);
      this.spare -= n / 120;
      this.t += n / 120;
      this.seconds += n / 120;
      this.x.set_time(this.t);
      // The stick leans the craft the way the camera sees it.
      const y = this.at.yaw;
      const ahead = [Math.sin(y), -Math.cos(y)]; // east, north
      const right = [ahead[1], -ahead[0]];
      const most = m.body === 'mars' ? 24 : 30;
      this.x.land_step(
        this.t, n, (ahead[0] * this.stick.y + right[0] * this.stick.x) * most, (ahead[1] * this.stick.y + right[1] * this.stick.x) * most,
        this.wanted, this.auto ? 1 : 2,
      );
      const alt = c.craft(18);
      const move = m.faults?.move;
      if (move && !this.movedSite && alt < move.at) {
        this.movedSite = true;
        this.x.move_site(move.east, move.north);
        this.o.onEvent({ type: 'moved' });
      }
      this.shake = Math.max(this.shake, c.craft(16) * 0.10);
      if (!this.wasNear && alt < 30) {
        this.wasNear = true;
        this.o.onEvent({ type: 'near' });
      }
      if (this.fingers.size === 0) this.cam.dist = this.zoom * clamp(0.026 + alt * 5e-5, 0.026, 0.075);
      if (c.craft(22) !== 0) {
        const ok = c.craft(22) === 1;
        this.shake = ok ? 0.25 : 1.6;
        if (!ok && !this.o.reducedMotion) this.freeze = 0.09;
        this.o.onEvent({ type: 'touch', ok });
      }
    } else {
      this.after += dt;
      this.x.land_step(this.t, 0, 0, 0, 0, 0);
      if (!this.o.reducedMotion) this.cam.yaw += dt * 0.12;
      this.cam.dist = 0.024;
      if (this.after > 2.4 && this.after - dt <= 2.4)
        this.o.onEvent({
          type: 'landed', score: scoreLanding(m, c, this.helped), touch: [23, 24, 25, 26, 27].map((i) => c.craft(i)), fuel: c.craft(17), seconds: this.seconds,
        });
    }
    this.x.terrain_warm(3);
    if (this.clock - this.hudAt > 0.066) {
      this.hudAt = this.clock;
      this.o.onEvent({ type: 'land', hud: this.landHud() });
    }
  }
  private zoom = 1;
  /** The last height measured, and when. */
  private sounded = { at: 0, alt: 0 };
  landHud(): LandHud {
    const c = this.core;
    const b = c.craft(6);
    const v = (i: number): V3 => [c.craft(i), c.craft(i + 1), c.craft(i + 2)];
    const up = unit(v(7));
    const pole: V3 = [c.world(b, 9), c.world(b, 10), c.world(b, 11)];
    const north = unit(pole.map((q, i) => q - up[i] * dot(pole, up)) as V3);
    const east = cross(north, up);
    const site = v(31);
    const every = this.lander?.faults?.blind;
    if (every && (this.waiting || this.seconds < this.sounded.at || this.seconds - this.sounded.at >= every)) this.sounded = { at: this.seconds, alt: c.craft(18) };
    const y = this.at.yaw;
    const turn = (e: number, n: number): [number, number] => [-Math.cos(y) * e - Math.sin(y) * n, Math.sin(y) * e - Math.cos(y) * n];
    return {
      alt: every ? this.sounded.alt : c.craft(18), sink: -c.craft(19), side: c.craft(20), fuel: c.craft(17), throttle: c.craft(16),
      site: turn(dot(site, east), dot(site, north)), drift: turn(c.craft(38), c.craft(39)), room: c.craft(36), slope: c.craft(21),
      seconds: this.seconds, wanted: this.wanted, auto: this.auto, waiting: this.waiting, over: c.craft(22) !== 0,
      stale: every ? this.seconds - this.sounded.at : null, alone: !!this.lander?.faults?.alone,
    };
  }

  // ---- Roaming ---------------------------------------------------------------------------------------------------

  private roaming(dt: number) {
    const t = clamp(this.t + dt * this.rate, FIRST_DAY, LAST_DAY);
    this.t = t;
    this.x.set_time(t);
    if (this.clock - this.lastTime > 0.12) {
      this.lastTime = this.clock;
      this.o.onEvent({ type: 'time', t });
    }
  }

  // ---- Fingers and mouse -----------------------------------------------------------------------------------------

  private fingersOn() {
    const c = this.o.canvas;
    const on = <K extends keyof HTMLElementEventMap>(k: K, f: (e: HTMLElementEventMap[K]) => void, opt?: AddEventListenerOptions) => {
      c.addEventListener(k, f, opt);
      this.undo.push(() => c.removeEventListener(k, f, opt));
    };
    on('pointerdown', (e) => {
      if (this.mode === 'title') return;
      try {
        c.setPointerCapture(e.pointerId);
      } catch {
        // A pointer that has already gone.
      }
      if (!this.fingers.size) this.moved = 0;
      this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.pinch = 0;
    });
    on('pointermove', (e) => {
      const f = this.fingers.get(e.pointerId);
      if (!f) return;
      const [dx, dy] = [e.clientX - f.x, e.clientY - f.y];
      [f.x, f.y] = [e.clientX, e.clientY];
      this.moved += Math.abs(dx) + Math.abs(dy);
      if (this.fingers.size === 1) this.orbit(dx, dy);
      else {
        const [a, b] = [...this.fingers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.pinch) this.scale(this.pinch / d);
        this.pinch = d;
      }
    });
    const up = (e: PointerEvent) => {
      if (this.fingers.delete(e.pointerId) && !this.fingers.size && this.moved < 8 && e.type === 'pointerup') this.tap(e);
      this.pinch = 0;
    };
    on('pointerup', up);
    on('pointercancel', up);
    on('wheel', (e) => {
      if (this.mode === 'title') return;
      e.preventDefault();
      this.scale(Math.exp(clamp(e.deltaY, -160, 160) * 0.0016));
    }, { passive: false });
  }
  /** Drag, in px. */
  orbit(dx: number, dy: number) {
    const r = this.cam.focus === CRAFT ? 0 : this.x.body_radius(this.cam.focus);
    // Close to the ground a drag should move the ground by about as much as the finger.
    const k = 0.0052 * clamp(((this.cam.dist - r) / this.cam.dist) * 1.5, 0.03, 1);
    this.cam.yaw -= dx * k;
    this.cam.pitch = clamp(this.cam.pitch + dy * k, this.mode === 'land' ? 0.04 : -1.45, 1.45);
    this.wake();
  }
  scale(k: number) {
    const f = this.cam.focus;
    if (this.mode === 'land') {
      this.zoom = clamp(this.zoom * k, 0.45, 3.5);
      return;
    }
    const r = f === CRAFT ? 0 : this.x.body_radius(f);
    const [lo, hi] = f === CRAFT ? [0.009, 0.4] : [r * 1.12, 2e10];
    // Zoom on the height above the ground, so that a world never blocks the way.
    this.cam.dist = clamp(r + (this.cam.dist - r) * k, lo, hi);
    this.wake();
  }
  private tap(e: PointerEvent) {
    if (this.mode !== 'explore') return;
    const box = this.o.canvas.getBoundingClientRect();
    const [px, py] = [e.clientX - box.left, e.clientY - box.top];
    let best: BodyId | null = null;
    let least = 34;
    for (const b of BODY_IDS) {
      const l = this.core.label(BODY[b]);
      if (l.seen < 1 || BODY[b] === this.cam.focus) continue;
      const d = Math.hypot(l.x * box.width - px, l.y * box.height - py) - l.r / this.size.css;
      if (d < least) [best, least] = [b, d];
    }
    if (best) this.visit(best);
  }

  metrics() {
    return this.gov.metrics();
  }
  dispose() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.watch.disconnect();
    this.undo.forEach((f) => f());
    this.stage.bridge.dispose();
  }
}

/** A second core with no picture, for making up missions while the first one shows the title. */
let lab: Promise<Core> | null = null;
export async function draw(run: Run): Promise<Mission[]> {
  lab ??= fetch(`${BASE}core.wasm`).then((r) => r.arrayBuffer()).then((b) => headlessCore(b));
  const core = await lab.catch((e) => {
    lab = null;
    throw e;
  });
  // Let the page show that it is busy first.
  await new Promise((r) => setTimeout(r, 30));
  return offers(core, run);
}
