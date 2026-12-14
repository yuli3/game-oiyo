import {describe,it,expect} from 'vitest';
import {createOrbitGarden,plantOrbit,launchOrbit,stepOrbit,orbitClearance,orbitRadius} from './orbit-gardener';
describe('orbit gardener',()=>{
 it('sustains all three missions with two flowers on each planet',()=>{for(let mission=0;mission<3;mission++){let s=createOrbitGarden(mission);for(let p=0;p<3;p++)s=plantOrbit(plantOrbit(s,p,1),p,1);expect(orbitClearance(s)).toBeGreaterThan(0);s=launchOrbit(s);while(s.phase==='running')s=stepOrbit(s);expect(s.phase).toBe('balanced');expect(s.day).toBe(s.target);expect(s.planets.every(p=>p.health===100)).toBe(true);expect(stepOrbit(s)).toBe(s);}});
 it('detects a later collision between initially separated planets',()=>{let s=createOrbitGarden();for(const [p,n] of [[0,2],[1,7],[2,2]] as const)for(let i=0;i<n;i++)s=plantOrbit(s,p,1);s={...s,planets:s.planets.map((p,i)=>({...p,angle:i===1?.5:0}))};s=launchOrbit(s);expect(s.phase).toBe('running');while(s.phase==='running')s=stepOrbit(s);expect(s.phase).toBe('collision');expect(s.day).toBe(28);});
 it('withers an underplanted ecosystem and stops simulation',()=>{let s=launchOrbit(createOrbitGarden());for(let i=0;i<40;i++)s=stepOrbit(s);expect(s.phase).toBe('withered');expect(s.day).toBe(20);});
 it('detects an overcrowded orbit at launch',()=>{let s=createOrbitGarden();for(let i=0;i<8;i++)s=plantOrbit(s,1,1);expect(orbitClearance(s)).toBeLessThan(0);expect(launchOrbit(s).phase).toBe('collision');});
 it('conserves seeds on pruning and rejects invalid or exhausted planting',()=>{let s=createOrbitGarden(2);const original=s;expect(plantOrbit(s,NaN,1)).toBe(s);expect(plantOrbit(s,0,-1)).toBe(s);s=plantOrbit(plantOrbit(s,0,1),0,-1);expect(s).toEqual(original);for(let i=0;i<8;i++)s=plantOrbit(s,0,1);expect(s.seeds).toBe(0);expect(plantOrbit(s,1,1)).toBe(s);expect(orbitRadius(s.planets[0]!)).toBe(32);});
 it('prevents changing plants during an expedition and normalizes mission input',()=>{const s=launchOrbit(createOrbitGarden());expect(plantOrbit(s,0,1)).toBe(s);expect(launchOrbit(s)).toBe(s);expect(createOrbitGarden(NaN)).toEqual(createOrbitGarden());});
 it('replays identical daily positions without mutating the starting state',()=>{const initial=createOrbitGarden();const a=stepOrbit(launchOrbit(initial)),b=stepOrbit(launchOrbit(initial));expect(a).toEqual(b);expect(initial.day).toBe(0);expect(initial.planets[0]!.angle).toBe(0);});
});

// ─── v2 stage game (2026-12-14) ───────────────────────────────────────────────────────────────────────────────────
import { readFileSync } from 'node:fs';
import {
  GARDEN_RECIPES, GARDEN_STAGE_COUNT, GARDEN_SUN, MIDNIGHT_GREENHOUSE, canLaunch, canPlant, emptyPlan, gardenDailyStage,
  gardenLuck, gardenPlans, gardenReach, gardenScore, gardenStage, gardenStars, isGardenPlan, launchGarden, orbitsOverlap,
  plantFlower, pruneFlower, resumeGarden, scorchedWorlds, seedsLeft, solveGarden, struckWorlds, worldHealth, worldOrbit, worldPosition,
  worldSize, worldSpeed, type GardenPlan, type GardenStage,
} from './orbit-gardener';

function plantAll(stage: GardenStage, target: GardenPlan): GardenPlan {
  let plan: GardenPlan = emptyPlan(stage);
  target.forEach((n, i) => { for (let k = 0; k < n; k += 1) plan = plantFlower(stage, plan, i); });
  return plan;
}

