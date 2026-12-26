/**
 * The voyage: thirty stages, each made new from a number. A maker sets up a kind of journey with a world, a date and an
 * orbit it draws by lot, works out burns that do it, flies them in the core, and only then writes down the goals round
 * what was reached. So every mission here can be flown, and the plan that does it is known.
 */
import { dice, FAMILIES, isLanding, NO_PERKS, SPAN, STAGES, type Dice, type Perks, type Run } from './run';
import { BODY, fromDate, toDate, type BodyId, type Core, type PatchId } from './core';
import type { BurnDef, Family, Faults, FlightMission, GoalDef, LandingMission, Mission, Twist } from './missions';
import { cutBurn, mend, nudge, openFlight, openLanding, planFlight, startTime, stepOf, totalDv, type Burn, type PlanResult } from './sim';

// ---- How hard ----------------------------------------------------------------------------------------------------

export interface Rules {
  /** 0 at the first stage, 1 at the last. */
  level: number;
  twists: number;
  /** Half the width of a goal, as a share of the change asked for. */
  slack: number;
  /** Half the width of an exact cut. */
  zone: number;
  /** Fuel beyond the need: flights and landings, when it is short. */
  spare: number;
  spareLanding: number;
  ring: number;
}
export function rulesAt(stage: number): Rules {
  const s = Math.min(STAGES, Math.max(1, stage));
  const k = (s - 1) / (STAGES - 1);
  const mix = (a: number, b: number) => a + (b - a) * k;
  return {
    level: k, twists: s < 4 ? 0 : s < 10 ? 1 : s < 20 ? 2 : s < STAGES ? 3 : 4,
    slack: mix(0.11, 0.045), zone: mix(0.1, 0.05), spare: mix(0.4, 0.07), spareLanding: mix(1.7, 0.42), ring: Math.round(mix(60, 22)),
  };
}

function twistsFor(d: Dice, family: Family, count: number, burns: number): Twist[] {
  const engine: Twist[] = ['fast', 'rough', 'dark'];
  const pool: Twist[] = isLanding(family) ? ['tank', 'push', 'slow', 'blind', 'move', 'alone', 'pad'] : ['tank', ...engine, ...(family === 'moonorbit' ? [] : (['alone'] as Twist[])), ...(burns > 1 ? (['leak', 'leak'] as Twist[]) : [])];
  const out: Twist[] = [];
  while (out.length < count && pool.length) {
    const t = pool.splice(Math.floor(d() * pool.length), 1)[0];
    if (out.includes(t)) continue;
    // Feeling for the end of a push that surges in the dark is luck, not skill.
    if ((t === 'dark' && out.includes('rough')) || (t === 'rough' && out.includes('dark'))) continue;
    out.push(t);
  }
  return out;
}

// ---- Flights -----------------------------------------------------------------------------------------------------

interface Made {
  m: FlightMission;
  answer: Burn[];
  /** Burns whose sliders must have room round the answer; a coarse first burn may lean on the next. */
  firm: number[];
  /** Make up for a first burn that went wrong, where running downhill would take too long. */
  mend?(spilt: Burn[]): Burn[] | null;
}
const DAY = 86400;
const YEAR = 365.25 * DAY;
/** Between 2027 and 2045. */
const someDay = (d: Dice) => Math.round((27 + d() * 18) * YEAR);
const iso = (t: number) => new Date(toDate(t)).toISOString();
/** Two figures, so that a goal can be said aloud. */
const tidy = (v: number, figures = 2) => {
  if (!v) return 0;
  const p = 10 ** (Math.floor(Math.log10(Math.abs(v))) - figures + 1);
  return Math.round(v / p) * p;
};
const ceil = (v: number) => {
  const p = 10 ** Math.floor(Math.log10(Math.max(v, 1)) - 0.3);
  return Math.ceil(v / p) * p;
};
const MOONS: Partial<Record<BodyId, readonly BodyId[]>> = { earth: ['moon'], jupiter: ['io', 'europa', 'ganymede', 'callisto'], saturn: ['titan'], neptune: ['triton'] };
/** Worlds with room to fly round, near ones first. */
const ROUND: readonly BodyId[] = ['earth', 'moon', 'mars', 'venus', 'mercury', 'jupiter', 'saturn', 'titan', 'ganymede', 'callisto', 'io', 'europa', 'triton', 'uranus', 'neptune', 'pluto'];
const LOWEST: Partial<Record<BodyId, number>> = { earth: 200, venus: 250, mars: 200, titan: 900 };
/** Where the air takes hold, km. */
const AIR: Partial<Record<BodyId, [number, number]>> = { earth: [40, 80], mars: [20, 60], venus: [80, 130], titan: [250, 450] };

class Maker {
  constructor(private readonly core: Core, private readonly d: Dice, private readonly q: Rules, private readonly stage: number) {}

  private world(list: readonly BodyId[] = ROUND): BodyId {
    // The familiar ones to begin with, all of them later.
    return this.d.pick(list.slice(0, Math.max(3, Math.ceil(list.length * (0.2 + this.q.level * 1.3)))));
  }
  private r(b: BodyId) {
    return this.core.x.body_radius(BODY[b]);
  }
  private gm(b: BodyId) {
    return this.core.x.body_gm(BODY[b]);
  }
  private low(b: BodyId) {
    const r = this.r(b);
    return tidy(Math.max((LOWEST[b] ?? 0) * this.d.in(1, 1.8), r * this.d.in(0.06, 0.2)));
  }
  /** Speed at distance r on an orbit of half-length a. */
  private speed(b: BodyId, r: number, a: number) {
    return Math.sqrt(this.gm(b) * (2 / r - 1 / a)) * 1000;
  }
  private turn(b: BodyId, a: number) {
    return 2 * Math.PI * Math.sqrt(a ** 3 / this.gm(b));
  }
  private base(b: BodyId, high: number, date = someDay(this.d)) {
    const worlds: BodyId[] = b === 'earth' ? ['earth', 'moon'] : b === 'moon' ? ['moon', 'earth'] : [b];
    return { id: 'voyage', kind: 'flight' as const, chapter: 'planets' as const, date: iso(date), body: b, worlds, frame: b, eye: (this.r(b) + high) * 3.2, tilt: this.d.in(0.6, 0.85), par: 0 };
  }
  private orbit(pe: number, ap: number, angle: number) {
    return { kind: 'orbit' as const, pe, ap, inc: Math.round(this.d.in(3, 75)), node: Math.round(this.d.in(0, 360)), angle };
  }
  private goal(body: BodyId, pe: number, ap: number, change: number): GoalDef {
    const w = Math.max(change * this.q.slack, 4);
    const at = (v: number): [number, number] => [Math.max(tidy(v * 0.3), tidy(v - w, 3)), tidy(v + w, 3)];
    return { kind: 'orbit', body, pe: at(pe), ap: at(ap) };
  }
  private push(dv: number): [number, number] {
    const most = ceil(Math.abs(dv) * this.d.in(1.5, 2));
    return dv < 0 ? [-most, 0] : [0, most];
  }

