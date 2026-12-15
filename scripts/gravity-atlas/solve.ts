// Gravity Atlas mission solver. Finds a flight that clears every mission, then writes the numbers that make the
// mission fair (fuel, par, time limit, gate positions, the reference burns) to missions-solved.json.
//   npx tsx scripts/gravity-atlas/solve.ts [m03 m07 ...]
// Run it again whenever systems.ts, the mission objectives or the physics core change. The bot test replays the result.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MISSION_DEFS, type Mission, type MissionDef, type Objective, type ReferenceBurn } from '../../src/lib/games/gravity-atlas/missions';
import { CHUNK, MissionRun, replay } from '../../src/lib/games/gravity-atlas/run';
import { BODY_STRIDE, GravitySim, SIM_DT } from '../../src/lib/games/gravity-atlas/sim';
import { SYSTEMS } from '../../src/lib/games/gravity-atlas/systems';

const root = fileURLToPath(new URL('../../', import.meta.url));
const wasm = readFileSync(`${root}public/games/gravity-atlas/sim.wasm`);
const outFile = `${root}src/lib/games/gravity-atlas/missions-solved.json`;
const sim = new GravitySim(new WebAssembly.Instance(new WebAssembly.Module(wasm), {}));

interface Snap { b: Float64Array; s: Float64Array; steps: number; fuel: number; used: number; objective: number; hold: number; status: MissionRun['status']; burns: number }
const snap = (run: MissionRun): Snap => ({ b: sim.bodies.slice(), s: sim.ship.slice(), steps: run.steps, fuel: run.fuel, used: run.used, objective: run.objective, hold: run.hold, status: run.status, burns: run.burns });
const restore = (run: MissionRun, k: Snap) => {
  sim.bodies.set(k.b);
  sim.ship.set(k.s);
  Object.assign(run, { steps: k.steps, fuel: k.fuel, used: k.used, objective: k.objective, hold: k.hold, status: k.status, burns: k.burns });
};

const rel = (body: number) => {
  const b = sim.bodies;
  const s = sim.ship;
  const o = body * BODY_STRIDE;
  return { rx: s[0] - b[o], ry: s[1] - b[o + 1], vx: s[2] - b[o + 2], vy: s[3] - b[o + 3], mu: b[o + 4], radius: b[o + 5] };
};

class Planner {
  burns: ReferenceBurn[] = [];
  constructor(readonly run: MissionRun) {}

  burn(dvx: number, dvy: number) {
    this.burns.push({ step: this.run.steps, dvx, dvy });
    this.run.burn(dvx, dvy);
  }

  /** Burn along (angle 0) or against (angle PI) the velocity relative to `frame`. */
  direction(frame: number, angle: number): [number, number] {
    const r = rel(frame);
    const v = Math.hypot(r.vx, r.vy) || 1;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return [(r.vx * c - r.vy * s) / v, (r.vx * s + r.vy * c) / v];
  }

  coast(steps: number) {
    if (steps > 0) this.run.advance(Math.ceil(steps / CHUNK) * CHUNK);
  }

  /** Coast until the distance to `body` stops shrinking or growing. */
  coastToApsis(body: number, limit = 400_000) {
    const sign = () => { const r = rel(body); return Math.sign(r.rx * r.vx + r.ry * r.vy); };
    const first = sign();
    for (let i = 0; i < limit && this.run.status === 'flying' && sign() === first; i += CHUNK) this.run.advance(CHUNK);
  }

  /** Make the orbit around `body` circular at the current distance. */
  circularize(body: number) {
    const r = rel(body);
    const d = Math.hypot(r.rx, r.ry);
    const spin = Math.sign(r.rx * r.vy - r.ry * r.vx) || 1;
    const v = Math.sqrt(r.mu / d);
    this.burn((-r.ry / d) * v * spin - r.vx, (r.rx / d) * v * spin - r.vy);
  }

