// 너울 구조대 / Swell Rescue: typed wrapper over the WebAssembly core (wasm/swell-rescue).
// C++ makes the sea, Rust floats the boat and keeps the rules. No physics lives in TypeScript.

/** The weather that makes a sea. Directions are where things move to, radians, 0 = +z, growing toward +x (port). */
export interface Weather {
  /** Wind 10 m above the water, m/s. */
  wind: number;
  windDir: number;
  /** Open water upwind, km. */
  fetch: number;
  /** Significant height (m) and period (s) of the swell from a far storm. */
  swell: number;
  period: number;
  swellDir: number;
  seed: number;
}

/** Hull lost to a given blow, engine thrust, speed at which hands and lines still reach, water on a fire, tow rope. 1 = the plain boat. */
export interface Gear { harm: number; thrust: number; hands: number; hose: number; rope: number }

export const EVENT = {
  gate: 1, pickup: 2, hooked: 3, snapped: 4, slam: 5, bump: 6, home: 7, won: 8, wrecked: 9, capsized: 10, cold: 11, late: 12, lost: 13, nearCold: 14, breaker: 15, ran: 16, dodged: 17,
  doused: 18, fast: 19, closed: 20, missed: 21, torn: 22, short: 23, heard: 24, found: 25, burnt: 26, relit: 27,
} as const;
export type EventName = keyof typeof EVENT;
const EVENT_NAMES = Object.fromEntries(Object.entries(EVENT).map(([k, v]) => [v, k])) as Record<number, EventName>;
export interface SimEvent { type: EventName; value: number }

/** Offsets into the state buffer (publish() in lib.rs). */
export const S = {
  seconds: 0, pos: 1, quat: 4, vel: 8, spin: 11, throttle: 14, rudder: 15, health: 16, gate: 17, hold: 18, left: 19, hooked: 20,
  tension: 21, over: 22, speed: 23, wet: 24, wind: 25, time: 28, tow: 29, towPos: 30, towQuat: 33, souls: 37, floaters: 38, steps: 39, phase: 40,
  threat: 41, threatDir: 42, nearDistance: 43, nearSpeed: 44, nearMost: 45, ran: 46,
  /** A breaker will strike the side within three seconds: the way to turn to meet it, + to port, - to starboard. */
  alarm: 47,
  /** Hull lost to rocks, dropping off crests, breakers. */
  toll: 48,
  /** Seconds to that blow, and whether the boat now lies right to take it. */
  eta: 51, steady: 52,
  /** The job beside sailing: 0 none, 1 a fire, 2 a spill, 3 a search. */
  job: 54,
  /** The fire: three flames 0..1, what is left of the hull, the jet on, where it lands, which flame it hits (-1 none), heat on the lifeboat, reach, bearing and distance of the flame aimed at. */
  flames: 55, hulk: 58, jetOn: 59, jet: 60, jetHit: 63, heat: 64, reach: 79, aimOff: 80, aimAt: 81,
  /** The spill: patches, points of barrier laid, share left on the drum, laying, closed, strain, the post. */
  oil: 65, boom: 66, drum: 67, laying: 68, closed: 69, strain: 70, post: 71,
  /** The search: seconds since the last whistle, its bearing, its distance, whether the engine is quiet, people still unseen. */
  earAge: 73, earTo: 74, earFar: 75, quiet: 76, unseen: 77,
  /** Hull lost to the fire's heat. */
  scorch: 78,
} as const;
const STATE = 84;
const SAVE = 192;
export const SOUL_STRIDE = 8;
export const FLOATER_STRIDE = 6;
export const SPRAY_STRIDE = 5;
export const MAX_SPRAY = 1400;
export const MAX_FLOATERS = 64;
export const DT = 1 / 60;
/** Grid sizes of the three wave cascades. */
export const GRID = [256, 128, 128] as const;

