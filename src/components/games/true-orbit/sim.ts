/** Putting a mission into the core, and judging it. Shared by the page, the solver and the tests. */
import { BODY, utc, type Core } from './core';
import type { BurnDef, BurnRules, FlightMission, GoalDef, LandingMission } from './missions';

/** One burn: seconds after the start, and m/s forward, up (north of the orbit) and out (away from the world). */
export type Burn = [t: number, fwd: number, up: number, out: number];

export interface Verdict {
  met: boolean;
  a: number;
  b: number;
  t: number;
}
export interface PlanResult {
  met: boolean;
  cost: number;
  hit: number;
  end: number;
  goals: Verdict[];
  dv: number;
  /** The burns ask for more than there is on board. */
  dry: boolean;
  /** When the way passes the moon it is to stay at, before the brake there. */
  near?: number;
}

export const startTime = (m: { date: string }) => utc(m.date);

export function openFlight(core: Core, m: FlightMission) {
  const x = core.x;
  const t = startTime(m);
  const b = BODY[m.body];
  x.clear_craft();
  x.set_time(t);
  const s = m.start;
  if (s.kind === 'orbit') x.start_orbit(b, t, s.pe, s.ap, s.inc, s.node, s.angle);
  else if (s.kind === 'towards') x.start_orbit_towards(b, t, s.alt, BODY[s.target], utc(s.arrive), s.angle);
  else if (s.kind === 'departure') x.start_departure(b, t, s.alt, BODY[s.target], utc(s.arrive), s.angle);
  else {
    s.r.forEach((v, i) => core.setIo(i, v));
    s.v.forEach((v, i) => core.setIo(3 + i, v));
    x.start_state(b, t);
  }
  if (m.target) x.add_target(m.target.alt, m.target.ahead);
  m.goals.forEach((g, i) => {
    const q =
      g.kind === 'orbit'
        ? [1, BODY[g.body], ...g.pe, ...g.ap]
        : g.kind === 'flyby'
          ? [2, BODY[g.body], ...g.height, 0, 0]
          : g.kind === 'tilt'
          ? [4, BODY[g.body], ...g.inc, 0, 0]
          : [3, b, 0, g.within, 0, 0];
    q.forEach((v, k) => core.setIo(i * 6 + k, v));
  });
  x.set_goals(m.goals.length);
}

export const totalDv = (burns: Burn[]) => burns.reduce((s, q) => s + Math.hypot(q[1], q[2], q[3]), 0);

function write(core: Core, m: FlightMission, burns: Burn[]) {
  const t = startTime(m);
  burns.forEach((q, i) => {
    core.setIo(i * 4, t + q[0]);
    for (let k = 1; k < 4; k++) core.setIo(i * 4 + k, q[k] / 1000);
  });
}
function read(core: Core, m: FlightMission, burns: Burn[], cost: number): PlanResult {
  const goals = m.goals.map((_, i) => ({
    met: core.io(8 + i * 4) <= 0,
    a: core.io(9 + i * 4),
    b: core.io(10 + i * 4),
    t: core.io(11 + i * 4),
  }));
  const dv = totalDv(burns);
  const dry = m.tank !== undefined && dv > m.tank + 0.05;
  return { met: !dry && goals.every((g) => g.met), cost, hit: core.io(1), end: core.io(2), goals, dv, dry };
}

/** Burns have to be in order of time. */
export const ordered = (burns: Burn[]) => burns.every((q, i) => !i || q[0] >= burns[i - 1][0]);

export function planFlight(core: Core, m: FlightMission, burns: Burn[]): PlanResult {
  write(core, m, burns);
  return read(core, m, burns, core.x.plan(burns.length, m.span));
}
export function nudge(core: Core, m: FlightMission, burns: Burn[], free: number, tStep: number, vStep: number, rounds: number): Burn[] {
  write(core, m, burns);
  core.x.nudge(burns.length, free, m.span, tStep, vStep / 1000, rounds);
  const t = startTime(m);
  return clampBurns(m, burns.map((_, i) => [
    core.io(64 + i * 4) - t,
    core.io(65 + i * 4) * 1000,
    core.io(66 + i * 4) * 1000,
    core.io(67 + i * 4) * 1000,
  ]));
}

/**
 * The helper behind "tune it for me": looks round the sliders for a plan that meets the goal, a little at a time so the
 * page keeps moving. Yields the best plan so far; the last one yielded is the answer.
 */
