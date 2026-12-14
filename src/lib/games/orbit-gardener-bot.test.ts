import { describe, expect, it } from 'vitest';
import {
  GARDEN_STAGE_COUNT, canLaunch, canPlant, emptyPlan, gardenDailyStage, gardenScore, gardenStage, gardenStars, launchGarden,
  plantFlower, seedsLeft, solveGarden, type GardenPlan, type GardenStage,
} from './orbit-gardener';

// Bot proof (indie bar 8, "Bot clear" CI gate): a solver bot clears every stage and a month of dailies through the
// same rule functions the page uses (plantFlower one seed at a time, then launchGarden), and a player planting
// at random harvests less than a quarter of the time.

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Plants the solver's garden flower by flower, the way a player taps Plant. */
function playPlan(stage: GardenStage, target: GardenPlan): GardenPlan {
  let plan: GardenPlan = emptyPlan(stage);
  target.forEach((n, i) => {
    for (let k = 0; k < n; k += 1) {
      const next = plantFlower(stage, plan, i);
      expect(next, `${stage.key} legal plant on ${i}`).not.toBe(plan);
      plan = next;
    }
  });
  expect(canLaunch(stage, plan), stage.key).toBe(true);
  return plan;
}

/** A player who plants every seed on a random planet that still has room, then launches. */
function playRandom(stage: GardenStage, rand: () => number): GardenPlan {
  let plan: GardenPlan = emptyPlan(stage);
  while (seedsLeft(stage, plan) > 0) {
    const open = plan.flatMap((_, i) => (canPlant(stage, plan, i) ? [i] : []));
    plan = plantFlower(stage, plan, open[Math.floor(rand() * open.length)]!);
  }
  return plan;
}

describe('orbit gardener bot proof', () => {
  const stages = Array.from({ length: GARDEN_STAGE_COUNT }, (_, i) => gardenStage(i + 1));

  it('a bot clears every stage with three stars through the same rule functions', () => {
    for (const s of stages) {
      const target = solveGarden(s);
      expect(target, s.key).not.toBeNull();
      const outcome = launchGarden(s, playPlan(s, target!));
      expect(outcome.fate, s.key).toBe('harvest');
      expect(outcome.day).toBe(s.days);
      expect(gardenStars(s, outcome), s.key).toBe(3);
      expect(gardenScore(s, outcome)).toBeGreaterThanOrEqual(150);
    }
  });

  it('random planting harvests under 25% overall and never 40% of a stage', () => {
    const rand = mulberry(20261214);
    let wins = 0;
    let total = 0;
    for (const s of stages) {
      let stageWins = 0;
      for (let k = 0; k < 300; k += 1) if (launchGarden(s, playRandom(s, rand)).fate === 'harvest') stageWins += 1;
      expect(stageWins / 300, s.key).toBeLessThan(0.4);
      wins += stageWins;
      total += 300;
    }
    expect(wins / total).toBeLessThan(0.25);
    expect(wins).toBeGreaterThan(0);
  });

  it('builds a daily from a local date, the same for everyone, and a bot clears 30 of them', () => {
    const rand = mulberry(7);
    let wins = 0;
    for (let d = 1; d <= 30; d += 1) {
      const s = gardenDailyStage(`2027-01-${String(d).padStart(2, '0')}`)!;
      expect(gardenDailyStage(`2027-01-${String(d).padStart(2, '0')}`)).toBe(s);
      const outcome = launchGarden(s, playPlan(s, solveGarden(s)!));
      expect(outcome.fate, s.key).toBe('harvest');
      for (let k = 0; k < 40; k += 1) if (launchGarden(s, playRandom(s, rand)).fate === 'harvest') wins += 1;
    }
    expect(wins / (30 * 40)).toBeLessThan(0.25);
  });
});