  /**
   * Search wait time, direction and size of one burn so that `score` (lower is better, below 1000 means the goal is
   * met and the value is the delta-v) is smallest. `score` reads the prediction the core just made.
   */
  search(opts: { frame: number; maxWait: number; waits: number; maxDv: number; minDv?: number; horizon: number; angles?: number[]; score: (dv: number) => number; stride?: number }) {
    const base = snap(this.run);
    const angles = opts.angles ?? [0, 0.25, -0.25, 0.6, -0.6, Math.PI, Math.PI - 0.3, Math.PI + 0.3, 1.2, -1.2, 2, -2];
    const minDv = opts.minDv ?? 0.05;
    const stride = opts.stride ?? opts.horizon;
    const evaluate = (wait: number, angle: number, dv: number) => {
      restore(this.run, base);
      this.coast(wait);
      if (this.run.status !== 'flying') return Infinity;
      const [ux, uy] = this.direction(opts.frame, angle);
      sim.predict(ux * dv, uy * dv, opts.horizon, stride);
      return opts.score(dv);
    };
    let best = { cost: Infinity, wait: 0, angle: 0, dv: 0 };
    for (let w = 0; w < opts.waits; w += 1) {
      const wait = Math.round((opts.maxWait * w) / opts.waits / CHUNK) * CHUNK;
      for (const angle of angles) {
        for (let m = 0; m < 14; m += 1) {
          const dv = minDv + ((opts.maxDv - minDv) * m) / 13;
          const cost = evaluate(wait, angle, dv);
          if (cost < best.cost) best = { cost, wait, angle, dv };
        }
      }
    }
    // Pattern search around the best grid point.
    let stepWait = Math.max(CHUNK, Math.round(opts.maxWait / opts.waits / 2 / CHUNK) * CHUNK);
    let stepAngle = 0.12;
    let stepDv = (opts.maxDv - minDv) / 54;
    for (let round = 0; round < 40; round += 1) {
      let improved = false;
      const tries: [number, number, number][] = [
        [stepWait, 0, 0], [-stepWait, 0, 0], [0, stepAngle, 0], [0, -stepAngle, 0], [0, 0, stepDv], [0, 0, -stepDv],
      ];
      for (const [dw, da, dd] of tries) {
        const wait = Math.max(0, best.wait + dw);
        const dv = Math.max(0.01, best.dv + dd);
        const cost = evaluate(wait, best.angle + da, dv);
        if (cost < best.cost - 1e-9) {
          best = { cost, wait, angle: best.angle + da, dv };
          improved = true;
        }
      }
      if (!improved) {
        stepWait = Math.max(CHUNK, Math.round(stepWait / 2 / CHUNK) * CHUNK);
        stepAngle /= 2;
        stepDv /= 2;
        if (stepAngle < 1e-4) break;
      }
    }
    restore(this.run, base);
    return best;
  }

  apply(found: { wait: number; angle: number; dv: number }, frame: number) {
    this.coast(found.wait);
    const [ux, uy] = this.direction(frame, found.angle);
    this.burn(ux * found.dv, uy * found.dv);
  }

  /** One burn that passes `body` between `low` and `high` from its centre without hitting anything first. */
  flyby(body: number, low: number, high: number, opts: { frame: number; maxWait: number; waits?: number; maxDv: number; horizon: number; angles?: number[] }) {
    const found = this.search({
      ...opts,
      waits: opts.waits ?? 24,
      score: (dv) => {
        const c = sim.closest(body);
        const hit = sim.predictHit;
        const miss = Math.max(0, c.distance - high, low - c.distance);
        // Hitting the target itself reads as distance < low; hitting something else on the way is a dead end.
        if (hit >= 0 && hit !== body) return 5000 + miss;
        return miss > 0 ? 1000 + miss : dv;
      },
    });
    if (found.cost >= 1000) throw new Error(`no flyby of body ${body}: cost ${found.cost.toFixed(2)}`);
    this.apply(found, opts.frame);
    return found;
  }

  /** After a flyby burn: coast to the closest point to `body` and close the orbit there. */
  capture(body: number) {
    let last = Infinity;
    for (let i = 0; i < 600_000 && this.run.status === 'flying'; i += CHUNK) {
      const r = rel(body);
      const d = Math.hypot(r.rx, r.ry);
      if (d > last && d < r.radius * 12) break;
      last = d;
      this.run.advance(CHUNK);
    }
    this.circularize(body);
  }

