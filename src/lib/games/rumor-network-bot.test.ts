import { describe, expect, it } from 'vitest';
import {
  RUMOR_STAGE_COUNT, applyRumorAction, canCheckRumor, checkRumor, rumorChoices, rumorDailyStage, rumorRunScore, rumorSolve,
  rumorStage, rumorStars, sendRumor, startRumorRun, type RumorAction, type RumorRun, type RumorStage,
} from './rumor-network';

// Bot proof (indie bar 8, "Bot clear" CI gate): a solver bot clears every stage through the same rule functions
// the page uses, and a player tapping at random fails on every stage.

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function playPlan(stage: RumorStage, plan: readonly RumorAction[]): RumorRun {
  let run = startRumorRun(stage);
  for (const a of plan) {
    const next = applyRumorAction(stage, run, a);
    expect(next, `${stage.key} legal ${JSON.stringify(a)}`).not.toBe(run);
    run = next;
  }
  return run;
}

/** A player who taps at random: any next person, or (now and then) a check of a bent fact where it is allowed. */
function playRandom(stage: RumorStage, rand: () => number): RumorRun {
  let run = startRumorRun(stage);
  while (run.phase === 'playing') {
    const checks = [0, 1, 2].filter((f) => canCheckRumor(stage, run, f));
    if (checks.length && rand() < 0.5) run = checkRumor(stage, run, checks[Math.floor(rand() * checks.length)]!);
    else { const next = rumorChoices(stage, run); run = sendRumor(stage, run, next[Math.floor(rand() * next.length)]!); }
  }
  return run;
}

describe('rumor network bot proof', () => {
  const stages = Array.from({ length: RUMOR_STAGE_COUNT }, (_, i) => rumorStage(i + 1));

  it('a bot clears every stage with three stars through the same rule functions', () => {
    for (const s of stages) {
      const plan = rumorSolve(s);
      expect(plan, s.key).not.toBeNull();
      const run = playPlan(s, plan!);
      expect(run.phase, s.key).toBe('won');
      expect(rumorStars(s, run), s.key).toBe(3);
      expect(run.checksUsed).toBe(s.par);
      expect(run.path.length - 1).toBe(s.minHops);
      expect(rumorRunScore(s, run)).toBeGreaterThanOrEqual(100);
    }
  });
  it('random play fails on every stage, and most of the time overall', () => {
    const rand = mulberry(20261208);
    let fails = 0;
    let total = 0;
    for (const s of stages) {
      let stageFails = 0;
      for (let k = 0; k < 200; k += 1) if (playRandom(s, rand).phase === 'lost') stageFails += 1;
      expect(stageFails, s.key).toBeGreaterThan(40);
      fails += stageFails;
      total += 200;
    }
    expect(fails / total).toBeGreaterThan(0.55);
  });
  it('builds a daily from a local date, the same for everyone, and a bot clears a month of them', () => {
    expect(rumorDailyStage('2026-13-01')).toBeNull();
    expect(rumorDailyStage('20261208')).toBeNull();
    const a = rumorDailyStage('2026-12-08')!;
    expect(rumorDailyStage('2026-12-08')).toEqual(a);
    expect(a.key).toBe('d2026-12-08');
    for (let d = 1; d <= 31; d += 1) {
      const s = rumorDailyStage(`2027-01-${String(d).padStart(2, '0')}`)!;
      expect(s.par, s.key).toBeGreaterThanOrEqual(2);
      expect(playPlan(s, rumorSolve(s)!).phase, s.key).toBe('won');
    }
  });
});
