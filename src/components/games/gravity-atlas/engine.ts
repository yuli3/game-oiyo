// Gravity Atlas: the game loop. Owns the wasm core, the scene, the flight in progress and the pointer.
// React (GravityAtlas.tsx) only draws the panels on top and calls the methods here.
import { starsFor, type Mission, type Objective, type ReferenceBurn } from '../../../lib/games/gravity-atlas/missions';
import type { SavedFlight } from '../../../lib/games/gravity-atlas/save';
import { CHUNK, elementsAround, MissionRun, type RunStatus } from '../../../lib/games/gravity-atlas/run';
import { BODY_STRIDE, loadSim, seeded, SIM_DT, type BodyInit, type GravitySim } from '../../../lib/games/gravity-atlas/sim';
import { buildBodies, SYSTEMS, type BodyKind, type SystemDef } from '../../../lib/games/gravity-atlas/systems';
import { AtlasScene, type Quality, type Zone } from './scene';

export type Phase = 'idle' | 'plan' | 'fly' | 'ended' | 'sandbox';
export type SandboxPreset = 'collision' | 'feast' | 'nursery';
export type SandboxTool = 'look' | 'planet' | 'star' | 'hole';
export const WARPS = [1, 4, 16, 64] as const;

export interface Hud {
  phase: Phase;
  fuel: number;
  fuelMax: number;
  aim: number;
  objective: number;
  objectives: number;
  hold: number;
  holdNeed: number;
  seconds: number;
  /** Distance to the current target's surface (or gate, or escape line). */
  range: number;
  speed: number;
  warp: number;
  /** What the planned path would do: meet the objective, miss it, or hit a body. */
  forecast: 'meets' | 'top' | 'misses' | 'crash' | 'none';
  /** For an orbit objective the ship is bound to: the planned orbit's lowest and highest point, and the band wanted. */
  orbit: { low: number; high: number; min: number; max: number } | null;
  /** Closest predicted distance to the current target. */
  closest: number;
  bodies: number;
  dust: number;
}

export type EngineEvent =
  | { type: 'aim' }
  | { type: 'burn'; dv: number }
  | { type: 'objective'; index: number; objective: Objective }
  | { type: 'cleared'; used: number; stars: 1 | 2 | 3; seconds: number; burns: number }
  | { type: 'failed'; reason: Exclude<RunStatus, 'flying' | 'cleared'>; body: number }
  | { type: 'warp'; warp: number }
  | { type: 'slow' }
  | { type: 'apex' }
  | { type: 'spawn'; kind: SandboxTool }
  | { type: 'merge' };

export interface Label { id: string; x: number; y: number; visible: boolean }

export interface EngineOptions {
  canvas: HTMLCanvasElement;
  dustCanvas?: HTMLCanvasElement | null;
  quality: Quality;
  reducedMotion: boolean;
  onHud(hud: Hud): void;
  onEvent(event: EngineEvent): void;
  onLabels(labels: readonly Label[]): void;
}

const COLOR = { path: 0x6fe9ff, meets: 0xffd66b, crash: 0xff5a4d, zone: 0x7df0ff, done: 0x7dffb0, ghost: 0xffffff, drift: 0x9fb4ff, top: 0xc8f58a };

/**
 * A closed orbit drawn for the whole look-ahead laps over itself and turns into a thick glowing band. Stop the line
 * where it first comes back onto its own start, heading the same way.
 */
function closedLength(path: ArrayLike<number>, count: number): number {
  if (count < 24) return count;
  const x0 = path[0];
  const y0 = path[1];
  const dx0 = path[2] - x0;
  const dy0 = path[3] - y0;
  const step = Math.hypot(dx0, dy0);
  if (step <= 0) return count;
  let left = false;
  for (let i = 8; i < count - 1; i += 1) {
    const d = Math.hypot(path[i * 2] - x0, path[i * 2 + 1] - y0);
    if (!left) { if (d > step * 6) left = true; continue; }
    if (d < step * 1.2 && (path[i * 2 + 2] - path[i * 2]) * dx0 + (path[i * 2 + 3] - path[i * 2 + 1]) * dy0 > 0) return i + 2;
  }
  return count;
}

export class Engine {
  readonly scene: AtlasScene;
  phase: Phase = 'idle';
  run: MissionRun | null = null;
  warp = 1;
  tool: SandboxTool = 'look';
  private readonly sim: GravitySim;
  private readonly options: EngineOptions;
  private system: SystemDef | null = null;
  private aimX = 0;
  private aimY = 0;
  private aimDirty = true;
  private forecast: Hud['forecast'] = 'none';
  private closest = 0;
  private orbit: Hud['orbit'] = null;
  /** Highest point of the planned orbit, when a second burn there would finish the job. */
  private apex: { x: number; y: number } | null = null;
  private climbing = false;
  private apexStop = false;
  private raf = 0;
  private last = 0;
  private carry = 0;
  private flow = 0;
  private thrust = 0;
  private hudClock = 0;
  private predictClock = 0;
  private paused = false;
  private warming = false;
  private disposed = false;
  private labels: Label[] = [];
  private nextId = 100;
  private burnLog: ReferenceBurn[] = [];
  private merges = 0;
  private dustTotal = 0;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private drag: 'none' | 'aim' | 'camera' | 'spawn' = 'none';
  private pinch = 0;
  private spawnFrom = { x: 0, y: 0 };
  private spawnTo = { x: 0, y: 0 };
  private readonly tmp = { x: 0, y: 0 };
  private readonly listeners: [EventTarget, string, EventListener, AddEventListenerOptions?][] = [];

