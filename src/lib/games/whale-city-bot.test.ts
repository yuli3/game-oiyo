import { describe, expect, it } from 'vitest';
import {
  WHALE_STAGE_COUNT, applyWhaleAction, startWhaleRun, whaleChartTurn, whaleDailyStage, whaleGreedyTurn, whalePlayOut,
  whaleRandomRun, whaleRunScore, whaleSolve, whaleStage, whaleStars, type WhaleAction, type WhaleRun, type WhaleStage,
} from './whale-city';

// Bot proof (indie bar 8, "Bot clear" CI gate). Through the same rule functions the page uses:
//   - a solver bot brings every stage and 28 daily voyages to harbour;
//   - a planner that reads only the three waves on the sea chart does the same (the stages are fair);
//   - a greedy player who answers only the wave in front loses every chapter 2 and 3 voyage (they need look-ahead);
//   - random play clears under 10% of the time from stage 6 on.

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function playPlan(stage: WhaleStage, plan: readonly WhaleAction[]): WhaleRun {
  let run = startWhaleRun(stage);
  for (const a of plan) {
    const next = applyWhaleAction(stage, run, a);
    expect(next, `${stage.key} legal ${JSON.stringify(a)}`).not.toBe(run);
    run = next;
  }
  return run;
}

describe('city on a whale bot proof', () => {
  const stages = Array.from({ length: WHALE_STAGE_COUNT }, (_, i) => whaleStage(i + 1));

  it('a bot clears every stage through the same rule functions', () => {
    for (const s of stages) {
      const plan = whaleSolve(s);
      expect(plan, s.key).not.toBeNull();
      const run = playPlan(s, plan!);
      expect(run.phase, s.key).toBe('arrived');
      expect(whaleStars(run), s.key).toBeGreaterThanOrEqual(1);
      expect(whaleRunScore(run), s.key).toBeGreaterThan(500);
    }
  });

  it('a planner that sees only the three charted waves clears every stage', () => {
    for (const s of stages) expect(whalePlayOut(s, whaleChartTurn).phase, s.key).toBe('arrived');
  });

  it('greedy play (only the wave in front) clears chapter 1 but loses every chapter 2 and 3 voyage', () => {
    for (const s of stages) expect(whalePlayOut(s, whaleGreedyTurn).phase, s.key).toBe(s.chapter === 0 ? 'arrived' : 'lost');
  });

  it('random play fails at least sometimes, and clears under 10% of the time from stage 6', () => {
    const rand = mulberry(20261214);
    let late = 0;
    let lateTotal = 0;
    let fails = 0;
    for (const s of stages) {
      let clears = 0;
      for (let k = 0; k < 200; k += 1) if (whaleRandomRun(s, rand).phase === 'arrived') clears += 1;
      fails += 200 - clears;
      if (s.key === 's1') continue; // the tutorial: random play usually gets through
      expect(clears, s.key).toBeLessThan(200);
      if (Number(s.key.slice(1)) >= 6) {
        expect(clears / 200, s.key).toBeLessThan(0.1);
        late += clears;
        lateTotal += 200;
      }
    }
    expect(late / lateTotal).toBeLessThan(0.02);
    expect(fails / (200 * stages.length)).toBeGreaterThan(0.85);
  });

  it('builds a daily voyage from a local date, and the bot and the chart planner clear 28 of them', () => {
    for (let d = 1; d <= 28; d += 1) {
      const s = whaleDailyStage(`2027-02-${String(d).padStart(2, '0')}`)!;
      expect(s.waves).toHaveLength(13);
      expect(playPlan(s, whaleSolve(s)!).phase, s.key).toBe('arrived');
      expect(whalePlayOut(s, whaleChartTurn).phase, s.key).toBe('arrived');
      expect(whalePlayOut(s, whaleGreedyTurn).phase, s.key).toBe('lost');
    }
  });
});
