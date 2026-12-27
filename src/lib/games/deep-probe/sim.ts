// 심해 탐사정 / Deep Probe: typed wrapper over the WebAssembly core (wasm/deep-probe).
// C++ makes the floor, the water and the animals; Rust flies the probe, plans the dives and keeps the rules.
// No physics lives in TypeScript.

export const EVENT = {
  sample: 1, photo: 2, ring: 3, found: 4, echo: 5, got: 6, sensor: 7, bump: 8, sting: 9, hot: 10, creak: 11, allDone: 12, won: 13, crushed: 14, flat: 15,
  ping: 16, low: 17, missedRing: 18, scared: 19, nothing: 20, hook: 21, drop: 22, deliver: 23, caught: 24, knock: 25, surveyed: 26, cell: 27,
} as const;
export type EventName = keyof typeof EVENT;
const EVENT_NAMES = Object.fromEntries(Object.entries(EVENT).map(([k, v]) => [v, k])) as Record<number, EventName>;
export interface SimEvent { type: EventName; value: number }

/** Offsets into the state buffer (publish() in lib.rs). */
export const S = {
  time: 0, pos: 1, yaw: 4, pitch: 5, roll: 6, vel: 7, battery: 10, hull: 11, depth: 12, altitude: 13, heat: 14, creak: 15, pingAge: 16, pingWait: 17,
  phase: 18, done: 19, hold: 20, holding: 21, echo: 22, echoAge: 23, silt: 24, water: 25, speed: 28, thrust: 29, allDone: 30, aim: 31,
  lostRock: 32, lostHeat: 33, lostDeep: 34, stung: 35, pings: 36, homeHold: 37, jelly: 38, stars: 39,
} as const;
/** Offsets into the plan buffer (publish_plan() in lib.rs). */
export const P = {
  index: 0, zone: 1, base: 2, rating: 3, battery: 4, murk: 5, lamps: 6, sonar: 7, current: 8, curDir: 9, quirk: 10, tasks: 12, lift: 13, trim: 16,
  jellies: 17, vents: 18, spires: 19, ringRadius: 20, rings: 21, ventPower: 22, canyon: 23, fish: 24, par: 25,
} as const;
const STATE = 48;
const PLAN = 32;
export const JOB = 11;
export const MAX_JOBS = 6;
export const DT = 1 / 60;
export type Phase = 0 | 1 | 2 | 3;
export const JOB_KIND = { 1: 'sample', 2: 'photo', 3: 'rings', 4: 'beacon', 5: 'sensor', 6: 'survey', 7: 'float', 8: 'tow' } as const;
/** Survey squares (plan.rs SURVEY_CELLS, SURVEY_CELL): cells per side, metres per cell. Tow cable (dive.rs ROPE). */
export const SURVEY_CELLS = 4;
export const SURVEY_CELL = 4;
export const ROPE = 3.5;
/** A drifter is caught only by a probe moving slower than this relative to it (dive.rs CATCH_SPEED). */
export const CATCH_SPEED = 1.7;
export type JobKind = (typeof JOB_KIND)[keyof typeof JOB_KIND];
export interface Job { kind: JobKind; x: number; y: number; z: number; extra: number; done: boolean; hold: number; count: number; vel: [number, number, number] }

type Ptr = () => number;
interface Core {
  memory: WebAssembly.Memory;
  dive_start(index: number, seed: number): void;
  dive_step(ahead: number, turn: number, rise: number, steps: number): void;
  dive_ping(): void;
  dive_auto(steps: number): number;
  dive_advice(): number;
  events_take(): number;
  state_ptr: Ptr; plan_ptr: Ptr; jobs_ptr: Ptr; rings_ptr: Ptr; bigs_ptr: Ptr; events_ptr: Ptr;
  grid_ptr: Ptr; grid_size(): number; site_size(): number; floor_at(x: number, z: number): number; ground_at(x: number, z: number): number;
  spires_n(): number; spires_ptr: Ptr; vents_n(): number; vents_ptr: Ptr;
  fish_n(): number; fish_ptr: Ptr; jelly_n(): number; jelly_ptr: Ptr; big_n(): number; big_ptr: Ptr;
}

