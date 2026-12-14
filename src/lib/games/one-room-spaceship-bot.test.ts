import { describe, expect, it } from 'vitest';
import {
  SHIP_STAGE_COUNT, SYSTEMS, advanceShip, launchShip, shipDailyStage, shipScore, shipSolve, shipStage, shipStars,
  startShipRun, stepShipBeat, takeStation, type ShipAction, type ShipRun, type ShipStage,
} from './one-room-spaceship';

// Bot proof (indie bar 8, "Bot clear" CI gate): a careful captain clears every stage with three stars through the
// same rule functions the page uses, and a captain who switches stations at random loses the ship.

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function fly(stage: ShipStage, plan: readonly ShipAction[]): ShipRun {
  let run = launchShip(stage, startShipRun(stage));
  while (run.phase === 'flying') {
    const moves = plan.filter((a) => a.b === run.beat);
    const before = run;
    run = advanceShip(stage, run, moves).run;
    expect(run.actions.length, `${stage.key} legal moves at beat ${before.beat}`).toBe(before.actions.length + moves.length);
  }
  return run;
}

/** A captain who now and then jumps to a station picked at random. */
function flyRandom(stage: ShipStage, rand: () => number, p: number): ShipRun {
  let run = launchShip(stage, startShipRun(stage));
  while (run.phase === 'flying') {
    if (rand() < p) run = takeStation(stage, run, SYSTEMS[Math.floor(rand() * SYSTEMS.length)]!);
    run = stepShipBeat(stage, run).run;
  }
  return run;
}

/** A captain who stays at the helm and only answers alarms: enough for the shakedown flights, not for later. */
function flyHelm(stage: ShipStage): ShipRun {
  let run = launchShip(stage, startShipRun(stage));
  while (run.phase === 'flying') {
    const alarm = stage.incidents.find((i) => i.due === run.beat + 1);
    run = stepShipBeat(stage, takeStation(stage, run, alarm ? alarm.system : 'thrust')).run;
  }
  return run;
}

describe('one-room spaceship bot proof', () => {
  const stages = Array.from({ length: SHIP_STAGE_COUNT }, (_, i) => shipStage(i + 1));

  it('a bot clears every stage with three stars through the same rule functions', () => {
    for (const s of stages) {
      const plan = shipSolve(s);
      expect(plan, s.key).not.toBeNull();
      const run = fly(s, plan!);
      expect(run.phase, s.key).toBe('won');
      expect(shipStars(run), s.key).toBe(3);
      expect(run.missed, s.key).toBe(0);
      expect(run.fixed, s.key).toBe(s.incidents.filter((i) => i.due <= run.beat).length);
      expect(shipScore(s, run), s.key).toBeGreaterThanOrEqual(100);
    }
  });

  it('random play loses the ship on every stage, and almost always overall', () => {
    const rand = mulberry(20261214);
    let fails = 0;
    let total = 0;
    for (const s of stages) {
      let stageFails = 0;
      for (let k = 0; k < 150; k += 1) if (flyRandom(s, rand, 0.3).phase === 'lost') stageFails += 1;
      expect(stageFails, s.key).toBeGreaterThan(100);
      fails += stageFails;
      total += 150;
    }
    expect(fails / total).toBeGreaterThan(0.9);
  });

  it('staying at the helm and only answering alarms clears stages 1-2 but loses stages 7-12', () => {
    for (const s of stages.slice(0, 2)) expect(flyHelm(s).phase, s.key).toBe('won');
    for (const s of stages.slice(6)) expect(flyHelm(s).phase, s.key).toBe('lost');
  });

  it('builds a daily from a local date, the same for everyone, and a bot clears a month of them', () => {
    for (let d = 1; d <= 31; d += 1) {
      const s = shipDailyStage(`2027-01-${String(d).padStart(2, '0')}`)!;
      expect(s.chapter, s.key).toBe(2);
      expect(s.breaks.length + s.storms.length, s.key).toBeGreaterThan(0);
      const run = fly(s, shipSolve(s)!);
      expect(run.phase, s.key).toBe('won');
    }
  });
});