  /** Coast until the mission's next objective is met (or the flight ends). */
  untilObjective() {
    const at = this.run.objective;
    while (this.run.status === 'flying' && this.run.objective === at) this.run.advance(CHUNK * 20);
    if (this.run.objective === at) throw new Error(`objective ${at} not met: ${this.run.status}`);
  }
}

type Plan = (p: Planner, def: MissionDef) => void | { gates: number[] };

const parkPeriod = (def: MissionDef) => {
  const system = SYSTEMS[def.system];
  const mu = system.bodies[system.home].mass;
  return Math.round((2 * Math.PI * Math.sqrt(system.parkRadius ** 3 / mu)) / SIM_DT);
};

const orbitOf = (def: MissionDef, i = 0) => def.objectives[i] as Extract<Objective, { type: 'orbit' }>;

/** Leave the home body for a flyby of `body`. */
const reach = (p: Planner, def: MissionDef, body: number, low: number, high: number, maxDv: number, horizon: number, waits = 1) => {
  const home = SYSTEMS[def.system].home;
  return p.flyby(body, low, high, { frame: home, maxWait: parkPeriod(def) * waits, waits: 24 * Math.min(waits, 3), maxDv, horizon, angles: [0, 0.15, -0.15, 0.35, -0.35] });
};

const captureAt = (p: Planner, def: MissionDef, maxDv: number, horizon: number, waits = 1) => {
  const o = orbitOf(def);
  const radius = SYSTEMS[def.system].bodies[o.body].radius;
  const low = Math.max(o.min * 1.12, radius * 1.3);
  reach(p, def, o.body, low, low + (o.max - o.min) * 0.22, maxDv, horizon, waits);
  p.capture(o.body);
  p.untilObjective();
};