export class DeepSim {
  private readonly core: Core;
  constructor(instance: WebAssembly.Instance) { this.core = instance.exports as unknown as Core; }
  private f32(ptr: number, n: number): Float32Array { return new Float32Array(this.core.memory.buffer, ptr, n); }

  get state(): Float32Array { return this.f32(this.core.state_ptr(), STATE); }
  get plan(): Float32Array { return this.f32(this.core.plan_ptr(), PLAN); }
  jobs(): Job[] {
    const n = this.plan[P.tasks], v = this.f32(this.core.jobs_ptr(), MAX_JOBS * JOB);
    return Array.from({ length: n }, (_, i) => {
      const o = i * JOB;
      return { kind: JOB_KIND[v[o] as keyof typeof JOB_KIND], x: v[o + 1], y: v[o + 2], z: v[o + 3], extra: v[o + 4], done: v[o + 5] > 0, hold: v[o + 6], count: v[o + 7], vel: [v[o + 8], v[o + 9], v[o + 10]] };
    });
  }
  /** x y z yaw per survey ring, in order. */
  rings(): Float32Array { return this.f32(this.core.rings_ptr(), this.plan[P.rings] * 4); }
  /** Photo animals as planned: x y z roam speed shy species. */
  bigPlan(): Float32Array { return this.f32(this.core.bigs_ptr(), 21); }

  start(index: number, seed: number) { this.core.dive_start(index, seed >>> 0); }
  step(ahead: number, turn: number, rise: number, steps = 1) { this.core.dive_step(ahead, turn, rise, steps); }
  ping() { this.core.dive_ping(); }
  /** The autopilot flies. 0 diving, 1 home, 2 crushed, 3 battery flat. */
  auto(steps = 1): Phase { return this.core.dive_auto(steps) as Phase; }
  /** What the autopilot would do now: ahead, turn, rise, ping. */
  advice(): [number, number, number, boolean] { const v = this.f32(this.core.dive_advice(), 4); return [v[0], v[1], v[2], v[3] > 0]; }
  events(): SimEvent[] {
    const n = this.core.events_take();
    if (!n) return [];
    const v = this.f32(this.core.events_ptr(), n * 2);
    return Array.from({ length: n }, (_, i) => ({ type: EVENT_NAMES[v[i * 2]], value: v[i * 2 + 1] }));
  }

  /** Floor height and normal on a size x size lattice spanning the site: h, nx, ny, nz. */
  grid(): { data: Float32Array; size: number; half: number } {
    const ptr = this.core.grid_ptr(), size = this.core.grid_size();
    return { data: this.f32(ptr, size * size * 4), size, half: this.core.site_size() };
  }
  floorAt(x: number, z: number) { return this.core.floor_at(x, z); }
  groundAt(x: number, z: number) { return this.core.ground_at(x, z); }
  /** x z r top per spire. */
  spires(): Float32Array { return this.f32(this.core.spires_ptr(), this.core.spires_n() * 4); }
  /** x z r top power per vent. */
  vents(): Float32Array { return this.f32(this.core.vents_ptr(), this.core.vents_n() * 5); }
  /** x y z yaw pitch phase per fish. */
  fish(): Float32Array { return this.f32(this.core.fish_ptr(), this.core.fish_n() * 6); }
  /** x y z size pulse per jellyfish. */
  jellies(): Float32Array { return this.f32(this.core.jelly_ptr(), this.core.jelly_n() * 5); }
  /** x y z yaw species phase per large animal. */
  bigs(): Float32Array { return this.f32(this.core.big_ptr(), this.core.big_n() * 6); }
}

export const SIM_WASM_URL = '/games/deep-probe/sim.wasm';
export async function instantiateSim(bytes: BufferSource): Promise<DeepSim> {
  const { instance } = await WebAssembly.instantiate(bytes, {});
  return new DeepSim(instance);
}
export async function loadSim(url: string = SIM_WASM_URL): Promise<DeepSim> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`sim.wasm ${response.status}`);
  return instantiateSim(await response.arrayBuffer());
}