describe('orbit gardener stages', () => {
  const stages = Array.from({ length: GARDEN_STAGE_COUNT }, (_, i) => gardenStage(i + 1));

  it('keeps the prototype rule: each flower pulls the orbit 6 closer and grows the planet', () => {
    const w = stages[0]!.worlds[0]!;
    expect(worldOrbit(w, 0)).toBe(80);
    expect(worldOrbit(w, 2)).toBe(68);
    expect(worldSize(0)).toBe(8);
    expect(worldSize(3)).toBe(11);
    // A tighter orbit runs faster.
    expect(worldSpeed(w, 4)).toBeGreaterThan(worldSpeed(w, 0));
    const p = worldPosition(w, 2, 0);
    expect(Math.hypot(p.x, p.y)).toBeCloseTo(68, 6);
  });

  it('stage 1 is the prototype garden: two flowers on each planet is the one harvest', () => {
    const s = stages[0]!;
    expect(s.seeds).toBe(6);
    expect(s.wins).toBe(1);
    expect(solveGarden(s)).toEqual([2, 2, 2]);
    expect(launchGarden(s, [2, 2, 2]).fate).toBe('harvest');
    const withered = launchGarden(s, [4, 2, 0]);
    expect(withered.fate).toBe('withered');
    expect(withered.day).toBe(20);
    expect(withered.culprits).toEqual([2]);
  });

  it('health rises with enough flowers and falls without them', () => {
    const w = stages[0]!.worlds[0]!;
    expect(worldHealth(w, 2, 0)).toBe(40);
    expect(worldHealth(w, 2, 100)).toBe(100);
    expect(worldHealth(w, 1, 10)).toBe(20);
    expect(worldHealth(w, 1, 30)).toBe(0);
  });

  it('generates every stage the same way each time, on its recipe and its curve', () => {
    stages.forEach((s, i) => {
      const r = GARDEN_RECIPES[i]!;
      expect(gardenStage(i + 1)).toBe(s);
      expect(s.key).toBe(`s${i + 1}`);
      expect(s.chapter).toBe(Math.floor(i / 4));
      expect(s.days).toBe(r.days);
      expect(s.wins, s.key).toBeGreaterThanOrEqual(1);
      expect(s.wins, s.key).toBeLessThanOrEqual(r.maxWins);
      expect(s.best, s.key).toBeGreaterThanOrEqual(i === 0 ? 0 : 2);
      expect(gardenLuck(s), s.key).toBeLessThanOrEqual(r.luck);
      expect(s.worlds.every((w) => w.need >= 1 && w.cap > w.need)).toBe(true);
      expect(s.belt !== null).toBe(r.belt);
      expect(s.scorch > GARDEN_SUN).toBe(r.scorch !== null);
    });
    // The curve: the last chapter asks for more seeds than the first and allows fewer harvests.
    const seeds = (c: number) => stages.slice(c * 4, c * 4 + 4).reduce((t, s) => t + s.seeds, 0);
    expect(seeds(3)).toBeGreaterThan(seeds(0));
    expect(Math.max(...stages.slice(12).map((s) => s.wins))).toBeLessThanOrEqual(4);
  });

  it('each chapter rule matters where it first appears', () => {
    for (const s of stages) {
      const results = gardenPlans(s).map((p) => ({ p, o: launchGarden(s, p) }));
      if (s.scorch > GARDEN_SUN) expect(results.some((r) => r.o.fate === 'scorched' && launchGarden({ ...s, scorch: GARDEN_SUN }, r.p).fate === 'harvest'), s.key).toBe(true);
      if (s.belt) expect(results.some((r) => r.o.fate === 'struck' && launchGarden({ ...s, belt: null }, r.p).fate === 'harvest'), s.key).toBe(true);
      if (s.chapter === 3) {
        // Close passes: every harvest needs two orbits that overlap and slip past by timing.
        for (const r of results.filter((x) => x.o.fate === 'harvest')) expect([[0, 1], [0, 2], [1, 2]].some(([a, b]) => orbitsOverlap(s, r.p, a!, b!)), s.key).toBe(true);
      }
    }
  });

  it('plants and prunes within seeds and caps, and refuses illegal moves with the same plan', () => {
    const s = stages[4]!;
    let plan: GardenPlan = emptyPlan(s);
    expect(pruneFlower(s, plan, 0)).toBe(plan);
    expect(plantFlower(s, plan, 3)).toBe(plan);
    expect(plantFlower(s, plan, NaN)).toBe(plan);
    expect(canLaunch(s, plan)).toBe(false);
    for (let k = 0; k < s.worlds[0]!.cap; k += 1) plan = plantFlower(s, plan, 0);
    expect(plan[0]).toBe(Math.min(s.worlds[0]!.cap, s.seeds));
    expect(plantFlower(s, plan, 0)).toBe(plan);
    plan = pruneFlower(s, plan, 0);
    expect(plan[0]).toBe(s.worlds[0]!.cap - 1);
    while (seedsLeft(s, plan) > 0) plan = plantFlower(s, plan, [1, 2].find((i) => canPlant(s, plan, i)) ?? 0);
    expect(canLaunch(s, plan)).toBe(true);
    expect(plantFlower(s, plan, 1)).toBe(plan);
    expect(isGardenPlan(s, plan)).toBe(true);
    expect(isGardenPlan(s, [99, 0, 0])).toBe(false);
    expect(isGardenPlan(s, [1, 1])).toBe(false);
    expect(isGardenPlan(s, 'x')).toBe(false);
  });

  it('fails at launch for the scorch line and the belt, naming the planets', () => {
    for (const s of stages) {
      for (const p of gardenPlans(s)) {
        const o = launchGarden(s, p);
        if (o.fate === 'scorched') { expect(o.culprits).toEqual(scorchedWorlds(s, p)); expect(o.day).toBe(0); }
        if (o.fate === 'struck') { expect(scorchedWorlds(s, p)).toEqual([]); expect(o.culprits).toEqual(struckWorlds(s, p)); }
      }
    }
  });

  it('detects a collision mid-run, with the pair and the day, and planets that never line up still pass', () => {
    let collisions = 0;
    let timed = 0;
    for (const s of stages) {
      for (const p of gardenPlans(s)) {
        const o = launchGarden(s, p);
        if (o.fate === 'collision') {
          collisions += 1;
          const [a, b] = o.culprits as [number, number];
          const pa = worldPosition(s.worlds[a]!, p[a]!, o.day);
          const pb = worldPosition(s.worlds[b]!, p[b]!, o.day);
          expect(Math.hypot(pa.x - pb.x, pa.y - pb.y)).toBeLessThanOrEqual(worldSize(p[a]!) + worldSize(p[b]!));
        }
        if (o.fate === 'harvest' && [[0, 1], [0, 2], [1, 2]].some(([a, b]) => orbitsOverlap(s, p, a!, b!))) timed += 1;
      }
    }
    expect(collisions).toBeGreaterThan(20);
    expect(timed).toBeGreaterThan(4);
  });

  it('scores and stars a harvest by its closest pass, and nothing for a failure', () => {
    for (const s of stages) {
      const best = launchGarden(s, solveGarden(s)!);
      expect(best.pass, s.key).toBe(s.best);
      expect(gardenStars(s, best)).toBe(3);
      expect(gardenScore(s, best)).toBeGreaterThanOrEqual(150);
      expect(gardenStars(s, { ...best, pass: Math.ceil(s.best / 2) - 1 })).toBe(s.best >= 2 ? 1 : 3);
    }
    const s = stages[0]!;
    const lost = launchGarden(s, [6, 0, 0]);
    expect(lost.fate).not.toBe('harvest');
    expect(gardenStars(s, lost)).toBe(0);
    expect(gardenScore(s, lost)).toBe(0);
  });

  it('plays the same garden the same way every time', () => {
    const s = stages[13]!;
    const p = plantAll(s, solveGarden(s)!);
    expect(launchGarden(s, p)).toEqual(launchGarden(s, p));
  });

  it('builds a daily from a local date only', () => {
    expect(gardenDailyStage('2026-13-01')).toBeNull();
    expect(gardenDailyStage('20261214')).toBeNull();
    const a = gardenDailyStage('2026-12-14')!;
    expect(a.key).toBe('d2026-12-14');
    expect(gardenDailyStage('2026-12-14')).toBe(a);
    expect(a.chapter).toBe(3);
  });

  it('fits everything inside the board', () => {
    for (const s of stages) expect(gardenReach(s), s.key).toBeLessThanOrEqual(240);
  });

  it('keeps the midnight-greenhouse palette equal to the theme tokens', () => {
    const css = readFileSync('src/styles/global.css', 'utf8');
    for (const [name, hex] of Object.entries(MIDNIGHT_GREENHOUSE)) expect(css, name).toContain(`--color-greenhouse-${name}: ${hex};`);
  });
});