type Ptr = () => number;
interface Core {
  memory: WebAssembly.Memory;
  world_reset(wind: number, dir: number, fetch: number, sh: number, st: number, sd: number, chop: number, seed: number): void;
  world_weather(wind: number, dir: number, fetch: number, sh: number, st: number, sd: number, chop: number, seed: number): void;
  world_boat(x: number, z: number, yaw: number): void;
  world_rock(x: number, z: number, r: number): void;
  world_gate(x: number, z: number, yaw: number, half: number): void;
  world_soul(x: number, z: number, raft: number, limit: number): void;
  world_tow(x: number, z: number, yaw: number): void;
  world_fire(lasts: number): void;
  world_slick(x: number, z: number, length: number): void;
  world_oil(x: number, z: number): void;
  world_search(): void;
  oil_ptr: Ptr; boom_ptr: Ptr;
  world_home(x: number, z: number, r: number): void;
  world_gear(health: number, harm: number, thrust: number, hands: number, hose: number, rope: number): void;
  world_rules(limit: number, on: number): void;
  world_floater(x: number, z: number, yaw: number, height: number): void;
  world_clear_floaters(): void;
  world_step(throttle: number, rudder: number, steps: number): void;
  world_auto(steps: number): number;
  world_save(): number;
  world_load(n: number): number;
  save_ptr: Ptr;
  spray_pack(): number;
  events_take(): number;
  sea_at(x: number, z: number): number;
  sea_detail(time: number, dt: number, fine: number): void;
  sea_disp(c: number): number;
  sea_disp_before: Ptr;
  sea_slope(c: number): number;
  sea_size(c: number): number;
  sea_significant(): number;
  sea_energy(w: number): number;
  state_ptr: Ptr; souls_ptr: Ptr; floaters_ptr: Ptr; spray_ptr: Ptr; events_ptr: Ptr; probe_ptr: Ptr;
}

const CHOP = 1.05;

export class SwellSim {
  private readonly core: Core;
  private buffer: ArrayBufferLike | null = null;
  private stateView!: Float32Array;
  private soulsView!: Float32Array;
  private floatersView!: Float32Array;
  private sprayView!: Float32Array;

  constructor(instance: WebAssembly.Instance) {
    this.core = instance.exports as unknown as Core;
    this.views();
  }

  /** Views die when the wasm memory grows; rebuilding them is cheap, so check on every read. */
  private views() {
    const buffer = this.core.memory.buffer;
    if (buffer === this.buffer) return;
    this.buffer = buffer;
    this.stateView = new Float32Array(buffer, this.core.state_ptr(), STATE);
    this.soulsView = new Float32Array(buffer, this.core.souls_ptr(), 16 * SOUL_STRIDE);
    this.floatersView = new Float32Array(buffer, this.core.floaters_ptr(), MAX_FLOATERS * FLOATER_STRIDE);
    this.sprayView = new Float32Array(buffer, this.core.spray_ptr(), MAX_SPRAY * SPRAY_STRIDE);
  }

  get state(): Float32Array { this.views(); return this.stateView; }
  /** x, z per patch of the spill. */
  get oil(): Float32Array { return new Float32Array(this.core.memory.buffer, this.core.oil_ptr(), this.state[S.oil] * 2); }
  /** x, z per point of the barrier on the water. */
  get boom(): Float32Array { return new Float32Array(this.core.memory.buffer, this.core.boom_ptr(), this.state[S.boom] * 2); }
  /** x y z aboard warmth raft spin seen, per person or raft. */
  get souls(): Float32Array { this.views(); return this.soulsView; }
  /** x y z slopeX slopeZ yaw, per floating thing. */
  get floaters(): Float32Array { this.views(); return this.floatersView; }
  /** x y z age size, per drop. Valid after packSpray(). */
  get spray(): Float32Array { this.views(); return this.sprayView; }
  packSpray(): number { return this.core.spray_pack(); }

