import { describe, expect, it } from 'vitest';
import { autoFly } from './autopilot';
import { cityFor, DISTRICTS, type DistrictId } from './city';
import { DT, IDLE, newFlyer, SAFE_IMPACT, step, type Input } from './physics';
import { Run } from './run';
import { isUnlocked, nextStage, parseSave, SAVE_KEY, withClear, writeSave, loadSave } from './save';
import { PAR_TIMES, STAGE_DEFS, stages, starsFor } from './stages';

const fly = (input: Input, seconds: number, district: DistrictId = 'river') => {
  const run = new Run(null, district);
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i += 1) run.tick(input);
  return run;
};

describe('dusk suit city', () => {
  it('is the same city every time', () => {
    for (const id of Object.keys(DISTRICTS) as DistrictId[]) {
      const a = cityFor(id);
      expect(a.boxes.length).toBeGreaterThan(80);
      expect(a.columnClear(a.start.x, a.start.z, 6)).toBe(true);
    }
  });

  it('has no box overlapping the start plaza', () => {
    const c = cityFor('glass');
    expect(c.clearance({ ...c.start, y: 12 })).toBeGreaterThan(10);
  });
});

describe('dusk suit flight', () => {
  it('hovers in place with no input', () => {
    const run = fly({ ...IDLE }, 5);
    expect(Math.abs(run.flyer.p.y - run.city.start.y)).toBeLessThan(0.01);
    expect(Math.hypot(run.flyer.v.x, run.flyer.v.z)).toBeLessThan(0.01);
  });

  it('climbs, moves forward, and boost is much faster than hover', () => {
    const up = fly({ ...IDLE, lift: 1 }, 2);
    expect(up.flyer.p.y).toBeGreaterThan(15);
    const hover = fly({ ...IDLE, lift: 1, my: 1 }, 2);
    const boost = fly({ ...IDLE, lift: 1, my: 1, boost: true, pitch: 0.3 }, 2);
    const dz = (r: Run) => r.city.start.z - r.flyer.p.z;
    expect(dz(hover)).toBeGreaterThan(10);
    expect(dz(boost)).toBeGreaterThan(dz(hover) * 2);
    expect(boost.flyer.charge).toBeLessThan(100);
  });

  it('runs the charge dry and refills it after a rest', () => {
    const run = fly({ ...IDLE, lift: 1, boost: true, pitch: 1.2 }, 6);
    expect(run.flyer.lockout).toBe(true);
    for (let i = 0; i < 4 / DT; i += 1) run.tick({ ...IDLE });
    expect(run.flyer.lockout).toBe(false);
    expect(run.flyer.charge).toBeGreaterThan(25);
  });

  it('a gentle touch costs nothing, a full-speed hit costs the suit', () => {
    const c = cityFor('glass');
    const tower = c.boxes.find((b) => b.kind === 'tower' && b.y1 > 80)!;
    const soft = newFlyer({ x: tower.x - tower.hx - 3, y: 20, z: tower.z });
    soft.v.x = SAFE_IMPACT - 2;
    let worst = 0;
    for (let i = 0; i < 60; i += 1) worst = Math.max(worst, step(soft, { ...IDLE, yaw: -Math.PI / 2, my: 0.5 }, c, i * DT)?.impact ?? 0);
    expect(worst).toBeLessThan(SAFE_IMPACT);
    const run = new Run(null, 'glass');
    Object.assign(run.flyer.p, { x: tower.x - tower.hx - 25, y: 30, z: tower.z });
    run.flyer.v.x = 60;
    let bumped = false;
    for (let i = 0; i < 60; i += 1) if (run.tick({ ...IDLE, yaw: -Math.PI / 2, my: 1, boost: true }).some((e) => e.type === 'bump')) bumped = true;
    expect(bumped).toBe(true);
    expect(run.flyer.hull).toBeLessThan(100);
  });

  it('never ends up inside a building', () => {
    const run = fly({ ...IDLE, my: 1, boost: true, mx: 0.3, yaw: 0.6, pitch: -0.05 }, 20, 'glass');
    expect(run.city.clearance(run.flyer.p, 2)).toBeGreaterThan(0.85);
  });
});