const PLANS: Record<string, Plan> = {
  m01: (p, def) => {
    const o = orbitOf(def);
    const r1 = SYSTEMS.cradle.parkRadius;
    const r2 = (o.min + o.max) / 2;
    const dv = Math.sqrt(1000 / r1) * (Math.sqrt((2 * r2) / (r1 + r2)) - 1);
    const [ux, uy] = p.direction(0, 0);
    p.burn(ux * dv, uy * dv);
    p.coast(CHUNK * 4);
    p.coastToApsis(0);
    p.circularize(0);
    p.untilObjective();
  },
  m02: (p, def) => { reach(p, def, 2, 2.2, 4, 6, 30_000); p.untilObjective(); },
  m03: (p, def) => captureAt(p, def, 6, 30_000),
  m04: (p, def) => {
    // Free return: swing behind Lune and fall back to Aria without another burn.
    const found = p.search({
      frame: 0, maxWait: parkPeriod(def), waits: 36, maxDv: 6, minDv: 3, horizon: 60_000, angles: [0, 0.1, -0.1, 0.2, -0.2], stride: 50,
      score: (dv) => {
        const c = sim.closest(2);
        if (sim.predictHit >= 0) return 5000;
        const miss = Math.max(0, c.distance - 4.6, 2 - c.distance);
        if (miss > 0) return 2000 + miss;
        // After the pass, how close does the path come back to Aria (which sits near the origin)?
        const path = sim.path;
        const n = Math.floor(60_000 / 50);
        const from = Math.floor((c.time / SIM_DT - p.run.steps) / 50) + 20;
        let back = Infinity;
        for (let i = Math.max(0, from); i < n; i += 1) back = Math.min(back, Math.hypot(path[i * 2], path[i * 2 + 1]));
        const miss2 = Math.max(0, back - 7.5, 5.2 - back);
        return miss2 > 0 ? 1000 + miss2 : dv;
      },
    });
    if (found.cost >= 1000) throw new Error(`no free return: ${found.cost}`);
    p.apply(found, 0);
    p.untilObjective();
    p.untilObjective();
  },
  m05: (p, def) => captureAt(p, def, 5, 16_000, 6),
  m06: (p, def) => {
    reach(p, def, 1, 1.4, 2.3, 5, 16_000, 6);
    p.untilObjective();
    p.flyby(2, 2.2, 4, { frame: 0, maxWait: 12_000, waits: 40, maxDv: 4, horizon: 40_000 });
    p.untilObjective();
  },
  m07: (p, def) => { reach(p, def, 0, 9, 13, 5, 90_000); p.untilObjective(); },
  m08: (p, def) => {
    reach(p, def, 1, 8, 11, 5, 90_000);
    return { gates: [0.5, 1, 1.22] };
  },
  m09: (p, def) => captureAt(p, def, 5, 90_000),
  m10: (p, def) => { reach(p, def, 3, 3.6, 6, 4, 220_000, 3); p.untilObjective(); },
  m11: (p, def) => captureAt(p, def, 4, 220_000, 3),
  m12: (p, def) => escape(p, def, 6, 260_000),
  m13: (p, def) => { reach(p, def, 2, 2.2, 3.8, 5, 40_000, 4); p.untilObjective(); },
  m14: (p, def) => captureAt(p, def, 5, 40_000, 4),
  m15: (p, def) => { reach(p, def, 0, 11.6, 13, 6, 40_000); return { gates: [0.55, 1, 1.3, 1.6] }; },
  m16: (p, def) => captureAt(p, def, 6, 40_000, 5),
  m17: (p, def) => {
    reach(p, def, 2, 2.2, 3.8, 5, 40_000, 4);
    p.untilObjective();
    p.flyby(1, 1.8, 3.4, { frame: 0, maxWait: 16_000, waits: 40, maxDv: 4, horizon: 40_000 });
    p.untilObjective();
  },
  m18: (p, def) => captureAt(p, def, 5, 80_000, 4),
  m19: (p, def) => { reach(p, def, 1, 7, 10, 6, 120_000, 2); p.untilObjective(); },
  m20: (p, def) => { reach(p, def, 0, 6.4, 7.6, 7, 120_000); p.untilObjective(); },
  m21: (p, def) => {
    // Dive, then brake at the bottom of the well into a wide ellipse (a full circle there would cost a fortune).
    reach(p, def, 0, 9.5, 12, 7, 120_000);
    const o = orbitOf(def);
    let last = Infinity;
    for (let i = 0; i < 600_000; i += CHUNK) {
      const r = rel(0);
      const d = Math.hypot(r.rx, r.ry);
      if (d > last && d < 60) break;
      last = d;
      p.run.advance(CHUNK);
    }
    const r = rel(0);
    const d = Math.hypot(r.rx, r.ry);
    const apo = o.max * 0.86;
    const want = Math.sqrt(r.mu * (2 / d - 2 / (d + apo)));
    const v = Math.hypot(r.vx, r.vy);
    p.burn((r.vx / v) * (want - v), (r.vy / v) * (want - v));
    p.untilObjective();
  },
  m22: (p, def) => { reach(p, def, 0, 6.6, 8, 7, 120_000); return { gates: [0.62, 1, 1.12, 1.3] }; },
  m23: (p, def) => captureAt(p, def, 7, 120_000, 2),
  m24: (p, def) => escape(p, def, 8, 260_000),
};

function escape(p: Planner, def: MissionDef, maxDv: number, horizon: number) {
  const o = def.objectives[0] as Extract<Objective, { type: 'escape' }>;
  const home = SYSTEMS[def.system].home;
  const stride = 64;
  const found = p.search({
    frame: home, maxWait: parkPeriod(def), waits: 24, maxDv, horizon, stride, angles: [0, 0.2, -0.2],
    score: (dv) => {
      if (sim.predictHit >= 0) return 5000;
      const path = sim.path;
      const n = Math.min(sim.maxPath, Math.floor(horizon / stride));
      let far = 0;
      for (let i = 0; i < n; i += 1) far = Math.max(far, Math.hypot(path[i * 2], path[i * 2 + 1]));
      return far >= o.distance * 1.02 ? dv : 1000 + (o.distance - far);
    },
  });
  if (found.cost >= 1000) throw new Error(`no escape: ${found.cost}`);
  p.apply(found, home);
  p.untilObjective();
}

const only = process.argv.slice(2);
const out = JSON.parse(readFileSync(outFile, 'utf8')) as Record<string, unknown>;
const round = (v: number, n: number) => Math.round(v * 10 ** n) / 10 ** n;
let failed = 0;