export function* tune(core: Core, m: FlightMission, from: Burn[]): Generator<{ burns: Burn[]; result: PlanResult }> {
  let best = { burns: from, result: planFlight(core, m, from) };
  const consider = (burns: Burn[]) => {
    if (!ordered(burns)) return;
    const result = planFlight(core, m, burns);
    if (result.cost < best.result.cost || (result.met && !best.result.met)) best = { burns, result };
  };
  const wide = m.burns[0].fwd[1] - m.burns[0].fwd[0];
  const long = m.burns[0].t[1] - m.burns[0].t[0];
  // A plan that works but wastes speed teaches the wrong lesson: ease the burns down to what the star asks for.
  const thrift = function* () {
    for (let s = 0.2; s > 0.004 && best.result.met && best.result.dv > m.par; ) {
      const had = best.result.dv;
      for (const shift of [0, -0.02, 0.02, -0.06, 0.06, -0.15, 0.15])
        for (let i = 0; i < m.burns.length; i++) {
          const next = clampBurns(m, best.burns.map((q, k): Burn => (k === i ? [q[0] + shift * long, q[1] * (1 - s), q[2] * (1 - s), q[3] * (1 - s)] : q)));
          if (!ordered(next)) continue;
          const result = planFlight(core, m, next);
          if (result.met && result.dv < best.result.dv) best = { burns: next, result };
        }
      yield best;
      if (best.result.dv > had - 1e-6) s /= 2;
    }
  };
  const refine = function* (rounds: number) {
    for (let k = 0; k < rounds && !best.result.met; k++) {
      const s = 0.03 / 3 ** (k % 5);
      // Each burn by itself, then all together.
      for (let free = m.burns.length - 1; free >= 0 && !best.result.met; free--) {
        consider(nudge(core, m, best.burns, free, long * s, wide * s, m.span > 1e7 ? 2 : 8));
        yield best;
      }
    }
  };
  if (!best.result.met && best.result.cost < 0.05) yield* refine(6);
  if (best.result.met) {
    yield* thrift();
    yield best;
    return;
  }
  // Big burns: sweep time and strength. Small corrections start from nothing.
  if (wide > 60 || m.goals[0].kind === 'meet') {
    const [t0, t1] = m.burns[0].t;
    const [v0, v1] = m.burns[0].fwd;
    const g = m.goals[0];
    if (g.kind === 'orbit' && m.burns.length > 1) {
      // Two burns to a new round orbit: the first sets the far side, the second is made there.
      const t = from[0][0];
      let [lo, hi] = [v0, v1];
      for (let k = 0; k < 14; k++) {
        const mid = (lo + hi) / 2;
        const r = planFlight(core, m, [[t, mid, 0, 0]]);
        if (r.goals[0].b < (g.ap[0] + g.ap[1]) / 2) lo = mid;
        else hi = mid;
      }
      const d = m.burns[1];
      for (let i = 0; i < 36 && !best.result.met; i++) {
        for (let k = 1; k < 16; k++)
          consider([[t, lo, 0, 0], [d.t[0] + ((d.t[1] - d.t[0]) * i) / 36, d.fwd[0] + ((d.fwd[1] - d.fwd[0]) * k) / 16, 0, 0]]);
        yield best;
      }
    } else {
      const rest = from.slice(1);
      const sweep = function* (ta: number, tb: number, va: number, vb: number, nt: number, nv: number) {
        for (let i = 0; i < nt && !best.result.met; i++) {
          for (let k = 0; k <= nv; k++) {
            const t = ta + ((tb - ta) * (i + 0.5)) / nt;
            if (t >= t0 && t <= t1) consider([[t, Math.min(v1, Math.max(v0, va + ((vb - va) * k) / nv)), 0, 0], ...rest]);
          }
          yield best;
        }
      };
      yield* sweep(t0, t1, v0, v1, 40, 24);
      // Then closer round the best of those.
      for (let z = 1; z <= 3 && !best.result.met; z++) {
        const [t, v] = best.burns[0];
        const dt = ((t1 - t0) / 40) * 0.4 ** (z - 1);
        const dv = ((v1 - v0) / 24) * 0.3 ** (z - 1);
        yield* sweep(t - dt, t + dt, v - dv, v + dv, 7, 10);
      }
    }
  }
  yield* refine(30);
  yield* thrift();
  yield best;
}
/** The helper on the way: only the burns from `free` on can still be changed. The last plan given is its answer, met or not. */
export function* mend(core: Core, m: FlightMission, from: Burn[], free: number): Generator<{ burns: Burn[]; result: PlanResult }> {
  let best = { burns: from, result: planFlight(core, m, from) };
  if (free === 1 && m.burns.length === 3 && m.goals[0].kind === 'flyby') yield* intercept();
  /** On the way to a moon: the push that brings the craft past it, then the brake there. */
  function* intercept(): Generator<{ burns: Burn[]; result: PlanResult }> {
    // At the height the orbit is to begin from, or the brake could never make it.
    const [fly, stay] = m.goals as [GoalDef & { kind: 'flyby' }, GoalDef & { kind: 'orbit' }];
    const mid = (stay.pe[0] + stay.pe[1]) / 2;
    const pass: FlightMission = { ...m, goals: [fly] };
    const [push, brake] = [m.burns[1], m.burns[2]];
    const start = Math.max(push.t[0], from[0][0] + 60);
    const wide = push.fwd[1] - push.fwd[0];
    // Early pushes are the cheapest, but some misses can only be put right later on.
    for (let i = 0; i < 16; i++) {
      const t = start + (push.t[1] - start) * (i / 16) ** 2;
      const go = (v: number) => {
        const { goals } = planFlight(core, pass, [from[0], [t, v, 0, 0]]);
        return { v, off: Math.abs(goals[0].a - mid), t: goals[0].t };
      };
      // Which push comes nearest that height: a look all along the slider, then closer round the best two.
      const looks: ReturnType<typeof go>[] = [];
      for (let k = 0; k <= 80; k++) {
        looks.push(go(push.fwd[0] + (wide * k) / 80));
        if (k % 10 === 9) yield best;
      }
      const low = looks.filter((q, k) => q.off <= (looks[k - 1]?.off ?? Infinity) && q.off <= (looks[k + 1]?.off ?? Infinity)).sort((p, q) => p.off - q.off);
      for (let way of low.slice(0, 2)) {
        for (let h = wide / 160; h > 0.02; h /= 2)
          for (const side of [-1, 1]) {
            const q = go(Math.min(push.fwd[1], Math.max(push.fwd[0], way.v + side * h)));
            if (q.off < way.off) way = q;
          }
        yield best;
        if (way.off > (stay.pe[1] - stay.pe[0]) * 1.5) continue;
        // Slow down where it comes nearest: as hard as the goal asks for, and no harder than the tanks allow.
        const stop = (v: number) => {
          const burns: Burn[] = [from[0], [t, way.v, 0, 0], [way.t - startTime(m), v, 0, 0]];
          const result = planFlight(core, m, burns);
          if (result.cost < best.result.cost || result.met) best = { burns, result };
          return result;
        };
        const notch = (brake.fwd[1] - brake.fwd[0]) / 60;
        for (let k = 60; k >= 0 && !best.result.met; k--) {
          const v = brake.fwd[0] + notch * k;
          const r = stop(v);
          if (r.cost === 0 && r.dry) {
            for (let j = 1; j < 10 && !best.result.met; j++) stop(v + (notch * j) / 10);
            break;
          }
          if (k % 10 === 0) yield best;
        }
        yield best;
        if (best.result.met) return;
      }
    }
  }
  const d = m.burns[free];
  const [long, wide] = [d.t[1] - d.t[0], d.fwd[1] - d.fwd[0]];
  for (let k = 0; k < 40 && !best.result.met; k++) {
    const s = 0.06 / 3 ** (k % 5);
    // The burn at hand, and where there is one more after it that one too, in turn.
    const next = nudge(core, m, best.burns, Math.min(m.burns.length - 1, free + (k >> 2) % 2), long * s, wide * s, m.span > 1e7 ? 1 : 4);
    // What has been burnt stays burnt, even where it is off the sliders.
    const burns = next.map((b, i) => (i < free ? from[i] : b));
    const result = planFlight(core, m, burns);
    if (result.cost < best.result.cost || result.met) best = { burns, result };
    yield best;
  }
  yield best;
}
const clamp = (v: number, [a, b]: readonly [number, number, ...number[]] | [number, number]) => Math.min(b, Math.max(a, v));
export function clampBurns(m: FlightMission, burns: Burn[]): Burn[] {
  return burns.map((q, i) => {
    const d = m.burns[i];
    return [clamp(q[0], d.t), clamp(q[1], d.fwd), clamp(q[2], d.up ?? [0, 0]), clamp(q[3], d.out ?? [0, 0])];
  });
}
export const blankBurns = (m: FlightMission): Burn[] => m.burns.map((d) => [d.t[2], 0, 0, 0]);