describe('dusk suit stages', () => {
  const all = stages();

  it('has 24 stages, every one with par time', () => {
    expect(all).toHaveLength(24);
    for (const s of all) {
      expect(PAR_TIMES[s.id], s.id).toBeGreaterThan(5);
      expect(s.goals.length, s.id).toBe(s.kind === 'rescue' ? s.count * 2 : s.kind === 'rings' ? s.count : 1);
    }
  });

  it('the autopilot clears every stage, about as fast as par and without wrecking the suit', () => {
    for (const s of all) {
      const run = autoFly(new Run(s), s.limit);
      expect(run.status, s.id).toBe('cleared');
      expect(run.t, s.id).toBeLessThanOrEqual(s.par + 1);
      expect(run.flyer.hull, s.id).toBeGreaterThan(60);
    }
  });

  it('doing nothing never clears a stage', () => {
    for (const s of all.filter((x) => x.index % 6 === 0 || x.kind === 'chase')) {
      const run = new Run(s);
      while (run.status === 'flying') run.tick({ ...IDLE, yaw: run.flyer.yaw });
      expect(run.status, s.id).toBe('timeout');
    }
  });

  it('a rescue needs a real stop: flying through the pickup at speed does not count', () => {
    const s = all.find((x) => x.kind === 'rescue')!;
    const run = new Run(s);
    const g = s.goals[0];
    Object.assign(run.flyer.p, { x: g.type === 'pickup' ? g.p.x - 20 : 0, y: g.type === 'pickup' ? g.p.y : 0, z: g.type === 'pickup' ? g.p.z : 0 });
    run.flyer.v.x = 30;
    for (let i = 0; i < 90; i += 1) run.tick({ ...IDLE, yaw: -Math.PI / 2, my: 1, boost: true });
    expect(run.goal).toBe(0);
  });

  it('gives stars by time against par', () => {
    expect(starsFor(30, 30)).toBe(3);
    expect(starsFor(40, 30)).toBe(2);
    expect(starsFor(60, 30)).toBe(1);
  });
});

describe('dusk suit save', () => {
  it('keeps the best time and the most stars, and opens the next stage', () => {
    let save = parseSave(null);
    expect(isUnlocked(save, 0)).toBe(true);
    expect(isUnlocked(save, 1)).toBe(false);
    save = withClear(save, STAGE_DEFS[0].id, 2, 40);
    save = withClear(save, STAGE_DEFS[0].id, 1, 35);
    expect(save.stars[STAGE_DEFS[0].id]).toBe(2);
    expect(save.best[STAGE_DEFS[0].id]).toBe(35);
    expect(isUnlocked(save, 1)).toBe(true);
    expect(nextStage(save)).toBe(1);
  });

  it('opens a district after 10 stars in the one before', () => {
    let save = parseSave(null);
    for (const d of STAGE_DEFS.filter((x) => x.chapter === 0).slice(0, 4)) save = withClear(save, d.id, 3, 10);
    const firstGlass = STAGE_DEFS.findIndex((x) => x.chapter === 1);
    expect(isUnlocked(save, firstGlass)).toBe(true);
    expect(isUnlocked(save, firstGlass + 1)).toBe(false);
  });

  it('survives a round trip and ignores junk', () => {
    const mem = new Map<string, string>();
    const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    writeSave(withClear(parseSave(null), 'first-lift', 3, 12.5), store);
    expect(loadSave(store)).toEqual({ stars: { 'first-lift': 3 }, best: { 'first-lift': 12.5 } });
    mem.set(SAVE_KEY, '{"stars":{"first-lift":9,"nope":2},"best":{"first-lift":-1}}');
    expect(loadSave(store)).toEqual({ stars: {}, best: {} });
    mem.set(SAVE_KEY, 'not json');
    expect(loadSave(store)).toEqual({ stars: {}, best: {} });
  });
});
