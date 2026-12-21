import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { ATLAS_COPY } from './copy';
import { MISSIONS, starsFor } from './missions';
import { MissionRun, replay } from './run';
import { SAVE_KEY, isUnlocked, loadSave, nextMission, parseSave, totalStars, withClear, withFlight, writeSave } from './save';
import { GravitySim, SIM_DT } from './sim';
import { SYSTEMS, buildBodies } from './systems';

let sim: GravitySim;

beforeAll(() => {
  const wasm = readFileSync(fileURLToPath(new URL('../../../../public/games/gravity-atlas/sim.wasm', import.meta.url)));
  sim = new GravitySim(new WebAssembly.Instance(new WebAssembly.Module(wasm), {}));
});

/** One heavy body at rest and a ship on a circle of radius r around it. */
const circle = (mass: number, r: number) => {
  sim.load([{ x: 0, y: 0, vx: 0, vy: 0, mass, radius: 1 }]);
  sim.setShip(r, 0, 0, Math.sqrt(mass / r));
};

describe('gravity core (Rust → Wasm)', () => {
  it('absorbs fast dust once across split ticks and preserves grazing particles', () => {
    sim.load([{ x: 0, y: 0, vx: 0, vy: 0, mass: 0, radius: 1 }], 3);
    sim.particles.set([-4, 0, 8, 0, -4, 1, 8, 0, -4, 2, 8, 0]);
    sim.step(2, 0.25);
    sim.step(2, 0.25);
    expect(sim.absorbed).toBe(1);
    expect(sim.particles[0]).toBeGreaterThan(1e8);
    expect(sim.particles[4]).toBe(4);
    sim.step(4, 0.25);
    expect(sim.absorbed).toBe(1);
  });

  it('sweeps moving bodies relative to dust and ignores parallel motion', () => {
    sim.load([{ x: -4, y: 0, vx: 8, vy: 0, mass: 0, radius: 1 }], 2);
    sim.particles.set([0, 0, 0, 0, 0, 0, 8, 0]);
    sim.step(4, 0.25);
    expect(sim.absorbed).toBe(1);
    expect(sim.particles[4]).toBe(8);
  });

  it('predicts the earliest moving impact even when both endpoints are clear', () => {
    sim.load([3, 0].map(x => ({ x, y: 0, vx: -2, vy: 0, mass: 0, radius: 1 })));
    sim.setShip(-5, 0, 8, 0);
    const count = sim.predict(0, 0, 1, 1, 1);
    expect(sim.predictHit).toBe(1);
    expect(sim.step(1, 1)).toBe(1);
    expect(sim.ship[0]).toBeCloseTo(-1.8);
    expect(sim.path[2 * (count - 1)]).toBeCloseTo(sim.ship[0]);
  });

  it('keeps slow entries and fast long-range crossings in the dust collision pass', () => {
    sim.load([{ x: 0, y: 0, vx: 0, vy: 0, mass: 0, radius: 1 }], 4);
    sim.particles.set([-1.1, 0, 0.2, 0, -50, 0, 100, 0, -50, 2, 0.1, 0, 0, 0, 0, 0]);
    sim.step(4, 0.25);
    expect(sim.absorbed).toBe(3);
    expect(sim.particles[8]).toBeCloseTo(-49.9);
  });

  it('allows grazing and parallel flight without false impacts', () => {
    for (const [y, vx] of [[1, 0], [1.01, 0], [0, 10]]) {
      sim.load([{ x: 0, y: 0, vx, vy: 0, mass: 0, radius: 1 }]);
      sim.setShip(-5, y, 10, 0);
      expect(sim.step(1, 1)).toBe(-1);
    }
  });

  it('keeps a circular orbit circular and returns on Kepler\'s period', () => {
    const mass = 400;
    const r = 12;
    circle(mass, r);
    const period = 2 * Math.PI * Math.sqrt(r ** 3 / mass);
    const steps = Math.round(period / SIM_DT);
    let worst = 0;
    for (let i = 0; i < 20; i += 1) {
      sim.step(Math.round(steps / 20));
      worst = Math.max(worst, Math.abs(Math.hypot(sim.ship[0], sim.ship[1]) - r));
    }
    expect(worst).toBeLessThan(r * 1e-3);
    expect(Math.hypot(sim.ship[0] - r, sim.ship[1])).toBeLessThan(r * 0.01);
  });

  it('conserves the energy of a three-body system over a long run', () => {
    sim.load(buildBodies(SYSTEMS.twins));
    const before = sim.energy();
    sim.step(60_000);
    const after = sim.energy();
    expect(Math.abs((after - before) / before)).toBeLessThan(1e-4);
  });

  it('draws the path the ship then flies: prediction and flight agree', () => {
    for (const id of ['cradle', 'twins', 'maw'] as const) {
      const mission = MISSIONS.find((m) => m.system === id)!;
      const run = new MissionRun(sim, mission);
      const stride = 50;
      const count = sim.predict(0.4, 0.3, 4000, stride);
      const predicted = Array.from(sim.path.slice(0, count * 2));
      run.burn(0.4, 0.3);
      for (let i = 1; i < count; i += 1) {
        sim.step(stride);
        const scale = Math.max(1, Math.hypot(sim.ship[0], sim.ship[1]));
        expect(Math.hypot(predicted[i * 2] - sim.ship[0], predicted[i * 2 + 1] - sim.ship[1]) / scale).toBeLessThan(1e-4);
      }
    }
  });

  it('reports a crash into a body', () => {
    sim.load([{ x: 0, y: 0, vx: 0, vy: 0, mass: 400, radius: 2 }]);
    sim.setShip(10, 0, 0, 0);
    expect(sim.step(20_000)).toBe(0);
  });
});