describe('orbit gardener resume', () => {
  it('a garden saved mid-orbit resumes the same outcome, skipping near misses already passed', () => {
    for (let n = 1; n <= GARDEN_STAGE_COUNT; n += 1) {
      const stage = gardenStage(n);
      for (const plan of gardenPlans(stage)) {
        if (!canLaunch(stage, plan)) continue;
        const o = launchGarden(stage, plan);
        for (const d of [0, 1, Math.floor(o.day / 2), Math.ceil(o.day) - 1]) {
          const r = resumeGarden(stage, plan, d);
          if (d < 0 || d >= o.day) { expect(r).toBeNull(); continue; }
          expect(r?.outcome).toEqual(o);
          expect(r?.announced).toBe(d > 0 ? o.passes.filter((p) => p.day <= d).length : 0);
        }
        expect(resumeGarden(stage, plan, Math.ceil(o.day))).toBeNull();
      }
    }
  });

  it('refuses a garden that cannot launch or a bad day', () => {
    const stage = gardenStage(1);
    expect(resumeGarden(stage, emptyPlan(stage), 3)).toBeNull();
    const plan = plantAll(stage, [2, 2, 2]);
    expect(resumeGarden(stage, plan, 1.5)).toBeNull();
    expect(resumeGarden(stage, plan, -1)).toBeNull();
    expect(resumeGarden(stage, plan, 5)?.outcome.fate).toBe('harvest');
  });
});