export function openLanding(core: Core, m: LandingMission) {
  const t = startTime(m);
  core.x.clear_craft();
  core.x.set_time(t);
  core.x.start_landing(BODY[m.body], t, m.lat, m.lon, m.back, m.alt, m.heading, m.speed, m.sink);
  if (m.fuel !== undefined) core.x.set_fuel(m.fuel);
  const f = m.faults;
  if (f) core.x.set_faults(...(f.push ?? ([0, 0, 0] as const)), f.agile ?? 1);
}
/** The smallest move of a burn's sliders: seconds for its time, m/s for a push. */
export function stepOf(d: BurnDef, k: number): number {
  if (d.step) return d.step[k ? 1 : 0];
  const [lo, hi] = k === 0 ? d.t : (k === 1 ? d.fwd : k === 2 ? d.up : d.out) ?? [0, 0];
  const wide = hi - lo;
  if (k === 0) return wide > 5 * 86400 ? 3600 : wide > 6 * 3600 ? 60 : 10;
  return wide >= 1000 ? 1 : wide >= 150 ? 0.5 : 0.1;
}

export interface Score {
  done: boolean;
  /** The task, the fuel or the aim, and doing it without help or softly. */
  stars: [boolean, boolean, boolean];
}
/** `clean`: every engine cut was on time. A late one burns fuel the plan did not ask for. */
export function scoreFlight(m: FlightMission, r: PlanResult, helped: boolean, clean = true): Score {
  return { done: r.met, stars: [r.met, r.met && clean && r.dv <= m.par, r.met && !helped] };
}
export function scoreLanding(m: LandingMission, core: Core, helped: boolean): Score {
  const ok = core.craft(22) === 1 && !(m.faults?.pad && core.craft(27) > m.ring);
  return { done: ok, stars: [ok, ok && core.craft(27) <= m.ring, ok && !helped && core.craft(23) <= 1.8] };
}