describe('missions', () => {
  it('has 24 missions in four chapters, each with a name and a brief in six languages', () => {
    expect(MISSIONS).toHaveLength(24);
    for (const chapter of [0, 1, 2, 3]) expect(MISSIONS.filter((m) => m.chapter === chapter)).toHaveLength(6);
    for (const copy of Object.values(ATLAS_COPY)) {
      for (const m of MISSIONS) {
        expect(copy.mission[m.id]?.name, m.id).toBeTruthy();
        expect(copy.mission[m.id]?.brief, m.id).toBeTruthy();
      }
    }
  });

  it.each(MISSIONS.map((m) => [m.id, m] as const))('%s: the reference flight clears it for three stars inside the fuel and time given', (_id, mission) => {
    const run = replay(sim, mission, mission.reference);
    expect(run.status).toBe('cleared');
    expect(run.used).toBeLessThanOrEqual(mission.fuel);
    expect(run.steps).toBeLessThanOrEqual(mission.timeLimit);
    expect(starsFor(mission, run.used)).toBe(3);
    // The look-ahead line must reach far enough to show the last leg.
    expect(mission.horizon).toBeGreaterThanOrEqual(8000);
  });

  it.each(MISSIONS.map((m) => [m.id, m] as const))('%s: coasting without a burn does not clear it', (_id, mission) => {
    expect(replay(sim, mission, []).status).not.toBe('cleared');
  });

  it('a flight is deterministic: the same burns end in the same place', () => {
    const mission = MISSIONS[6];
    const a = replay(sim, mission, mission.reference);
    const end = [sim.ship[0], sim.ship[1], a.steps];
    const b = replay(sim, mission, mission.reference);
    expect([sim.ship[0], sim.ship[1], b.steps]).toEqual(end);
  });

  it('will not burn more fuel than the tank holds', () => {
    const mission = MISSIONS[0];
    const run = new MissionRun(sim, mission);
    const spent = run.burn(mission.fuel * 3, 0);
    expect(spent).toBeLessThanOrEqual(mission.fuel + 1e-9);
    expect(run.fuel).toBeGreaterThanOrEqual(0);
  });

  it('grades by fuel against par', () => {
    const m = MISSIONS[0];
    expect(starsFor(m, m.par)).toBe(3);
    expect(starsFor(m, m.par * 1.3)).toBe(2);
    expect(starsFor(m, m.par * 1.45)).toBe(1);
  });
});

describe('save', () => {
  const memory = () => {
    const data = new Map<string, string>();
    return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); }, data };
  };

  it('survives junk and drops what it does not know', () => {
    expect(parseSave('not json')).toEqual({ stars: {}, best: {} });
    expect(parseSave(JSON.stringify({ stars: { m01: 3, nope: 2, m02: 9 }, best: { m01: 'x' }, flight: { mission: 'zz', step: 1, burns: [] } }))).toEqual({ stars: { m01: 3 }, best: {} });
  });

  it('keeps the best result and round-trips a flight in progress', () => {
    const store = memory();
    let save = withClear(loadSave(store), 'm01', 2, 4.2);
    save = withClear(save, 'm01', 3, 3.7);
    save = withClear(save, 'm01', 1, 5);
    save = withFlight(save, { mission: 'm02', step: 1200, burns: [{ step: 0, dvx: 1, dvy: 0.5 }] });
    writeSave(save, store);
    expect([...store.data.keys()]).toEqual([SAVE_KEY]);
    const back = loadSave(store);
    expect(back.stars.m01).toBe(3);
    expect(back.best.m01).toBe(3.7);
    expect(back.flight).toEqual({ mission: 'm02', step: 1200, burns: [{ step: 0, dvx: 1, dvy: 0.5 }] });
    expect(totalStars(back)).toBe(3);
  });

  it('opens missions in order', () => {
    let save = parseSave(null);
    expect(isUnlocked(save, 0)).toBe(true);
    expect(isUnlocked(save, 1)).toBe(false);
    expect(nextMission(save)).toBe(0);
    save = withClear(save, 'm01', 1, 5);
    expect(isUnlocked(save, 1)).toBe(true);
    expect(nextMission(save)).toBe(1);
  });
});
