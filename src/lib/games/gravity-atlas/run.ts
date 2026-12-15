// Gravity Atlas: the rules of one flight. Pure logic over the wasm core, shared by the game, the solver and the bot.
import type { Mission, Objective } from './missions';
import { BODY_STRIDE, type GravitySim } from './sim';
import { buildBodies, shipStart, SYSTEMS } from './systems';

/** Objectives are checked every CHUNK physics steps; burns land on chunk boundaries. */
export const CHUNK = 5;

export type RunStatus = 'flying' | 'cleared' | 'crashed' | 'lost' | 'timeout';
export type RunEvent =
  | { type: 'objective'; index: number; objective: Objective }
  | { type: 'cleared' }
  | { type: 'crashed'; body: number }
  | { type: 'lost' }
  | { type: 'timeout' };

export interface Elements {
  bound: boolean;
  periapsis: number;
  apoapsis: number;
  distance: number;
  speed: number;
}

/** The ship's orbit around one body, as if that body were alone. */
export function elementsAround(sim: GravitySim, body: number): Elements {
  const b = sim.bodies;
  const s = sim.ship;
  const o = body * BODY_STRIDE;
  const rx = s[0] - b[o];
  const ry = s[1] - b[o + 1];
  const vx = s[2] - b[o + 2];
  const vy = s[3] - b[o + 3];
  const mu = b[o + 4];
  const distance = Math.hypot(rx, ry);
  const speed = Math.hypot(vx, vy);
  const energy = (speed * speed) / 2 - mu / distance;
  if (energy >= 0) return { bound: false, periapsis: distance, apoapsis: Infinity, distance, speed };
  const a = -mu / (2 * energy);
  const h = rx * vy - ry * vx;
  const e = Math.sqrt(Math.max(0, 1 + (2 * energy * h * h) / (mu * mu)));
  return { bound: true, periapsis: a * (1 - e), apoapsis: a * (1 + e), distance, speed };
}

export class MissionRun {
  readonly mission: Mission;
  readonly sim: GravitySim;
  status: RunStatus = 'flying';
  steps = 0;
  fuel: number;
  used = 0;
  burns = 0;
  objective = 0;
  /** Simulated time the current orbit objective has been held. */
  hold = 0;
  crashedInto = -1;

  constructor(sim: GravitySim, mission: Mission, particles = 0) {
    this.sim = sim;
    this.mission = mission;
    this.fuel = mission.fuel;
    const system = SYSTEMS[mission.system];
    const bodies = buildBodies(system);
    sim.load(bodies, particles, false);
    const ship = shipStart(system, bodies);
    sim.setShip(ship.x, ship.y, ship.vx, ship.vy);
  }

  get current(): Objective | undefined {
    return this.mission.objectives[this.objective];
  }

  /** Fire the engine. A burn larger than the tank is cut down to what is left. Returns the delta-v actually spent. */
  burn(dvx: number, dvy: number): number {
    if (this.status !== 'flying') return 0;
    const want = Math.hypot(dvx, dvy);
    if (want <= 1e-9 || this.fuel <= 1e-9) return 0;
    const k = Math.min(1, this.fuel / want);
    this.sim.burn(dvx * k, dvy * k);
    this.fuel = Math.max(0, this.fuel - want * k);
    this.used += want * k;
    this.burns += 1;
    this.hold = 0;
    return want * k;
  }

  /** Advance by whole chunks. Stops at the first event that ends the flight. */
  advance(steps: number, dt?: number): RunEvent[] {
    const events: RunEvent[] = [];
    const stepDt = dt ?? 0.002;
    for (let done = 0; done < steps && this.status === 'flying'; done += CHUNK) {
      const hit = this.sim.step(CHUNK, stepDt);
      this.steps += CHUNK;
      if (hit >= 0) {
        this.status = 'crashed';
        this.crashedInto = hit;
        events.push({ type: 'crashed', body: hit });
        break;
      }
      this.check(events, CHUNK * stepDt);
      if (this.status !== 'flying') break;
      const s = this.sim.ship;
      if (Math.hypot(s[0], s[1]) > SYSTEMS[this.mission.system].extent * 2.2) {
        this.status = 'lost';
        events.push({ type: 'lost' });
      } else if (this.steps >= this.mission.timeLimit) {
        this.status = 'timeout';
        events.push({ type: 'timeout' });
      }
    }
    return events;
  }

  private check(events: RunEvent[], elapsed: number) {
    const o = this.current;
    if (!o) return;
    const s = this.sim.ship;
    const b = this.sim.bodies;
    let met = false;
    if (o.type === 'flyby') {
      const p = o.body * BODY_STRIDE;
      met = Math.hypot(s[0] - b[p], s[1] - b[p + 1]) <= o.within;
    } else if (o.type === 'gate') {
      met = Math.hypot(s[0] - o.x, s[1] - o.y) <= o.radius;
    } else if (o.type === 'escape') {
      met = Math.hypot(s[0], s[1]) >= o.distance;
    } else {
      const el = elementsAround(this.sim, o.body);
      if (el.bound && el.periapsis >= o.min && el.apoapsis <= o.max) this.hold += elapsed;
      else this.hold = 0;
      met = this.hold >= o.hold;
    }
    if (!met) return;
    events.push({ type: 'objective', index: this.objective, objective: o });
    this.objective += 1;
    this.hold = 0;
    if (this.objective >= this.mission.objectives.length) {
      this.status = 'cleared';
      events.push({ type: 'cleared' });
    }
  }
}

/** Fly a mission's burn list from the start. Used by the bot test and the solver. */
export function replay(sim: GravitySim, mission: Mission, burns: readonly { step: number; dvx: number; dvy: number }[]): MissionRun {
  const run = new MissionRun(sim, mission);
  const queue = [...burns].sort((a, b) => a.step - b.step);
  while (run.status === 'flying') {
    const next = queue[0];
    if (next && next.step <= run.steps) {
      run.burn(next.dvx, next.dvy);
      queue.shift();
      continue;
    }
    const until = next ? Math.min(next.step, mission.timeLimit) : mission.timeLimit;
    run.advance(Math.max(CHUNK, until - run.steps));
  }
  return run;
}