// ---- Cutting the engine by hand ----------------------------------------------------------------------------------

export interface BurnPace {
  /** Seconds to the planned speed. */
  len: number;
  /** Above 1 the push builds up: a big burn empties the tanks, and a lighter craft gains speed faster. */
  ease: number;
  /** A braking burn: the gauge runs the other way. */
  back: boolean;
}
/** How a burn plays: a nudge is a quick tap, leaving a world a long push that builds. The first mission takes it slowly. */
export function burnPace(b: Burn, first: boolean, rules?: BurnRules): BurnPace {
  const q = plainPace(b, first);
  return rules ? { ...q, len: q.len / rules.pace } : q;
}
/** Where the gauge stands `s` seconds after ignition. A rough engine surges and sags on the way, in a rhythm of its own. */
export function gaugeAt(s: number, pace: BurnPace, rough: boolean, beat: number): number {
  const x = (s / pace.len) ** pace.ease;
  return Math.min(GAUGE_END, Math.max(0, rough ? x + (0.035 * (Math.sin(s * 7 + beat) - Math.sin(beat)) + 0.03 * (Math.sin(s * 11.3 + beat * 2.1) - Math.sin(beat * 2.1))) * Math.min(1, s) : x));
}
function plainPace(b: Burn, first: boolean): BurnPace {
  const dv = Math.hypot(b[1], b[2], b[3]);
  const back = b[1] < -0.7 * dv;
  if (first) return { len: 3.6, ease: 1, back };
  if (dv < 60) return { len: 2.1, ease: 1, back };
  return dv > 1000 ? { len: 3.6, ease: 1.6, back } : { len: 2.6, ease: 1, back };
}

/**
 * A burn as the player sees it: the gauge runs from 0 past 1, where the planned speed is reached, to GAUGE_END, where the
 * engine stops by itself. It rushes to 90%, eases round the aim, and runs away again when it is missed.
 */
export const GAUGE_END = 1.5;
/** Either side of 1 that counts as exact. The helper's plans are more patient. */
export const cutZone = (helped: boolean, rules?: BurnRules) => rules?.zone ?? (helped ? 0.15 : 0.08);
/** Share of the planned speed given when the gauge stands at x. */
export const burnt = (x: number, fine = 1) => (x < 0.6 ? (x / 0.6) * (1 - 0.1 * fine) : 1 + fine * ((x - 1) * 0.25 + Math.max(0, x - 1.15)));
/** How far off the plan a cut at x leaves the burn: 0 is exact, 0.03 is 3% too much. */
export const cutError = (x: number, helped: boolean, rules?: BurnRules) => (Math.abs(x - 1) <= cutZone(helped, rules) ? 0 : burnt(Math.min(x, GAUGE_END), rules?.fine) - 1);
export const cutBurn = (b: Burn, error: number): Burn => [b[0], b[1] * (1 + error), b[2] * (1 + error), b[3] * (1 + error)];
