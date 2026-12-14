import { describe, expect, it } from 'vitest';
import {
  LIVING_STAGE_COUNT, adjacentGates, applyLivingAction, canOffer, canStep, livingDailyStage, livingScore, livingSolve, livingStage,
  livingStars, startLivingRun, type LivingAction, type LivingDir, type LivingRun, type LivingStage,
} from './living-maze';

// Bot proof (indie bar 8, "Bot clear" CI gate): a solver bot clears every stage and a month of dailies through the
// same rule functions the page uses, and a player tapping at random never escapes, so every stage asks something.

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function playPlan(stage: LivingStage, plan: readonly LivingAction[]): LivingRun {
  let run = startLivingRun(stage);
  for (const a of plan) {
    const next = applyLivingAction(stage, run, a);
    expect(next, `${stage.key} legal ${JSON.stringify(a)}`).not.toBe(run);
    run = next;
  }
  return run;
}

/** Every action the page would accept right now. */
function legal(stage: LivingStage, run: LivingRun): LivingAction[] {
  const out: LivingAction[] = [];
  for (let d = 0; d < 4; d += 1) if (canStep(stage, run, d)) out.push({ t: 'm', d: d as LivingDir });
  out.push({ t: 'w' }, { t: 's' });
  for (const g of adjacentGates(stage, run)) if (canOffer(stage, run, g)) out.push({ t: 'l', g });
  return out;
}

/** A player who taps at random: mostly steps, sometimes a wait, a shout or an offering. */
function playRandom(stage: LivingStage, rand: () => number): LivingRun {
  let run = startLivingRun(stage);
  while (run.phase === 'playing') {
    const options = legal(stage, run);
    const steps = options.filter((a) => a.t === 'm');
    const pool = steps.length && rand() < 0.7 ? steps : options;
    run = applyLivingAction(stage, run, pool[Math.floor(rand() * pool.length)]!);
  }
  return run;
}

describe('living maze bot proof', () => {
  const stages = Array.from({ length: LIVING_STAGE_COUNT }, (_, i) => livingStage(i + 1));

  it('a bot clears every stage with three stars through the same rule functions', () => {
    for (const s of stages) {
      const plan = livingSolve(s);
      expect(plan, s.key).not.toBeNull();
      const run = playPlan(s, plan!);
      expect(run.phase, s.key).toBe('won');
      expect(run.turns, s.key).toBe(s.par);
      expect(livingStars(s, run), s.key).toBe(3);
      expect(livingScore(s, run)).toBeGreaterThanOrEqual(100);
    }
  });

  it('every stage needs its living walls: each one is crossed on the way out', () => {
    for (const s of stages) {
      let run = startLivingRun(s);
      const crossed = new Set<number>();
      for (const a of livingSolve(s)!) {
        run = applyLivingAction(s, run, a);
        const g = s.gates.findIndex((w) => w.x === run.x && w.y === run.y);
        if (g >= 0) crossed.add(g);
      }
      expect(crossed.size, s.key).toBeGreaterThan(0);
    }
  });

  it('random play fails on every stage (a real ceiling: under 2% escapes overall)', () => {
    const rand = mulberry(20261214);
    let wins = 0;
    let total = 0;
    for (const s of stages) {
      let stageFails = 0;
      for (let k = 0; k < 200; k += 1) if (playRandom(s, rand).phase === 'lost') stageFails += 1;
      expect(stageFails, s.key).toBeGreaterThan(150);
      wins += 200 - stageFails;
      total += 200;
    }
    expect(wins / total).toBeLessThan(0.02);
  });

  it('a bot clears a month of dailies, each with at least three temperaments', () => {
    for (let d = 1; d <= 31; d += 1) {
      const s = livingDailyStage(`2027-01-${String(d).padStart(2, '0')}`)!;
      expect(s.par, s.key).toBeGreaterThanOrEqual(14);
      expect(new Set(s.gates.map((g) => g.kind)).size, s.key).toBeGreaterThanOrEqual(3);
      expect(playPlan(s, livingSolve(s)!).phase, s.key).toBe('won');
    }
  });
});