  /** One burn on a round orbit: the far side goes up. */
  raise(): Made {
    const b = this.world();
    const [r, a0] = [this.r(b), this.low(b)];
    const a1 = tidy(a0 + r * this.d.in(0.12, 0.8));
    const dv = this.speed(b, r + a0, r + (a0 + a1) / 2) - this.speed(b, r + a0, r + a0);
    const P = this.turn(b, r + a0);
    const m: FlightMission = {
      ...this.base(b, a1), start: this.orbit(a0, a0, 0), goals: [this.goal(b, a0, a1, a1 - a0)],
      burns: [{ t: [0, ceil(P), Math.round(P / 60) * 10], fwd: this.push(dv) }], span: P * 3,
    };
    return { m, answer: [[Math.round(P / 60) * 10, dv, 0, 0]], firm: [0] };
  }
  /** Down into the air. */
  brake(): Made {
    const b = this.world(['earth', 'mars', 'venus', 'titan']);
    const r = this.r(b);
    const a0 = tidy(this.low(b) * this.d.in(1, 2.2));
    const air = AIR[b]!;
    const mid = (air[0] + air[1]) / 2;
    const half = ((air[1] - air[0]) / 2) * (1 - 0.6 * this.q.level);
    const dv = this.speed(b, r + a0, r + (a0 + mid) / 2) - this.speed(b, r + a0, r + a0);
    const P = this.turn(b, r + a0);
    const m: FlightMission = {
      ...this.base(b, a0), start: this.orbit(a0, a0, 0),
      goals: [{ kind: 'orbit', body: b, pe: [Math.round(mid - half), Math.round(mid + half)], ap: [tidy(a0 * 0.93, 3), tidy(a0 * 1.07, 3)] }],
      burns: [{ t: [0, ceil(P), Math.round(P / 60) * 10], fwd: [this.push(dv)[0], ceil(-dv * 0.4)] }], span: P * 1.4,
    };
    return { m, answer: [[Math.round(P / 60) * 10, dv, 0, 0]], firm: [0] };
  }
  /** A long orbit with one end to move: the burn has to be made at the other end. */
  apsis(): Made {
    const b = this.world();
    const r = this.r(b);
    const pe = this.low(b);
    const ap = tidy(pe + r * this.d.in(0.4, 1.1));
    const top = this.d() < 0.55; // burn at the top to lift the bottom, or at the bottom to change the top
    const to = top ? tidy(this.d.in(pe + (ap - pe) * 0.4, ap * 0.95)) : tidy(this.d() < 0.5 ? this.d.in(pe + (ap - pe) * 0.2, ap * 0.7) : ap + r * this.d.in(0.2, 0.7));
    const at = r + (top ? ap : pe);
    const dv = this.speed(b, at, r + ((top ? ap : pe) + to) / 2) - this.speed(b, at, r + (pe + ap) / 2);
    const P = this.turn(b, r + (pe + ap) / 2);
    // Start on the way to that end, so that it is reached some way along the slider.
    const wait = this.d.in(0.25, 0.7);
    const t = this.when(pe, ap, r, top ? 0.5 : 1, wait);
    const m: FlightMission = {
      ...this.base(b, Math.max(ap, to)), start: this.orbit(pe, ap, t.angle),
      goals: [top ? this.goal(b, to, ap, Math.abs(to - pe)) : this.goal(b, pe, to, Math.abs(to - ap))],
      burns: [{ t: [0, ceil(P * 1.1), Math.round((P * 0.12) / 10) * 10], fwd: dv < 0 ? [this.push(dv)[0], ceil(-dv * 0.5)] : [-ceil(dv * 0.5), this.push(dv)[1]] }], span: P * 3.5,
    };
    return { m, answer: [[wait * P, dv, 0, 0]], firm: [0] };
  }
  /** Degrees past the lowest point from which it takes `wait` turns to come to `turn` (0.5 the top, 1 the bottom). */
  private when(pe: number, ap: number, r: number, turn: number, wait: number) {
    const e = (ap - pe) / (ap + pe + 2 * r);
    const M = 2 * Math.PI * (turn - wait);
    let E = M;
    for (let i = 0; i < 20; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    return { angle: (Math.atan2(Math.sqrt(1 - e * e) * Math.sin(E), Math.cos(E) - e) * 180) / Math.PI };
  }
  /** From one round orbit to another in two burns, up or down. */
  round(): Made {
    const b = this.world();
    const r = this.r(b);
    let [a0, a1] = [this.low(b), 0];
    a1 = tidy(a0 + r * this.d.in(0.12, 0.35 + this.q.level * 1.4));
    if (this.d() < 0.35) [a0, a1] = [a1, a0];
    return this.pair(b, a0, a0, a1, a1, 0);
  }
  /** Both ends of a long orbit. */
  shape(): Made {
    const b = this.world();
    const r = this.r(b);
    const pe = this.low(b);
    const ap = tidy(pe + r * this.d.in(0.3, 0.9));
    const ap1 = tidy(ap + r * this.d.in(0.3, 1.2));
    return this.pair(b, pe, ap, tidy(this.d.in(pe + (ap - pe) * 0.5, ap)), ap1, this.d.in(0.2, 0.6));
  }
  private pair(b: BodyId, pe: number, ap: number, pe1: number, ap1: number, wait: number): Made {
    const r = this.r(b);
    const flat = pe === ap;
    const P = this.turn(b, r + (pe + ap) / 2);
    const mid = r + (pe + ap1) / 2;
    const one = this.speed(b, r + pe, mid) - this.speed(b, r + pe, r + (pe + ap) / 2);
    const two = this.speed(b, r + ap1, r + (pe1 + ap1) / 2) - this.speed(b, r + ap1, mid);
    const t1 = flat ? Math.round((P * this.d.in(0.1, 0.3)) / 10) * 10 : wait * P;
    const half = this.turn(b, mid) / 2;
    const change = Math.max(Math.abs(ap1 - ap), Math.abs(pe1 - pe));
    const m: FlightMission = {
      ...this.base(b, Math.max(ap, ap1)), start: this.orbit(pe, ap, flat ? 0 : this.when(pe, ap, r, 1, wait).angle), goals: [this.goal(b, pe1, ap1, change)],
      burns: [
        { t: [0, ceil(P), Math.round((P * 0.1) / 10) * 10], fwd: this.push(one) },
        { t: [Math.floor((half * 0.5) / 60) * 60, ceil(P + half * 1.4), Math.round((P * 0.1 + half * 1.3) / 60) * 60], fwd: this.push(two) },
      ],
      span: P + half * 1.4 + this.turn(b, r + (pe1 + ap1) / 2) * 1.2,
    };
    return { m, answer: [[t1, one, 0, 0], [t1 + half, two, 0, 0]], firm: [0, 1] };
  }
  /** Swing the plane of the orbit: only where it crosses the equator does a push up or down do just that. */
  tilt(): Made {
    const b = this.world();
    const r = this.r(b);
    const a = this.low(b);
    const by = this.d.in(3, 9) * (this.d() < 0.5 ? 1 : -1);
    const inc = Math.round(this.d.in(14, 70));
    const to = Math.round(inc + by);
    const di = ((to - inc) * Math.PI) / 180;
    const v = this.speed(b, r + a, r + a);
    const P = this.turn(b, r + a);
    const wait = this.d.in(0.15, 0.4); // to the rising crossing; the falling one is half a turn later
    const [fwd, up] = [v * (Math.cos(di) - 1), v * Math.sin(di)];
    const w = Math.max(0.25, Math.abs(by) * this.q.slack);
    const most = ceil(Math.abs(up) * 1.6);
    const m: FlightMission = {
      ...this.base(b, a), start: { ...this.orbit(a, a, 360 - wait * 360), inc },
      goals: [{ kind: 'tilt', body: b, inc: [Math.round((to - w) * 100) / 100, Math.round((to + w) * 100) / 100] }, this.goal(b, a, a, Math.max(r * 0.35, a))],
      burns: [{ t: [0, ceil(P), Math.round((P * 0.05) / 10) * 10], fwd: [-ceil(most * 0.4), ceil(most * 0.4)], up: [-most, most] }], span: P * 2,
    };
    return { m, answer: [[wait * P, fwd, up, 0]], firm: [0] };
  }
  /** Meet another craft, above or below. */
  meet(): Made {
    const b = this.world();
    const r = this.r(b);
    const above = this.d() < 0.65;
    const a0 = tidy(this.low(b) * (above ? 1 : 1.5));
    const a1 = tidy(above ? a0 + r * this.d.in(0.015, 0.06) : a0 - r * this.d.in(0.015, 0.04));
    const [r0, r1] = [r + a0, r + a1];
    const [n0, n1] = [2 * Math.PI / this.turn(b, r0), 2 * Math.PI / this.turn(b, r1)];
    const P = 2 * Math.PI / n0;
    const half = this.turn(b, (r0 + r1) / 2) / 2;
    const t = P * this.d.in(0.4, 1.4);
    // When we get there, half a turn on, the other has to be there too.
    const ahead = ((Math.PI - n1 * half + (n0 - n1) * t) * 180) / Math.PI;
    const dv = this.speed(b, r0, (r0 + r1) / 2) - this.speed(b, r0, r0);
    const most = this.push(dv);
    const m: FlightMission = {
      ...this.base(b, Math.max(a0, a1)), start: this.orbit(a0, a0, 0), target: { alt: a1, ahead: Math.round(ahead * 100) / 100 },
      goals: [{ kind: 'meet', within: Math.round((12 - 8 * this.q.level) * Math.max(1, r / 6400)) }],
      burns: [{ t: [0, ceil(P * 1.8), Math.round((P * 0.15) / 10) * 10], fwd: most }], span: P * 1.8 + half * 1.6,
    };
    return { m, answer: [[t, dv, 0, 0]], firm: [0] };
  }
  /** From low over a planet to one of its moons. */
  private toMoon(bend: number) {
    const b = this.d.pick((['earth', 'jupiter', 'saturn', 'neptune'] as BodyId[]).slice(0, this.stage < 9 ? 2 : 4));
    const moon = this.d.pick(MOONS[b]!);
    const x = this.core.x;
    const r = this.r(b);
    const alt = tidy(b === 'earth' ? this.d.in(200, 1500) : r * this.d.in(0.15, 0.9));
    const t0 = someDay(this.d);
    x.set_time(t0);
    const c = this.core;
    const away = Math.hypot(...[0, 1, 2].map((i) => c.world(BODY[moon], i) - c.world(BODY[b], i)));
    const a = (r + alt + away) / 2;
    const trip = this.turn(b, a) / 2;
    const P = this.turn(b, r + alt);
    const wait = this.d.in(0.25, 0.6);
    const dv = this.speed(b, r + alt, a) - this.speed(b, r + alt, r + alt);
    const R = this.r(moon);
    const near = tidy(R * this.d.in(0.15, 0.5));
    const wide = R * (0.5 - 0.36 * this.q.level) * bend;
    const m: FlightMission = {
      ...this.base(b, 0, t0), worlds: [b, moon], start: { kind: 'towards', alt, target: moon, arrive: iso(t0 + wait * P + trip), angle: -wait * 360 },
      goals: [{ kind: 'flyby', body: moon, height: [Math.max(20, tidy(near - wide * 0.4)), tidy(near + wide)] }],
      burns: [{ t: [0, ceil(P * 1.05), Math.round((P * 0.12) / 10) * 10], fwd: [0, ceil(dv * 1.12)] }], span: trip * 1.5, eye: away * 2.3, tilt: 1,
    };
    return { m, moon, near, trip, start: [wait * P, dv, 0, 0] as Burn };
  }
  moonshot(): Made | null {
    const { m, start } = this.toMoon(3);
    const burns = this.refine(m, [start], 0, 240, 6);
    return burns && { m, answer: burns, firm: [0] };
  }
  /** To a moon, and stay there. */
  moonorbit(): Made | null {
    const q = this.toMoon(1.2);
    const near = this.refine(q.m, [q.start], 0, 240, 6);
    if (!near) return null;
    const c = this.core;
    // The first burn has to sit on its notches before the brake is worked out from it, with the moon in reach a notch to either side.
    const pass: GoalDef = { kind: 'flyby', body: q.moon, height: [0, tidy(this.r(q.moon) * 1.5)] };
    const trial: FlightMission = { ...q.m, goals: [pass] };
    let one: Burn[] | null = null;
    for (const step of [[10, 1], [5, 0.5], [2, 0.2], [1, 0.1]] as [number, number][]) {
      trial.burns[0].step = step;
      const b = notch(trial.burns[0], near[0]);
      const fine = ([[0, 0], [step[0], 0], [-step[0], 0], [0, step[1]], [0, -step[1]]] as const).every(([t, v]) => planFlight(c, trial, [[b[0] + t, b[1] + v, 0, 0]]).met);
      if (fine) { one = [b]; break; }
    }
    if (!one) return null;
    const there = planFlight(c, q.m, one).goals[0];
    c.x.craft_at(there.t);
    if (c.craft(6) !== BODY[q.moon]) return null;
    const R = this.r(q.moon);
    const [h, v] = [c.craft(18), c.craft(30) * 1000];
    const ap = tidy(h + R * this.d.in(0.3, 1.2));
    const brake = this.speed(q.moon, R + h, R + (h + ap) / 2) - v;
    const t = there.t - startTime(q.m);
    const P = this.turn(q.moon, R + (h + ap) / 2);
    const room = P * 0.8;
    const most = ceil(Math.max(150, Math.abs(one[0][1]) * 0.06));
    const m: FlightMission = {
      ...q.m, goals: [pass, this.goal(q.moon, h, ap, Math.max(ap - h, R * 0.5) * 1.8)],
      // A push on the way, to mend the first with.
      burns: [q.m.burns[0], { t: [600, Math.floor((t * 0.85) / 600) * 600, Math.round((t * 0.3) / 600) * 600], fwd: [-most, most], step: [60, 0.1] }, { t: [Math.floor((t - room) / 600) * 600, Math.ceil((t + room) / 600) * 600, Math.round((t - room * 0.6) / 600) * 600], fwd: this.push(brake) }],
      span: t + P * 2.6,
    };
    return { m, answer: [one[0], [m.burns[1].t[2], 0, 0, 0], [t, brake, 0, 0]], firm: [2] };
  }
  /** Falling past a world: brake at the closest point and stay. */
  capture(): Made {
    const b = this.world(['moon', 'mars', 'earth', 'venus', 'jupiter', 'saturn', 'titan', 'ganymede', 'mercury', 'uranus', 'neptune', 'triton']);
    const [r, gm] = [this.r(b), this.gm(b)];
    const h = this.low(b);
    const rp = r + h;
    const esc = Math.sqrt((2 * gm) / rp);
    const vinf = esc * this.d.in(0.3, 0.55);
    const a = gm / vinf ** 2;
    const e = 1 + rp / a;
    const far = Math.min(rp * this.d.in(7, 11), this.core.x.body_soi(BODY[b]) * 0.7);
    const H = Math.acosh((1 + far / a) / e);
    const n = Math.sqrt(gm / a ** 3);
    const wait = (e * Math.sinh(H) - H) / n;
    // In the plane of the pass, before the closest point; then turned any way at all.
    const [X, Y] = [a * (e - Math.cosh(H)), -a * Math.sqrt(e * e - 1) * Math.sinh(H)];
    const k = (n * a) / (e * Math.cosh(H) - 1);
    const [VX, VY] = [k * Math.sinh(H), k * Math.sqrt(e * e - 1) * Math.cosh(H)];
    const [p, q] = this.axes();
    const place = (x: number, y: number) => p.map((v, i) => v * x + q[i] * y) as [number, number, number];
    const ap = tidy(h + r * this.d.in(0.8, 3.5));
    const vp = Math.sqrt(vinf ** 2 + esc ** 2) * 1000;
    const dv = this.speed(b, rp, r + (h + ap) / 2) - vp;
    const P = this.turn(b, r + (h + ap) / 2);
    const m: FlightMission = {
      ...this.base(b, ap), start: { kind: 'state', r: place(X, Y), v: place(VX, VY) }, goals: [this.goal(b, h, ap, (ap - h) * 1.3)],
      burns: [{ t: [0, ceil(wait * 1.6), Math.round((wait * 0.4) / 60) * 60], fwd: this.push(dv) }], span: wait * 1.6 + P * 1.6,
    };
    m.eye = Math.max(m.eye, r * 8.5);
    return { m, answer: [[wait, dv, 0, 0]], firm: [0] };
  }
  private axes() {
    const z = this.d.in(-0.6, 0.6);
    const [f, g] = [this.d.in(0, 2 * Math.PI), this.d.in(0, 2 * Math.PI)];
    const s = Math.sqrt(1 - z * z);
    const p = [s * Math.cos(f), s * Math.sin(f), z];
    const u = [-Math.sin(f), Math.cos(f), 0];
    const w = [-z * Math.cos(f), -z * Math.sin(f), s];
    return [p, u.map((v, i) => v * Math.cos(g) * 0.35 + w[i] * Math.sin(g) * 0.35 + v)].map((v) => {
      const l = Math.hypot(...v);
      return v.map((c) => c / l);
    });
  }
  /** Between planets: leave on time, and put the rest right on the way. */
  transfer(): Made | null {
    const x = this.core.x;
    const [from, to, year] = this.d.pick([
      ['earth', 'mars', 2.14], ['earth', 'venus', 1.6], ['mars', 'earth', 2.14], ['venus', 'earth', 1.6], ['earth', 'jupiter', 1.09], ['mars', 'jupiter', 2.24], ['earth', 'saturn', 1.04],
    ] as [BodyId, BodyId, number][]);
    const gmS = x.body_gm(BODY.sun);
    x.set_time(0);
    const far = (b: BodyId) => Math.hypot(this.core.world(BODY[b], 0), this.core.world(BODY[b], 1), this.core.world(BODY[b], 2));
    const trip = Math.PI * Math.sqrt(((far(from) + far(to)) / 2) ** 3 / gmS);
    const alt = this.low(from);
    // The best day to leave in one round of the two planets.
    const first = someDay(this.d);
    let best = { dv: Infinity, t: 0, len: 0 };
    for (let i = 0; i < 40; i++)
      for (const f of [0.7, 0.8, 0.9, 1.08, 1.2]) {
        const t = first + (i / 40) * year * YEAR;
        const v = x.start_departure(BODY[from], t, alt, BODY[to], t + trip * f, 0);
        if (v > 0 && v < best.dv) best = { dv: v, t: Math.round(t), len: Math.round((trip * f) / DAY) * DAY };
      }
    if (!Number.isFinite(best.dv)) return null;
    const dv = best.dv * 1000;
    const P = this.turn(from, this.r(from) + alt);
    const turn = Math.round(this.d.in(110, 230));
    const R = this.r(to);
    const m: FlightMission = {
      ...this.base(from, 0, best.t), worlds: from === 'earth' ? ['earth', to, 'moon'] : [from, to], frame: 'sun', eye: Math.max(far(from), far(to)) * 2.7, tilt: 1.1,
      start: { kind: 'departure', alt, target: to, arrive: iso(best.t + best.len), angle: -turn },
      goals: [{ kind: 'flyby', body: to, height: [tidy(R * 0.06), tidy(R * (20 - 13 * this.q.level))] }],
      burns: [
        { t: [0, ceil(P * 1.1), Math.round((P * 0.25) / 10) * 10], fwd: [0, ceil(dv * 1.15)] },
        { t: [Math.round(best.len * 0.07 / DAY) * DAY, Math.round(best.len * 0.7 / DAY) * DAY, Math.round(best.len * 0.2 / DAY) * DAY], fwd: [-400, 400], up: [-400, 400], out: [-400, 400] },
      ],
      span: best.len * 1.15,
    };
    const start: Burn[] = [[(turn / 360) * P, dv, 0, 0], [best.len * 0.3, 0, 0, 0]];
    const burns = this.home(m, start, 1, to, best.t + best.len);
    return burns && { m, answer: burns, firm: [], mend: (q) => this.home(m, q, 1, to, best.t + best.len) };
  }
  /** Months from anywhere, a little off course. */
  aim(): Made | null {
    const x = this.core.x;
    const [from, to, years] = this.d.pick([
      ['earth', 'mars', 0.7], ['earth', 'venus', 0.4], ['earth', 'jupiter', 2.3], ['earth', 'saturn', 4.5], ['jupiter', 'saturn', 2.6], ['jupiter', 'uranus', 4.8], ['uranus', 'neptune', 3.6], ['earth', 'pluto', 9.4],
    ] as [BodyId, BodyId, number][]);
    const t0 = someDay(this.d) - years * YEAR * 0.5;
    const len = years * YEAR * this.d.in(0.9, 1.15);
    const left = len * this.d.in(0.25, 0.45);
    const t = Math.round(t0 + len - left);
    x.clear_craft();
    if (!x.start_cruise(BODY[from], t0, BODY[to], t0 + len, t)) return null;
    x.craft_at(t);
    const c = this.core;
    if (c.craft(6) !== BODY.sun) return null;
    const off = this.d.in(1.5, 4.5);
    const v = [3, 4, 5].map((i) => c.craft(i) + (this.d() < 0.5 ? -1 : 1) * this.d.in(0.4, 1) * off * 1e-3) as [number, number, number];
    const R = this.r(to);
    const near = R * this.d.in(1, 4);
    const wide = R * (2.4 - 1.7 * this.q.level);
    const worlds: BodyId[] = to === 'pluto' ? ['pluto', 'charon'] : [to];
    const m: FlightMission = {
      ...this.base('sun', 0, t), worlds, frame: to, eye: (near + wide + R) * 9, tilt: 0.7, start: { kind: 'state', r: [7, 8, 9].map((i) => c.craft(i)) as [number, number, number], v },
      goals: [{ kind: 'flyby', body: to, height: [tidy(near), tidy(near + wide)] }],
      burns: [{ t: [0, Math.floor((left * 0.3) / DAY) * DAY, Math.round((left * 0.05) / 3600) * 3600], fwd: [-400, 400], up: [-400, 400], out: [-400, 400] }], span: left * 1.4,
    };
    const burns = this.home(m, [[m.burns[0].t[2], 0, 0, 0]], 0, to, t0 + len);
    if (!burns) return null;
    const most = ceil(Math.max(...burns[0].slice(1).map(Math.abs)) * 1.5);
    Object.assign(m.burns[0], { fwd: [-most, most], up: [-most, most], out: [-most, most] });
    return { m, answer: burns, firm: [0] };
  }

  /**
   * Turn burn `i` so that the craft goes by `to` at the wanted height. A few Newton steps on where its way in points: the
   * miss is measured far out, before the world bends the path, and aimed where the bend brings it to that height.
   */
  home(m: FlightMission, from: Burn[], i: number, to: BodyId, at: number): Burn[] | null {
    const it = this.homing(m, from, i, to, at);
    for (;;) {
      const n = it.next();
      if (n.done) return n.value;
    }
  }
  /** The same a step at a time. */
  *homing(m: FlightMission, from: Burn[], i: number, to: BodyId, at: number): Generator<void, Burn[] | null> {
    const c = this.core;
    const b = BODY[to];
    const [lo, hi] = (m.goals[0] as { height: [number, number] }).height;
    const mid = this.r(to) + lo + (hi - lo) * 0.42;
    const dot = (p: number[], q: number[]) => p.reduce((s, v, k) => s + v * q[k], 0);
    openFlight(c, m);
    const spot = (t: number) => {
      c.x.set_time(t);
      c.x.craft_at(t);
      return [0, 1, 2].map((k) => c.craft(k) - c.world(b, k));
    };
    let result = planFlight(c, m, from);
    const pace = (t: number) => {
      const [p, q] = [spot(t - 1800), spot(t + 1800)];
      return q.map((v, k) => (v - p[k]) / 3600);
    };
    const left = at - startTime(m) - from[i][0];
    const rough = Math.hypot(...pace(at - left * 0.3));
    const eye = at - Math.min(left * 0.3, Math.max(2 * DAY, (c.x.body_soi(b) * 0.8) / rough));
    /** The straight line of the way in passes the world here. */
    const pass = (burns: Burn[]) => {
      result = planFlight(c, m, burns);
      const v = pace(eye);
      const p = spot(eye);
      const k = dot(p, v) / dot(v, v);
      return { p: p.map((q, n) => q - v[n] * k), v };
    };
    let burns = from;
    let now = pass(burns);
    const speed = Math.hypot(...now.v);
    let wide = mid * Math.sqrt(1 + (2 * this.gm(to)) / mid / speed ** 2);
    const [f, g] = this.across(now.v);
    const turn = this.d.in(0, 2 * Math.PI);
    const side = f.map((q, k) => q * Math.cos(turn) + g[k] * Math.sin(turn));
    for (let k = 0; k < 9 && !result.met; k++) {
      const miss = side.map((q, n) => q * wide - now.p[n]);
      const grid = [1, 2, 3].map((a) => {
        const q = pass(burns.map((w, j) => (j === i ? (w.map((x, n) => (n === a ? x + 0.5 : x)) as Burn) : w))).p;
        const change = q.map((x, n) => (x - now.p[n]) / 0.5);
        return [dot(change, f), dot(change, g)];
      });
      // Two numbers to meet with three pushes: the smallest push that does it.
      const [p, q] = [dot(miss, f), dot(miss, g)];
      const [aa, ab, bb] = grid.reduce(([x, y, z], [u, w]) => [x + u * u, y + u * w, z + w * w], [0, 0, 0]);
      const D = aa * bb - ab * ab;
      if (!(D > 0)) return null;
      const [x, y] = [(p * bb - q * ab) / D, (q * aa - p * ab) / D];
      burns = burns.map((w, j) => (j === i ? ([w[0], ...grid.map(([u, z], n) => w[n + 1] + u * x + z * y)] as Burn) : w));
      const d = m.burns[i];
      if ([d.fwd, d.up!, d.out!].some((r, n) => burns[i][n + 1] < r[0] || burns[i][n + 1] > r[1])) return null;
      now = pass(burns);
      yield;
      // Bent more or less than reckoned: aim a little wider or closer.
      if (k > 0 && !result.met) wide *= Math.min(1.6, Math.max(0.6, (mid / Math.max(mid * 0.1, this.r(to) + result.goals[0].a)) ** 0.6));
    }
    return result.met ? burns : null;
  }
  /** Two directions square to `v` and to each other. */
  private across(v: number[]) {
    const cross = (p: number[], q: number[]) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    const unit = (q: number[]) => q.map((k) => k / Math.hypot(...q));
    const f = unit(cross(v, [0, 0, 1]));
    return [f, unit(cross(v, f))];
  }

  /** Let the core run downhill to the middle of the goal, so that there is room on both sides of the answer. */
  private refine(m: FlightMission, from: Burn[], free: number, tStep: number, vStep: number, rounds = 24): Burn[] | null {
    const g = m.goals[0] as { height: [number, number] };
    const [lo, hi] = g.height;
    const mid = lo + (hi - lo) * 0.42;
    let burns = from;
    for (const part of [0.25, 0.25, 0.6, 1]) {
      const inner: FlightMission = { ...m, goals: [{ ...m.goals[0], height: [mid - (mid - lo) * part, mid + (hi - mid) * part] } as GoalDef] };
      openFlight(this.core, inner);
      burns = nudge(this.core, inner, burns, free, tStep, vStep, rounds);
      if (planFlight(this.core, inner, burns).met) return burns;
      tStep /= 4;
      vStep /= 6;
    }
    return null;
  }
}

const range = (d: BurnDef, k: number) => [d.t, d.fwd, d.up, d.out][k];
/** Put a burn on the notches of its sliders. */
const notch = (d: BurnDef, b: Burn): Burn =>
  b.map((v, k) => {
    const r = range(d, k);
    if (!r) return 0;
    const s = stepOf(d, k);
    return Math.round(Math.min(r[1], Math.max(r[0], r[0] + Math.round((v - r[0]) / s) * s)) * 100) / 100;
  }) as Burn;
const widen = (m: FlightMission, k: number) => {
  const wide = ([a, b]: [number, number]): [number, number] => [Math.max(0, tidy((a + b) / 2 - ((b - a) / 2) * k, 3)), tidy((a + b) / 2 + ((b - a) / 2) * k, 3)];
  m.goals = m.goals.map((g): GoalDef => (g.kind === 'orbit' ? { ...g, pe: wide(g.pe), ap: wide(g.ap) } : g.kind === 'flyby' ? { ...g, height: [g.height[0], tidy(g.height[1] * k)] } : g.kind === 'tilt' ? { ...g, inc: wide(g.inc) } : { ...g, within: Math.ceil(g.within * k) }));
};

/** Fly the answer as the sliders can set it, and one notch to either side: a player has to be able to find it. */
function prove(core: Core, made: Made): Burn[] | null {
  const { m, firm } = made;
  for (let k = 0; k < 8; k++) {
    const answer = made.answer.map((b, i) => notch(m.burns[i], b));
    openFlight(core, m);
    const ok = (q: Burn[]) => planFlight(core, m, q).met;
    const near = () => firm.every((i) => {
      const d = m.burns[i];
      return [0, 1, 2, 3].every((a) => !range(d, a) || [-1, 1].every((h) => ok(answer.map((b, j) => (j === i ? (b.map((v, n) => (n === a ? v + h * stepOf(d, a) : v)) as Burn) : b)))));
    });
    if (ok(answer) && near()) return ok(m.burns.map((d) => [d.t[2], 0, 0, 0])) ? null : answer;
    // Finer sliders first, a wider goal after that.
    if (k < 3) for (const i of firm) m.burns[i].step = [Math.max(1, Math.round(stepOf(m.burns[i], 0) / 3)), Math.max(0.1, Math.round((stepOf(m.burns[i], 1) / 3) * 10) / 10)];
    else widen(m, 1.3);
    if (!firm.length) return ok(made.answer) ? made.answer : null;
  }
  return null;
}

function makeFlight(core: Core, d: Dice, family: Exclude<Family, 'moon' | 'mars'>, stage: number, perks: Perks): FlightMission | null {
  const q = rulesAt(stage);
  const made = new Maker(core, d, q, stage)[family]();
  if (!made) return null;
  const answer = prove(core, made);
  if (!answer) return null;
  const { m } = made;
  // A leak on the way to a moon would miss it for good.
  const twists = twistsFor(d, family, q.twists, family === 'moonorbit' ? 1 : m.burns.length);
  const need = totalDv(answer);
  m.answer = answer;
  m.par = Math.ceil(need * 1.05 * 10) / 10;
  let spare = need * q.spare;
  let leak = 0;
  if (twists.includes('leak')) {
    // Too much comes out of the first burn: the second has to be able to make up for it.
    leak = d.in(0.015, 0.035) * (made.mend ? 0.2 : 1);
    openFlight(core, m);
    const spill = () => [cutBurn(answer[0], leak), ...answer.slice(1)];
    // It has to matter: a leak that still ends on the goal is no trouble at all.
    for (let k = 0; k < 6 && planFlight(core, m, spill()).met; k++) leak *= 1.45;
    leak = Math.round(leak * 1e4) / 1e4;
    const spilt = spill();
    const matters = !planFlight(core, m, spilt).met;
    let fixed = made.mend?.(spilt) ?? spilt;
    for (let k = made.mend ? 3 : 0; k < 3 && !planFlight(core, m, fixed).met; k++) {
      const r = m.burns[1].fwd;
      const free = nudge(core, m, fixed, 1, (m.burns[1].t[1] - m.burns[1].t[0]) * 0.02 / 3 ** k, ((r[1] - r[0]) * 0.02) / 3 ** k, 8);
      fixed = [spilt[0], ...free.slice(1)];
    }
    if (matters && planFlight(core, m, fixed).met) spare += Math.max(0, totalDv(fixed) - need);
    else {
      // Something else goes wrong instead.
      leak = 0;
      const other = (['tank', 'fast', 'rough', 'dark', 'alone'] as Twist[]).filter((t) => !twists.includes(t) && !(t === 'dark' && twists.includes('rough')) && !(t === 'rough' && twists.includes('dark')));
      twists.splice(twists.indexOf('leak'), 1, ...(other.length ? [d.pick(other)] : []));
    }
  }
  m.rules = {
    zone: Math.min(0.15, q.zone * 1.25 ** perks.guide), pace: twists.includes('fast') ? 1.3 : 1,
    rough: twists.includes('rough') || undefined, dark: twists.includes('dark') || undefined, ...(leak ? { leak } : {}),
    // Months away a slip of one part in a hundred is the width of a world.
    ...(family === 'transfer' ? { fine: 0.2 } : family === 'moonorbit' ? { fine: 0.35 } : {}),
  };
  if (twists.includes('tank')) m.tank = Math.ceil(need + spare * 1.25 ** perks.tank);
  m.voyage = { stage, family, twists };
  return m;
}

/** Between planets, from what the first burn really gave: a second one that still brings the craft past its goal. */
function* reaim(core: Core, m: FlightMission, burns: Burn[], share: number): Generator<void, Burn[] | null> {
  const g = m.goals[0];
  if (m.start.kind !== 'departure' || g.kind !== 'flyby') return null;
  const { stage } = m.voyage!;
  const [lo, hi] = m.burns[1].t;
  const from: Burn[] = [burns[0], [Math.max(burns[1][0], lo + (hi - lo) * share), 0, 0, 0]];
  return yield* new Maker(core, dice(stage, share * 100), rulesAt(stage), stage).homing(m, from, 1, g.body, fromDate(Date.parse(m.start.arrive)));
}
/** Whether the burns from `free` on can still save a flight. Always the same search, however fast the machine: a step at a time. */
export function* rescue(core: Core, m: FlightMission, burns: Burn[], free: number): Generator<{ burns: Burn[]; result: PlanResult }> {
  if (m.voyage?.family === 'transfer' && free === 1) {
    for (const share of [0, 0.08, 0.15, 0.25, 0.35, 0.45, 0.55, 0.7, 0.85]) {
      const it = reaim(core, m, burns, share);
      let n = it.next();
      for (; !n.done; n = it.next()) yield { burns, result: planFlight(core, m, burns) };
      const q = n.value;
      const best = { burns: q ?? burns, result: planFlight(core, m, q ?? burns) };
      yield best;
      if (best.result.met) return;
    }
    return;
  }
  let n = 0;
  for (const s of mend(core, m, burns, free)) {
    yield s;
    if (++n >= 400) return;
  }
}

// ---- Landings ----------------------------------------------------------------------------------------------------

/** Where probes have really come down, degrees north and east. Each is read from the page in PLACE_SOURCES. */
export const PLACES: Record<string, { body: 'moon' | 'mars'; lat: number; lon: number; patch?: PatchId }> = {
  apollo11: { body: 'moon', lat: 0.674, lon: 23.473, patch: 'apollo11' }, apollo12: { body: 'moon', lat: -3.013, lon: -23.422 }, apollo14: { body: 'moon', lat: -3.646, lon: -17.472 },
  apollo15: { body: 'moon', lat: 26.132, lon: 3.633, patch: 'apollo15' }, apollo16: { body: 'moon', lat: -8.973, lon: 15.501 }, apollo17: { body: 'moon', lat: 20.191, lon: 30.772 },
  change3: { body: 'moon', lat: 44.121, lon: -19.512 }, change4: { body: 'moon', lat: -45.456, lon: 177.589 }, change5: { body: 'moon', lat: 43.058, lon: -51.916 }, change6: { body: 'moon', lat: -41.639, lon: -153.985 },
  slim: { body: 'moon', lat: -13.316, lon: 25.251 }, chandrayaan3: { body: 'moon', lat: -69.374, lon: 32.32 },
  viking1: { body: 'mars', lat: 22.269, lon: -47.951 }, viking2: { body: 'mars', lat: 47.668, lon: 134.28 }, spirit: { body: 'mars', lat: -14.569, lon: 175.473 }, opportunity: { body: 'mars', lat: -1.946, lon: -5.527 },
  phoenix: { body: 'mars', lat: 68.22, lon: -125.75 }, curiosity: { body: 'mars', lat: -4.59, lon: 137.44, patch: 'gale' }, insight: { body: 'mars', lat: 4.502, lon: 135.623 },
  perseverance: { body: 'mars', lat: 18.44, lon: 77.45, patch: 'jezero' }, zhurong: { body: 'mars', lat: 25.066, lon: 109.925 },
};
const RAD = Math.PI / 180;
/** Kilometres over the ground. */
export function apart(body: 'moon' | 'mars', a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const c = Math.sin(a.lat * RAD) * Math.sin(b.lat * RAD) + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.cos((a.lon - b.lon) * RAD);
  return Math.acos(Math.min(1, c)) * (body === 'moon' ? 1737.4 : 3389.5);
}
/** A time from `t` on when the Sun stands at a good height over a place: its sine between lo and hi. */
export function daylight(core: Core, body: 'moon' | 'mars', lat: number, lon: number, t: number, lo: number, hi: number): number {
  const b = BODY[body];
  const [ca, sa] = [Math.cos(lat * RAD), Math.sin(lat * RAD)];
  const d = [ca * Math.cos(lon * RAD), ca * Math.sin(lon * RAD), sa];
  let best = { off: Infinity, t };
  for (let k = 0; k < 700; k++) {
    const at = t + k * (body === 'moon' ? 6 * 3600 : k > 300 ? 9 * 3600 : 900);
    core.x.set_time(at);
    const p = [0, 1, 2].map((i) => core.world(b, i));
    const n = [0, 1, 2].map((i) => core.world(b, 3 + i) * d[0] + core.world(b, 6 + i) * d[1] + core.world(b, 9 + i) * d[2]);
    const up = -(p[0] * n[0] + p[1] * n[1] + p[2] * n[2]) / Math.hypot(...p);
    if (up > lo && up < hi) return at;
    const off = Math.max(lo - up, up - hi);
    if (off < best.off) best = { off, t: at };
  }
  return best.t;
}

function makeLanding(core: Core, d: Dice, body: 'moon' | 'mars', stage: number): LandingMission {
  const q = rulesAt(stage);
  const near = d.pick(Object.keys(PLACES).filter((k) => PLACES[k].body === body));
  const p = PLACES[near];
  // Inside the finely measured ground where there is some, anywhere within a few days' walk elsewhere.
  const reach = p.patch ? 0.45 : 2.5;
  const lat = p.lat + d.in(-1, 1) * reach;
  const lon = p.lon + (d.in(-1, 1) * reach) / Math.cos(p.lat * RAD);
  const back = Math.round((body === 'moon' ? 420 + 1700 * q.level : 260 + 640 * q.level) * d.in(0.85, 1.15));
  const alt = Math.round(body === 'moon' ? back * d.in(0.36, 0.5) + 70 : back * d.in(0.35, 0.55) + 380);
  const twists = twistsFor(d, body, q.twists, 0);
  const faults: Faults = {};
  if (twists.includes('push')) {
    // Mars pulls harder, so its craft lean into it with more to spare.
    const [a, f] = [(d.in(0.09, 0.13) + 0.24 * q.level) * (body === 'mars' ? 1.7 : 1), d.in(0, 2 * Math.PI)];
    faults.push = [a * Math.cos(f), a * Math.sin(f), d.in(0.25, 0.45)];
  }
  if (twists.includes('slow')) faults.agile = 0.58 - 0.26 * q.level;
  if (twists.includes('blind')) faults.blind = Math.round(4 + 4 * q.level);
  if (twists.includes('alone')) faults.alone = true;
  if (twists.includes('pad')) faults.pad = true;
  if (twists.includes('move')) faults.move = { at: Math.round(d.in(90, 150)), east: d.in(0, 360), north: d.in(55, 80) + 60 * q.level };
  const t = daylight(core, body, lat, lon, someDay(d), d.in(0.13, 0.35), 0.75);
  return {
    id: 'voyage', kind: 'landing', chapter: 'planets', date: iso(t), body, worlds: body === 'moon' ? ['moon', 'earth'] : ['mars'], patch: p.patch, lat, lon, back, alt,
    heading: Math.round(d.in(0, 360)), speed: Math.round(0.74 * Math.sqrt(back) * d.in(0.9, 1.12)), sink: Math.round(alt * (body === 'moon' ? 0.018 : 0.032)), ring: q.ring,
    faults, voyage: { stage, family: body, twists, near, km: apart(body, { lat, lon }, p) },
  };
}

/** Let the guidance fly a landing, as fast as the machine can. Returns whether it is down safely and in the ring. */
export function rehearse(core: Core, m: LandingMission): { ok: boolean; used: number } {
  openLanding(core, m);
  const t = startTime(m);
  const move = m.faults?.move;
  let moved = !move;
  for (let i = 0; i < 6000 && core.craft(22) === 0; i++) {
    core.x.land_step(t, 6, 0, 0, 0, 1);
    if (!moved && core.craft(18) < move!.at) {
      moved = true;
      core.x.move_site(move!.east, move!.north);
    }
  }
  return { ok: core.craft(22) === 1 && core.craft(27) <= m.ring, used: (m.fuel ?? 1) - core.craft(17) };
}

/**
 * The second half of making a landing, once the ground is in memory: find a level spot near the one drawn by lot, and let
 * the guidance prove that the fuel is enough, faults and all. Gives a new mission; the same one in, the same one out.
 */
export function settle(core: Core, m: LandingMission, perks: Perks = NO_PERKS): LandingMission {
  const v = m.voyage;
  if (!v) return m;
  const d = dice(Math.round(m.lat * 1e4), Math.round(m.lon * 1e4), v.stage);
  // Now and then a hill stands in the way of every descent to a place: then it is another place, further off.
  for (let k = 0; k < 6; k++) {
    const s = settleNear(core, m, perks, d, k * 6);
    if (s) return s;
  }
  return { ...m, faults: {}, fuel: 1, voyage: { ...v, twists: [] } };
}
function settleNear(core: Core, m: LandingMission, perks: Perks, d: Dice, off: number): LandingMission | null {
  const v = m.voyage!;
  const q = rulesAt(v.stage);
  const b = BODY[m.body];
  const R = m.body === 'moon' ? 1737.4 : 3389.5;
  let spot = { lat: m.lat, lon: m.lon, slope: Infinity };
  for (let i = 0; i < 160 && spot.slope > 4; i++) {
    const far = off + i * 0.09; // km, wider and wider
    const a = d.in(0, 2 * Math.PI);
    const lat = m.lat + (far * Math.sin(a)) / R / RAD;
    const lon = m.lon + (far * Math.cos(a)) / R / RAD / Math.cos(m.lat * RAD);
    const slope = core.x.slope_at(b, lat, lon, m.ring * 0.8);
    if (slope < spot.slope) spot = { lat, lon, slope };
  }
  const base = { ...m, lat: spot.lat, lon: spot.lon, faults: { ...m.faults }, voyage: v.near ? { ...v, km: apart(m.body, spot, PLACES[v.near]) } : v };
  const move = m.faults?.move;
  if (move) {
    // Drawn as a bearing and a distance: the first bearing round with level ground there.
    let best = { slope: Infinity, east: 0, north: 0 };
    for (let i = 0; i < 12 && best.slope > 4; i++) {
      const a = (move.east + i * 75) * RAD;
      const [east, north] = [move.north * Math.sin(a), move.north * Math.cos(a)];
      const slope = core.x.slope_at(b, spot.lat + north / 1000 / R / RAD, spot.lon + east / 1000 / R / RAD / Math.cos(spot.lat * RAD), m.ring * 0.6);
      if (slope < best.slope) best = { slope, east, north };
    }
    base.faults.move = { at: move.at, east: best.east, north: best.north };
  }
  // A sky crane carries little to begin with.
  const spare = q.spareLanding * (m.body === 'mars' ? 0.42 + 0.35 * q.level : 1) * 1.25 ** perks.tank * (v.twists.includes('tank') ? 1 : 2);
  // Where even full tanks are none too many, little fuel is a part of what would have been left over.
  const part = v.twists.includes('tank') ? Math.min(0.9, 0.5 * 1.25 ** perks.tank) : 1;
  // Kinder and kinder until the guidance gets down.
  for (let k = 0; k < 6; k++) {
    const soft = 1 - k * 0.2;
    const f = base.faults;
    const faults: Faults = { ...f, push: f.push && [f.push[0] * soft, f.push[1] * soft, f.push[2]], agile: f.agile && 1 - (1 - f.agile) * soft };
    const tryout: LandingMission = { ...base, alt: base.alt + k * 60, faults, fuel: 1 };
    const full = rehearse(core, tryout);
    if (!full.ok) continue;
    tryout.fuel = Math.min(1, Math.ceil(Math.min(full.used * (1 + spare), full.used + (1 - full.used) * part) * 100) / 100);
    if (!rehearse(core, tryout).ok) continue;
    return tryout;
  }
  return null;
}

// ---- The run -----------------------------------------------------------------------------------------------------

/** The two missions to choose from. The same run and stage always give the same two. */
export function offers(core: Core, run: Run): Mission[] {
  const { stage, seed, roll } = run;
  const open = FAMILIES.filter((f) => stage >= SPAN[f][0] && stage <= SPAN[f][1] && f !== run.last);
  const flights = open.filter((f) => !isLanding(f)) as Exclude<Family, 'moon' | 'mars'>[];
  const grounds = isLanding(run.last ?? 'raise') ? [] : (open.filter(isLanding) as ('moon' | 'mars')[]);
  const out: Mission[] = [];
  // After a landing two flights, otherwise mostly one of each.
  const ground = grounds.length > 0 && dice(seed, stage, roll, 99)() < (stage < 3 ? 0.6 : 0.85);
  for (let slot = 0; slot < 2; slot++) {
    for (let k = 0; k < 40 && out.length === slot; k++) {
      const d = dice(seed, stage, roll, slot, k);
      if (slot && ground) out.push(makeLanding(core, d, d.pick(grounds), stage));
      else {
        // Lately opened kinds a little more often.
        const others = flights.filter((f) => f !== out[0]?.voyage?.family);
        const bag = (others.length ? others : flights).flatMap((f) => Array<typeof f>(stage - SPAN[f][0] < 8 ? 2 : 1).fill(f));
        const m = makeFlight(core, d, d.pick(bag), stage, run.perks);
        if (m) out.push(m);
      }
    }
  }
  core.x.clear_craft();
  return out;
}