for (const def of MISSION_DEFS) {
  if (only.length && !only.includes(def.id)) continue;
  const started = Date.now();
  try {
    // Planning flies with an open-ended mission: endless fuel and time, and gates that cannot be met by accident.
    const open: Mission = {
      ...def, index: 0, fuel: 1e6, par: 0, timeLimit: 5_000_000, horizon: 0, reference: [],
      objectives: def.objectives.map((o) => (o.type === 'gate' ? { ...o, x: 1e7, y: 1e7 } : o)),
    };
    const planner = new Planner(new MissionRun(sim, open));
    const result = PLANS[def.id](planner, def);
    let gates: { x: number; y: number }[] | undefined;
    let clearSteps = planner.run.steps;
    let legSteps = 0;
    if (result?.gates) {
      // Drop the gates along the flight: fractions of the way from the burn to the closest pass.
      const burnStep = planner.burns[planner.burns.length - 1].step;
      const target = def.id === 'm08' ? 1 : 0;
      // The closest pass is the first time the ship stops closing on the target inside the planned leg.
      const here = snap(planner.run);
      const span = def.id === 'm15' ? 40_000 : def.id === 'm08' ? 90_000 : 120_000;
      const dist: number[] = [];
      for (let i = 0; i < span && planner.run.status === 'flying'; i += CHUNK) {
        const r = rel(target);
        dist.push(Math.hypot(r.rx, r.ry));
        planner.run.advance(CHUNK);
      }
      const floor = Math.min(...dist);
      let k = dist.findIndex((d, i) => i > 0 && i < dist.length - 1 && d <= floor * 1.3 && d <= dist[i - 1] && d <= dist[i + 1]);
      if (k < 0) k = dist.indexOf(floor);
      const closestStep = here.steps + k * CHUNK;
      restore(planner.run, here);
      gates = [];
      let last = planner.run.steps;
      for (const f of result.gates) {
        const step = Math.round((burnStep + (closestStep - burnStep) * f) / CHUNK) * CHUNK;
        planner.run.advance(step - last);
        last = step;
        gates.push({ x: round(sim.ship[0], 2), y: round(sim.ship[1], 2) });
      }
      if (planner.run.status !== 'flying') throw new Error(`gate flight ended: ${planner.run.status}`);
      clearSteps = last;
    }
    const par = planner.run.used;
    const lastBurn = planner.burns[0]?.step ?? 0;
    legSteps = clearSteps - lastBurn;
    const hasOrbit = def.objectives.some((o) => o.type === 'orbit');
    const entry = {
      fuel: round(par * (result?.gates ? 1.6 : 1.45) + 0.05, 1),
      par: round(par, 3),
      timeLimit: Math.ceil((clearSteps * 2.2 + 8_000) / 1000) * 1000,
      horizon: Math.min(150_000, Math.max(8_000, Math.ceil((legSteps * (hasOrbit ? 1.05 : 1.25)) / 1000) * 1000)),
      reference: planner.burns.map((b) => ({ step: b.step, dvx: round(b.dvx, 6), dvy: round(b.dvy, 6) })),
      ...(gates ? { gates: gates.map((g) => ({ ...g })) } : {}),
    };
    out[def.id] = entry;
    // Prove it with the real mission, rounded numbers and all.
    const mission: Mission = {
      ...def, index: 0, ...entry,
      objectives: def.objectives.map((o) => { if (o.type !== 'gate' || !gates) return o; const g = gates.shift()!; return { ...o, ...g }; }),
    };
    const check = replay(sim, mission, entry.reference);
    if (check.status !== 'cleared') throw new Error(`replay ${check.status} at objective ${check.objective}`);
    console.log(`${def.id} ok  par ${entry.par.toFixed(2)}  fuel ${entry.fuel}  burns ${entry.reference.length}  clear ${(check.steps * SIM_DT).toFixed(0)}s  horizon ${entry.horizon}  (${Date.now() - started} ms)`);
  } catch (error) {
    failed += 1;
    console.log(`${def.id} FAILED ${(error as Error).message}`);
  }
}
writeFileSync(outFile, `${JSON.stringify(out, null, 1)}\n`);
process.exit(failed ? 1 : 0);