  private constructor(sim: GravitySim, options: EngineOptions) {
    this.sim = sim;
    this.options = options;
    this.scene = new AtlasScene(options.canvas, options.quality);
    this.scene.reducedMotion = options.reducedMotion;
    const params = new URLSearchParams(window.location.search);
    if (params.has('atlas-hq')) this.scene.lockScale(1);
    this.bind();
    this.scene.resize();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  static async create(options: EngineOptions): Promise<Engine> {
    const sim = await loadSim();
    const engine = new Engine(sim, options);
    if (options.dustCanvas) {
      await engine.scene.attachParticleOverlay(options.dustCanvas, sim.maxParticles);
    }
    return engine;
  }

  // ---- setting a scene ------------------------------------------------------------------------------------------

  private loadSystem(system: SystemDef, dust: number) {
    this.system = system;
    this.scene.clearBodies();
    this.scene.setSky(system.sky);
    system.bodies.forEach((def, id) => this.scene.addBody({ id, kind: def.kind, radius: def.radius, seed: def.seed, rings: def.rings, discOuter: def.disc?.outer }));
    this.labels = system.bodies.map((def) => ({ id: def.id, x: 0, y: 0, visible: false }));
    const discs = system.bodies.map((def, i) => ({ def, i })).filter((d) => d.def.disc);
    const count = discs.length ? dust : 0;
    this.dustTotal = count;
    return { discs, count };
  }

  private seedDiscs(discs: { def: SystemDef['bodies'][number]; i: number }[], count: number, seed: number) {
    const random = seeded(seed);
    let at = 0;
    discs.forEach(({ def, i }, k) => {
      const share = k === discs.length - 1 ? count - at : Math.floor(count / discs.length);
      at = this.sim.seedDisc(at, share, i, def.disc!.inner, def.disc!.outer, random, 1, 0.03);
    });
    const hole = discs.some((d) => d.def.kind === 'blackhole');
    this.scene.setDust(this.sim, count, hole ? 0xff6a2a : 0xcfa980, hole ? 0xd8e6ff : 0xfff0d8, hole ? 26 : 15, hole ? 0.35 : 0.12);
    this.scene.setDustLook(hole ? 0.3 : 0.16, hole ? 26 : 15);
  }

  private dustBudget() { return this.options.quality === 'high' ? 22_000 : 8_000; }

  /** A system turning on its own behind the title and the mission list. */
  showcase(id: SystemDef['id']) {
    const system = SYSTEMS[id];
    const { discs, count } = this.loadSystem(system, this.dustBudget());
    this.sim.load(buildBodies(system), count, false);
    this.seedDiscs(discs, count, 7);
    this.run = null;
    this.phase = 'idle';
    this.warp = 1;
    this.scene.setShip(false);
    this.scene.setPath(null, 0);
    this.scene.setAim(0, 0, 0, 0, false);
    this.scene.setZones([]);
    const home = this.sim.bodies;
    const o = system.home * BODY_STRIDE;
    const big = system.bodies[0];
    const showHole = big.kind === 'blackhole' || big.rings;
    if (showHole) this.scene.frame(0, 0, big.radius * (big.rings ? 8.5 : 20), true);
    else this.scene.frame(home[o], home[o + 1], system.bodies[system.home].radius * 4, true);
    // Stand so the home world shows a lit limb and a night side: about two thirds of the way round from its star.
    const lit = system.bodies.some((b) => b.kind === 'star');
    const towardStar = lit ? Math.atan2(-home[o], home[o + 1]) : 0.97;
    this.scene.view(showHole ? 0.7 : towardStar + 1.05, big.kind === 'blackhole' ? 1.38 : showHole ? 1.3 : 1.28, true);
    this.scene.lift = showHole ? 0.04 : 0.36;
    this.scene.drift = 0.02;
  }

  startMission(mission: Mission, resume?: SavedFlight) {
    const system = SYSTEMS[mission.system];
    const { discs, count } = this.loadSystem(system, Math.floor(this.dustBudget() * 0.6));
    this.run = new MissionRun(this.sim, mission, count);
    this.seedDiscs(discs, count, 7);
    this.burnLog = [];
    if (resume && resume.mission === mission.id) {
      // The flight is deterministic: replaying the saved burns puts every body and the ship back exactly.
      for (const b of resume.burns) {
        if (b.step > this.run.steps) this.run.advance(b.step - this.run.steps);
        if (this.run.burn(b.dvx, b.dvy) > 0) this.burnLog.push(b);
      }
      if (resume.step > this.run.steps) this.run.advance(resume.step - this.run.steps);
      if (this.run.status !== 'flying') { this.run = new MissionRun(this.sim, mission, count); this.seedDiscs(discs, count, 7); this.burnLog = []; }
    }
    this.phase = 'plan';
    this.warp = 1;
    this.carry = 0;
    this.aimX = 0;
    this.aimY = 0;
    this.aimDirty = true;
    this.thrust = 0;
    this.scene.drift = 0;
    this.scene.lift = 0;
    this.scene.setShip(true);
    this.scene.maxDistance = system.extent * 3.2;
    this.frameRoute(true);
    this.pushHud();
  }

  /** Fit the ship and the current target on screen. */
  frameRoute(instant = false) {
    if (!this.run || !this.system) return;
    const s = this.sim.ship;
    const t = this.targetPoint();
    const span = Math.hypot(t.x - s[0], t.y - s[1]);
    const portrait = this.options.canvas.clientHeight > this.options.canvas.clientWidth;
    this.scene.frame((s[0] + t.x) / 2, (s[1] + t.y) / 2, Math.max(span * (portrait ? 1.9 : 1.25), this.system.parkRadius * 9), instant);
    this.scene.view(0.35, 0.62, instant);
    this.following = false;
  }

  frameShip() {
    if (!this.system) return;
    const s = this.sim.ship;
    this.scene.frame(s[0], s[1], this.system.parkRadius * 7);
    this.scene.view(0.6, 0.95);
    this.following = true;
  }

  private following = false;

  private targetPoint(): { x: number; y: number; radius: number } {
    const o = this.run?.current;
    const b = this.sim.bodies;
    if (!o) return { x: this.sim.ship[0], y: this.sim.ship[1], radius: 0 };
    if (o.type === 'gate') return { x: o.x, y: o.y, radius: o.radius };
    if (o.type === 'escape') {
      const s = this.sim.ship;
      const d = Math.hypot(s[0], s[1]) || 1;
      return { x: (s[0] / d) * o.distance * 0.5, y: (s[1] / d) * o.distance * 0.5, radius: 0 };
    }
    const p = o.body * BODY_STRIDE;
    return { x: b[p], y: b[p + 1], radius: o.type === 'flyby' ? o.within : o.max };
  }

  // ---- sandbox --------------------------------------------------------------------------------------------------

  startSandbox(preset: SandboxPreset) {
    const random = seeded(preset.length * 977 + 13);
    const dust = this.options.quality === 'high' ? 36_000 : 14_000;
    const bodies: (BodyInit & { kind: BodyKind; seed: number })[] = [];
    this.system = null;
    this.run = null;
    this.scene.clearBodies();
    this.scene.setSky(preset === 'collision' ? 2 : preset === 'feast' ? 5 : 3);
    if (preset === 'collision') {
      bodies.push({ x: -62, y: -20, vx: 3.1, vy: 0.5, mass: 2600, radius: 2.2, kind: 'star', seed: 0.82 });
      bodies.push({ x: 62, y: 20, vx: -3.1, vy: -0.5, mass: 2600, radius: 2.2, kind: 'star', seed: 0.2 });
    } else if (preset === 'feast') {
      bodies.push({ x: 0, y: 0, vx: 0, vy: 0, mass: 6000, radius: 4, kind: 'blackhole', seed: 0 });
      bodies.push({ x: 70, y: 0, vx: 0, vy: 6.4, mass: 260, radius: 4.4, kind: 'star', seed: 0.62 });
      bodies.push({ x: -120, y: 0, vx: 0, vy: -7.2, mass: 30, radius: 2, kind: 'gas', seed: 0.4 });
    } else {
      bodies.push({ x: 0, y: 0, vx: 0, vy: 0, mass: 2400, radius: 5, kind: 'star', seed: 0.3 });
      const kinds: BodyKind[] = ['terra', 'desert', 'ice', 'lava', 'gas', 'moon'];
      for (let i = 0; i < 9; i += 1) {
        const r = 22 + i * 13 + random() * 6;
        const a = random() * Math.PI * 2;
        const v = Math.sqrt(2400 / r) * (0.94 + random() * 0.12);
        const kind = kinds[i % kinds.length];
        bodies.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, vx: -Math.sin(a) * v, vy: Math.cos(a) * v, mass: kind === 'gas' ? 26 : 4 + random() * 8, radius: kind === 'gas' ? 2.4 : 1 + random() * 0.8, kind, seed: random() * 90 });
      }
    }
    this.sim.load(bodies, dust, true);
    bodies.forEach((b, id) => this.scene.addBody({ id, kind: b.kind, radius: b.radius, seed: b.seed, discOuter: preset === 'feast' ? 34 : undefined }));
    this.nextId = 100;
    if (preset === 'collision') {
      this.sim.seedDisc(0, dust / 2, 0, 7, 48, random, 1, 0.04);
      this.sim.seedDisc(dust / 2, dust / 2, 1, 7, 48, random, -1, 0.04);
      this.scene.setDust(this.sim, dust, 0x7f9dff, 0xffe2cc, 30, 0.9);
      this.scene.setDustLook(0.8, 26);
      this.scene.frame(0, 0, 190, true);
      this.scene.view(0.3, 0.72, true);
    } else if (preset === 'feast') {
      this.sim.seedDisc(0, dust, 0, 8, 34, random, 1, 0.03);
      this.scene.setDust(this.sim, dust, 0xff6a2a, 0xd8e6ff, 28, 0.4);
      this.scene.setDustLook(0.3, 28);
      this.scene.frame(0, 0, 150, true);
      this.scene.view(0.5, 1.2, true);
    } else {
      this.sim.seedDisc(0, dust, 0, 150, 215, random, 1, 0.05);
      this.scene.setDust(this.sim, dust, 0x9a8a78, 0xe8f0ff, 5, 1.2);
      this.scene.setDustLook(0.5, 5);
      this.scene.frame(0, 0, 330, true);
      this.scene.view(0.4, 0.85, true);
    }
    this.dustTotal = dust;
    this.merges = 0;
    this.labels = [];
    this.phase = 'sandbox';
    this.warp = 4;
    this.scene.drift = 0.02;
    this.scene.lift = 0;
    this.scene.maxDistance = 1600;
    this.scene.setShip(false);
    this.scene.setPath(null, 0);
    this.scene.setAim(0, 0, 0, 0, false);
    this.scene.setZones([]);
    this.pushHud();
  }

  private spawn(tool: SandboxTool, x: number, y: number, vx: number, vy: number) {
    const random = seeded(this.nextId * 31);
    const kinds: BodyKind[] = ['terra', 'desert', 'ice', 'lava', 'gas', 'moon'];
    const kind: BodyKind = tool === 'star' ? 'star' : tool === 'hole' ? 'blackhole' : kinds[this.nextId % kinds.length];
    const spec = tool === 'star' ? { mass: 900, radius: 4.2 } : tool === 'hole' ? { mass: 4000, radius: 3.4 } : { mass: kind === 'gas' ? 30 : 8, radius: kind === 'gas' ? 2.4 : 1.4 };
    const id = this.nextId;
    if (!this.sim.addBody({ x, y, vx, vy, ...spec }, id)) return;
    this.nextId += 1;
    this.merges = 0;
    this.scene.addBody({ id, kind, radius: spec.radius, seed: tool === 'star' ? random() : random() * 90 });
    this.scene.burst(x, y, spec.radius * 4, 0x9fd8ff);
    this.options.onEvent({ type: 'spawn', kind: tool });
  }

  // ---- flight controls ------------------------------------------------------------------------------------------

  get aimDv() { return Math.hypot(this.aimX, this.aimY); }

  setAim(dvx: number, dvy: number) {
    if (!this.run || this.phase !== 'plan') return;
    const cap = this.run.fuel;
    const m = Math.hypot(dvx, dvy);
    const k = m > cap ? cap / m : 1;
    const before = Math.round(this.aimDv * 10);
    this.aimX = dvx * k;
    this.aimY = dvy * k;
    this.aimDirty = true;
    if (Math.round(this.aimDv * 10) !== before) this.options.onEvent({ type: 'aim' });
  }

  /** Fine tuning: along the flight direction (prograde) and across it (radial), in shares of the tank. */
  nudge(prograde: number, radial: number) {
    if (!this.run || this.phase !== 'plan') return;
    const [ux, uy] = this.heading();
    const step = Math.max(0.02, this.run.mission.fuel * 0.02);
    this.setAim(this.aimX + (ux * prograde - uy * radial) * step, this.aimY + (uy * prograde + ux * radial) * step);
  }

  /** Unit vector of the ship's motion relative to the body that pulls on it hardest. */
  private heading(): [number, number] {
    const s = this.sim.ship;
    const b = this.sim.bodies;
    let best = 0;
    let pull = -1;
    for (let i = 0; i < this.sim.bodyCount; i += 1) {
      const o = i * BODY_STRIDE;
      const g = b[o + 4] / ((s[0] - b[o]) ** 2 + (s[1] - b[o + 1]) ** 2);
      if (g > pull) { pull = g; best = o; }
    }
    const vx = s[2] - b[best + 2];
    const vy = s[3] - b[best + 3];
    const v = Math.hypot(vx, vy) || 1;
    return [vx / v, vy / v];
  }

  ignite() {
    if (!this.run || this.phase !== 'plan') return;
    const dv = this.run.burn(this.aimX, this.aimY);
    if (dv > 0) this.burnLog.push({ step: this.run.steps - 0, dvx: this.aimX, dvy: this.aimY });
    this.aimX = 0;
    this.aimY = 0;
    this.aimDirty = true;
    this.phase = 'fly';
    this.apexStop = false;
    this.climbing = false;
    this.thrust = dv > 0 ? 1 : 0;
    this.predictClock = 1;
    if (dv > 0) this.options.onEvent({ type: 'burn', dv });
    this.pushHud();
  }

  /** Stop the clock and plan another burn. */
  plan() {
    if (!this.run || this.phase !== 'fly' || this.run.fuel <= 1e-6) return;
    this.phase = 'plan';
    this.aimDirty = true;
    this.pushHud();
  }

  setWarp(warp: number) {
    this.warp = warp;
    this.options.onEvent({ type: 'warp', warp });
    this.pushHud();
  }

  setPaused(paused: boolean) { this.paused = paused; }

  /** Compile the shaders of what is on stage off the main thread where the browser can, before the first frame is drawn. */
  async warm() {
    this.warming = true;
    try { await this.scene.precompile(); } catch { /* the first frame compiles them instead */ }
    this.warming = false;
    this.last = performance.now();
  }

  /** The flight so far, small enough to keep in localStorage. Null when there is nothing worth resuming. */
  flight(): SavedFlight | null {
    const run = this.run;
    if (!run || run.status !== 'flying' || (this.phase !== 'fly' && this.phase !== 'plan') || !this.burnLog.length) return null;
    return { mission: run.mission.id, step: run.steps, burns: this.burnLog.map((b) => ({ ...b })) };
  }

  // ---- pointer --------------------------------------------------------------------------------------------------

  private on<T extends Event>(target: EventTarget, type: string, handler: (e: T) => void, options?: AddEventListenerOptions) {
    target.addEventListener(type, handler as EventListener, options);
    this.listeners.push([target, type, handler as EventListener, options]);
  }

  private bind() {
    const canvas = this.options.canvas;
    this.on<PointerEvent>(canvas, 'pointerdown', (e) => {
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { canvas.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
      this.scene.drift = 0;
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.pinch = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.drag === 'spawn') this.scene.setAim(0, 0, 0, 0, false);
        this.drag = 'camera';
        return;
      }
      this.drag = 'camera';
      if (this.phase === 'plan' && this.run) {
        const rect = canvas.getBoundingClientRect();
        const s = this.sim.ship;
        const near = (x: number, y: number) => this.scene.toScreen(x, y, this.tmp) && Math.hypot(this.tmp.x - (e.clientX - rect.left), this.tmp.y - (e.clientY - rect.top)) < 56;
        const k = this.arrowScale();
        if (near(s[0], s[1]) || (this.aimDv > 0 && near(s[0] + this.aimX * k, s[1] + this.aimY * k))) this.drag = 'aim';
      } else if (this.phase === 'sandbox' && this.tool !== 'look' && this.scene.toPlane(e.clientX, e.clientY, this.tmp)) {
        this.drag = 'spawn';
        this.spawnFrom = { ...this.tmp };
        this.spawnTo = { ...this.tmp };
      }
      if (this.drag === 'aim') this.aimTo(e.clientX, e.clientY);
    });
    this.on<PointerEvent>(canvas, 'pointermove', (e) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.pinch > 0 && d > 0) this.scene.zoom(this.pinch / d);
        this.pinch = d;
        return;
      }
      if (this.drag === 'aim') this.aimTo(e.clientX, e.clientY);
      else if (this.drag === 'spawn') {
        if (this.scene.toPlane(e.clientX, e.clientY, this.tmp)) this.spawnTo = { ...this.tmp };
        this.scene.setAim(this.spawnFrom.x, this.spawnFrom.y, this.spawnTo.x, this.spawnTo.y, true);
      } else if (this.drag === 'camera') this.scene.orbit(-dx * 0.006, -dy * 0.005);
    });
    const up = (e: PointerEvent) => {
      if (!this.pointers.delete(e.pointerId)) return;
      if (this.drag === 'spawn' && this.pointers.size === 0) {
        const k = 0.09;
        this.spawn(this.tool, this.spawnFrom.x, this.spawnFrom.y, (this.spawnTo.x - this.spawnFrom.x) * k, (this.spawnTo.y - this.spawnFrom.y) * k);
        this.scene.setAim(0, 0, 0, 0, false);
      }
      if (this.pointers.size === 0) this.drag = 'none';
      this.pinch = 0;
    };
    this.on<PointerEvent>(canvas, 'pointerup', up);
    this.on<PointerEvent>(canvas, 'pointercancel', up);
    this.on<WheelEvent>(canvas, 'wheel', (e) => {
      e.preventDefault();
      this.scene.drift = 0;
      this.scene.zoom(Math.exp(Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 120) * 0.0018));
    }, { passive: false });
    this.on(window, 'resize', () => this.scene.resize());
  }

  /** World length of the aim arrow per unit of delta-v: a full tank reaches about a third of the view. */
  private arrowScale() {
    return (this.scene.distanceTarget * 0.3) / Math.max(0.5, this.run?.mission.fuel ?? 1);
  }

  private aimTo(clientX: number, clientY: number) {
    if (!this.scene.toPlane(clientX, clientY, this.tmp)) return;
    const s = this.sim.ship;
    const k = this.arrowScale();
    let dvx = (this.tmp.x - s[0]) / k;
    let dvy = (this.tmp.y - s[1]) / k;
    // A small dead zone, so putting a finger on the ship does not fire a burn.
    if (Math.hypot(dvx, dvy) < (this.run?.mission.fuel ?? 1) * 0.02) { dvx = 0; dvy = 0; }
    this.setAim(dvx, dvy);
  }

  // ---- frame ----------------------------------------------------------------------------------------------------

  private readonly frame = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.1, Math.max(0.001, (now - this.last) / 1000));
    this.last = now;
    if (this.paused || this.warming) return;
    this.flow += dt * 0.6;
    this.thrust = Math.max(0, this.thrust - dt * 1.6);

    const run = this.run;
    if (this.phase === 'fly' && run) this.fly(run, dt);
    else if (this.phase === 'idle') this.sim.step(Math.round(Math.min(dt, 0.034) / SIM_DT / CHUNK) * CHUNK);
    else if (this.phase === 'sandbox') {
      this.sim.step(Math.min(1400, Math.round((Math.min(dt, 0.034) * this.warp) / SIM_DT)));
      if (this.sim.merges > this.merges) { this.merges = this.sim.merges; this.options.onEvent({ type: 'merge' }); }
    }

    this.scene.syncBodies(this.sim, dt * (this.phase === 'plan' ? 0.15 : 1));
    if (run) this.drawFlight(run, dt);
    this.projectLabels();
    this.scene.render(dt, this.flow);
    this.hudClock += dt;
    if (this.hudClock > 0.12) { this.hudClock = 0; this.pushHud(); }
  };

  private fly(run: MissionRun, dt: number) {
    // Mission control eases the clock near an encounter so there is time to act.
    const o = run.current;
    if (this.warp > 4 && o && o.type !== 'escape') {
      const t = this.targetPoint();
      const s = this.sim.ship;
      const settled = o.type === 'orbit' && run.hold > 0;
      if (!settled && Math.hypot(t.x - s[0], t.y - s[1]) < t.radius * 2.2) { this.warp = 4; this.options.onEvent({ type: 'slow' }); }
    }
    // On the way to an orbit, mission control stops the clock at the top of the climb: that is where the second burn goes.
    if (o && o.type === 'orbit') {
      const b = this.sim.bodies;
      const s = this.sim.ship;
      const p = o.body * BODY_STRIDE;
      const rising = (s[0] - b[p]) * (s[2] - b[p + 2]) + (s[1] - b[p + 1]) * (s[3] - b[p + 3]) > 0;
      if (this.climbing && !rising && this.forecast === 'top' && !this.apexStop && run.fuel > 1e-6) {
        this.apexStop = true;
        this.climbing = false;
        this.warp = 1;
        this.options.onEvent({ type: 'apex' });
        this.plan();
        return;
      }
      this.climbing = rising;
    }
    this.carry += (dt * this.warp) / SIM_DT;
    const steps = Math.min(1600, Math.floor(this.carry / CHUNK) * CHUNK);
    this.carry = Math.min(this.carry - steps, CHUNK * 4);
    if (steps <= 0) return;
    const ship = this.sim.ship;
    const [sx, sy] = [ship[0], ship[1]];
    for (const event of run.advance(steps)) {
      if (event.type === 'objective') {
        this.options.onEvent(event);
        const at = event.objective;
        if (at.type === 'gate') this.scene.burst(at.x, at.y, at.radius * 1.6, COLOR.done);
        else this.scene.burst(ship[0], ship[1], 5, COLOR.done);
        this.aimDirty = true;
      } else if (event.type === 'cleared') {
        this.phase = 'ended';
        this.scene.drift = 0.05;
        this.options.onEvent({ type: 'cleared', used: run.used, stars: starsFor(run.mission, run.used), seconds: run.steps * SIM_DT, burns: run.burns });
      } else {
        this.phase = 'ended';
        if (event.type === 'crashed') {
          this.scene.burst(sx, sy, 9, 0xffb070);
          this.scene.burst(sx, sy, 4, 0xffffff);
          this.scene.setShip(false);
        }
        this.options.onEvent({ type: 'failed', reason: event.type, body: event.type === 'crashed' ? event.body : -1 });
      }
    }
    this.predictClock += dt;
  }

  private drawFlight(run: MissionRun, dt: number) {
    const s = this.sim.ship;
    const mission = run.mission;
    const flying = this.phase === 'fly';
    if (this.following || flying) this.scene.follow(s[0], s[1]);
    let hx: number;
    let hy: number;
    if (this.phase === 'plan' && this.aimDv > 0) { hx = this.aimX; hy = this.aimY; }
    else [hx, hy] = this.heading();
    if (run.status !== 'crashed') this.scene.updateShip(s[0], s[1], Math.atan2(hy, hx), this.thrust, dt, flying);

    // The planning line: what the core says will happen, recomputed when the aim moves or the flight goes on.
    const needs = this.phase === 'plan' ? this.aimDirty : flying && this.predictClock > 0.3;
    if (needs && run.status === 'flying') {
      this.aimDirty = false;
      this.predictClock = 0;
      const stride = Math.max(1, Math.ceil(mission.horizon / 3600));
      const count = this.sim.predict(this.phase === 'plan' ? this.aimX : 0, this.phase === 'plan' ? this.aimY : 0, mission.horizon, stride);
      this.judge(run, count);
      const color = this.forecast === 'crash' ? COLOR.crash : this.forecast === 'meets' ? COLOR.meets : this.forecast === 'top' ? COLOR.top : this.phase === 'plan' ? COLOR.path : COLOR.drift;
      this.scene.setPath(this.sim.path, closedLength(this.sim.path, count), color, this.phase === 'plan' ? 1 : 0.55, this.phase === 'plan' ? 0 : 0);
    }
    if (this.phase === 'ended') this.scene.setPath(null, 0);

    const k = this.arrowScale();
    this.scene.setAim(s[0], s[1], s[0] + this.aimX * k, s[1] + this.aimY * k, this.phase === 'plan' && this.aimDv > 0);
    this.scene.setZones(this.zones(run));
  }

  /** Would the predicted path meet the current objective? */
  private judge(run: MissionRun, count: number) {
    const o = run.current;
    const hit = this.sim.predictHit;
    this.forecast = 'none';
    this.closest = 0;
    this.orbit = null;
    this.apex = null;
    if (!o) return;
    const path = this.sim.path;
    if (o.type === 'orbit') {
      // Around the body it must orbit, the plan is an ellipse: say its low and high point against the band wanted.
      const b = this.sim.bodies;
      const s = this.sim.ship;
      const p = o.body * BODY_STRIDE;
      const plan = this.phase === 'plan';
      const rx = s[0] - b[p];
      const ry = s[1] - b[p + 1];
      const vx = s[2] - b[p + 2] + (plan ? this.aimX : 0);
      const vy = s[3] - b[p + 3] + (plan ? this.aimY : 0);
      const mu = b[p + 4];
      const r = Math.hypot(rx, ry);
      const energy = (vx * vx + vy * vy) / 2 - mu / r;
      if (energy < 0 && r < o.max * 4) {
        const a = -mu / (2 * energy);
        const rv = rx * vx + ry * vy;
        const k = vx * vx + vy * vy - mu / r;
        const ex = (k * rx - rv * vx) / mu;
        const ey = (k * ry - rv * vy) / mu;
        const e = Math.hypot(ex, ey);
        const low = a * (1 - e);
        const high = a * (1 + e);
        this.orbit = { low, high, min: o.min, max: o.max };
        this.closest = low;
        if (low <= b[p + 5] || hit === o.body) this.forecast = 'crash';
        else if (low >= o.min && high <= o.max) this.forecast = 'meets';
        else if (high >= o.min && high <= o.max && low < o.min) {
          this.forecast = 'top';
          if (e > 1e-4) this.apex = { x: b[p] - (ex / e) * high, y: b[p + 1] - (ey / e) * high };
        } else this.forecast = 'misses';
        return;
      }
    }
    if (o.type === 'flyby' || o.type === 'orbit') {
      const c = this.sim.closest(o.body);
      this.closest = c.distance;
      const ok = o.type === 'flyby' ? c.distance <= o.within : c.distance >= o.min && c.distance <= o.max;
      this.forecast = hit >= 0 && !(o.type === 'flyby' && hit === o.body && ok) && hit !== -1 ? 'crash' : ok ? 'meets' : 'misses';
      if (hit === o.body) this.forecast = 'crash';
    } else {
      let best = Infinity;
      let far = 0;
      for (let i = 0; i < count; i += 1) {
        const x = path[i * 2];
        const y = path[i * 2 + 1];
        if (o.type === 'gate') best = Math.min(best, Math.hypot(x - o.x, y - o.y));
        else far = Math.max(far, Math.hypot(x, y));
      }
      this.closest = o.type === 'gate' ? best : far;
      const ok = o.type === 'gate' ? best <= o.radius : far >= o.distance;
      this.forecast = ok ? 'meets' : hit >= 0 ? 'crash' : 'misses';
    }
  }

  private zones(run: MissionRun): Zone[] {
    const out: Zone[] = [];
    if (this.apex && this.phase !== 'ended') {
      const size = this.scene.distance * 0.016;
      out.push({ x: this.apex.x, y: this.apex.y, radius: size, color: COLOR.meets, opacity: 0.95, width: 0.005 });
      out.push({ x: this.apex.x, y: this.apex.y, radius: size * 0.35, color: COLOR.meets, opacity: 0.95, width: 0.006 });
    }
    const b = this.sim.bodies;
    const pulse = 0.75 + 0.25 * Math.sin(this.flow * 6);
    run.mission.objectives.forEach((o, i) => {
      if (i < run.objective) return;
      const live = i === run.objective;
      const opacity = live ? pulse : 0.28;
      if (o.type === 'gate') {
        out.push({ x: o.x, y: o.y, radius: o.radius, color: live ? COLOR.meets : COLOR.zone, opacity, dash: live ? o.radius * 0.5 : 0, width: live ? 0.005 : 0.003 });
      } else if (o.type === 'escape') {
        if (live) out.push({ x: 0, y: 0, radius: o.distance, color: COLOR.meets, opacity: 0.6, dash: 14 });
      } else {
        const p = o.body * BODY_STRIDE;
        if (o.type === 'flyby') out.push({ x: b[p], y: b[p + 1], radius: o.within, color: live ? COLOR.meets : COLOR.zone, opacity, dash: o.within * 0.35 });
        else {
          const held = live && run.hold > 0;
          out.push({ x: b[p], y: b[p + 1], radius: o.min, color: held ? COLOR.done : COLOR.zone, opacity: opacity * 0.8 });
          out.push({ x: b[p], y: b[p + 1], radius: o.max, color: held ? COLOR.done : live ? COLOR.meets : COLOR.zone, opacity, dash: o.max * 0.25 });
        }
      }
    });
    // Where the target will be when the planned path is nearest to it.
    const o = run.current;
    if (o && (o.type === 'flyby' || o.type === 'orbit') && this.phase !== 'ended' && this.forecast !== 'none') {
      const c = this.sim.closest(o.body);
      const moved = Math.hypot(c.bodyX - b[o.body * BODY_STRIDE], c.bodyY - b[o.body * BODY_STRIDE + 1]);
      if (moved > b[o.body * BODY_STRIDE + 5] * 1.5) {
        out.push({ x: c.bodyX, y: c.bodyY, radius: b[o.body * BODY_STRIDE + 5], color: COLOR.ghost, opacity: 0.5, dash: 0 });
        out.push({ x: c.bodyX, y: c.bodyY, radius: o.type === 'flyby' ? o.within : o.max, color: this.forecast === 'meets' ? COLOR.meets : COLOR.ghost, opacity: 0.3, dash: (o.type === 'flyby' ? o.within : o.max) * 0.2 });
      }
    }
    return out;
  }

  private projectLabels() {
    if (!this.labels.length) return;
    const b = this.sim.bodies;
    this.labels.forEach((label, i) => {
      const o = i * BODY_STRIDE;
      label.visible = this.phase !== 'idle' && this.scene.toScreen(b[o], b[o + 1], this.tmp);
      label.x = this.tmp.x;
      // Sit just under the disc of the body.
      label.y = this.tmp.y;
    });
    this.options.onLabels(this.labels);
  }

  pushHud() {
    const run = this.run;
    const o = run?.current;
    let range = 0;
    let speed = 0;
    if (run && o) {
      const s = this.sim.ship;
      if (o.type === 'gate') range = Math.max(0, Math.hypot(s[0] - o.x, s[1] - o.y) - o.radius);
      else if (o.type === 'escape') range = Math.max(0, o.distance - Math.hypot(s[0], s[1]));
      else {
        const el = elementsAround(this.sim, o.body);
        range = Math.max(0, el.distance - this.sim.bodies[o.body * BODY_STRIDE + 5]);
        speed = el.speed;
      }
    }
    let dust = 0;
    if (this.phase === 'sandbox') dust = Math.max(0, this.dustTotal - this.sim.absorbed);
    this.options.onHud({
      phase: this.phase,
      fuel: run?.fuel ?? 0,
      fuelMax: run?.mission.fuel ?? 0,
      aim: this.aimDv,
      objective: run?.objective ?? 0,
      objectives: run?.mission.objectives.length ?? 0,
      hold: run?.hold ?? 0,
      holdNeed: o?.type === 'orbit' ? o.hold : 0,
      seconds: (run?.steps ?? 0) * SIM_DT,
      range,
      speed,
      warp: this.warp,
      forecast: this.phase === 'ended' ? 'none' : this.forecast,
      orbit: this.phase === 'ended' ? null : this.orbit,
      closest: this.closest,
      bodies: this.sim.bodyCount,
      dust,
    });
  }

  /** For tests and the capture script: the ship's place on screen. */
  shipScreen(): { x: number; y: number } {
    const s = this.sim.ship;
    this.scene.toScreen(s[0], s[1], this.tmp);
    return { ...this.tmp };
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    for (const [target, type, handler, options] of this.listeners) target.removeEventListener(type, handler, options);
    this.scene.dispose();
  }
}