  reset(w: Weather) { this.core.world_reset(w.wind, w.windDir, w.fetch * 1000, w.swell, w.period, w.swellDir, CHOP, w.seed); }
  /** New weather, same boat. */
  weather(w: Weather) { this.core.world_weather(w.wind, w.windDir, w.fetch * 1000, w.swell, w.period, w.swellDir, CHOP, w.seed); }
  boat(x: number, z: number, yaw: number) { this.core.world_boat(x, z, yaw); }
  rock(x: number, z: number, r: number) { this.core.world_rock(x, z, r); }
  gate(x: number, z: number, yaw: number, half: number) { this.core.world_gate(x, z, yaw, half); }
  soul(x: number, z: number, raft: boolean, limit: number) { this.core.world_soul(x, z, raft ? 1 : 0, limit); }
  tow(x: number, z: number, yaw: number) { this.core.world_tow(x, z, yaw); }
  fire(lasts: number) { this.core.world_fire(lasts); }
  slick(x: number, z: number, length: number) { this.core.world_slick(x, z, length); }
  spill(x: number, z: number) { this.core.world_oil(x, z); }
  search() { this.core.world_search(); }
  home(x: number, z: number, r: number) { this.core.world_home(x, z, r); }
  /** The hull left over from the last call, and what the boat is fitted with, as shares of the plain boat. */
  gear(health: number, g: Gear) { this.core.world_gear(health, g.harm, g.thrust, g.hands, g.hose, g.rope); }
  rules(limit: number, on: boolean) { this.core.world_rules(limit, on ? 1 : 0); }
  floater(x: number, z: number, yaw: number, height: number) { this.core.world_floater(x, z, yaw, height); }
  clearFloaters() { this.core.world_clear_floaters(); }

  step(throttle: number, rudder: number, steps = 1) { this.core.world_step(throttle, rudder, steps); }
  /** The autopilot steers. 0 running, 1 won, 2 lost. */
  auto(steps = 1): 0 | 1 | 2 { return this.core.world_auto(steps) as 0 | 1 | 2; }

  /** The run under way, as numbers to keep. */
  save(): number[] { const n = this.core.world_save(); return Array.from(new Float32Array(this.core.memory.buffer, this.core.save_ptr(), n)); }
  /** Take a kept run up again. The same stage must have been set up just before. */
  load(run: number[], w: Weather): boolean {
    if (run.length > SAVE) return false;
    new Float32Array(this.core.memory.buffer, this.core.save_ptr(), SAVE).set(run);
    if (!this.core.world_load(run.length)) return false;
    this.weather(w);
    return true;
  }

  events(): SimEvent[] {
    const n = this.core.events_take();
    if (!n) return [];
    const v = new Float32Array(this.core.memory.buffer, this.core.events_ptr(), n * 2);
    return Array.from({ length: n }, (_, i) => ({ type: EVENT_NAMES[v[i * 2]], value: v[i * 2 + 1] }));
  }

  /** Height of the long waves at a point, now. */
  seaAt(x: number, z: number): number { return this.core.sea_at(x, z); }
  /** Work out the middle (and fine) waves for the picture. */
  detail(time: number, dt: number, fine: boolean) { this.core.sea_detail(time, dt, fine ? 1 : 0); }
  /** x, height, z shift and foam, per grid point. */
  displacement(c: 0 | 1 | 2): Float32Array { return new Float32Array(this.core.memory.buffer, this.core.sea_disp(c), GRID[c] * GRID[c] * 4); }
  displacementBefore(): Float32Array { return new Float32Array(this.core.memory.buffer, this.core.sea_disp_before(), GRID[0] * GRID[0] * 4); }
  slopes(c: 0 | 1 | 2): Float32Array { return new Float32Array(this.core.memory.buffer, this.core.sea_slope(c), GRID[c] * GRID[c] * 4); }
  patch(c: 0 | 1 | 2): number { return this.core.sea_size(c); }
  /** Significant wave height of the current weather, m. */
  significant(): number { return this.core.sea_significant(); }
  energy(w: number): number { return this.core.sea_energy(w); }
}

export const SIM_WASM_URL = '/games/swell-rescue/sim.wasm';

export async function instantiateSim(bytes: BufferSource): Promise<SwellSim> {
  const { instance } = await WebAssembly.instantiate(bytes, {});
  return new SwellSim(instance);
}

export async function loadSim(url: string = SIM_WASM_URL): Promise<SwellSim> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`sim.wasm ${response.status}`);
  return instantiateSim(await response.arrayBuffer());
}
