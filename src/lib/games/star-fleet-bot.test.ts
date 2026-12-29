import { describe, expect, it } from 'vitest';
import {
  STAR_FLEET_STAGE_COUNT,
  applyFleetAction,
  createSeededRng,
  generateStarFleetStage,
  playRandomFleetRun,
  ringCompletionRatio,
  solveStarFleetStage,
  startStarFleetRun,
  type FleetAction,
  type StarFleetRun,
  type StarFleetStageSpec,
} from './star-fleet';

// Bot proof (indie bar "Bot clear" CI gate, also auto-discovered by bot-coverage.test.ts):
// - The tactical solver bot reads only player-visible sector & hazard telemetry and clears
//   every stage (1..12) across multiple random seeds through the exact same rule functions.
// - Every clear completes the orbital ring (100%) and reorganizes the planet into a satellite belt.
// - Random/careless play fails reliably on mid-to-late stages so tactics genuinely matter.

function playActionsThroughRules(spec: StarFleetStageSpec, actions: readonly FleetAction[]): StarFleetRun {
  let run = startStarFleetRun(spec);
  for (const action of actions) {
    const next = applyFleetAction(spec, run, action);
    expect(next, `stage ${spec.stage} seed ${spec.seed} legal ${JSON.stringify(action)}`).not.toBe(run);
    run = next;
  }
  return run;
}

describe('star-fleet bot proof', () => {
  const sampleSeeds = [104729, 265443, 518273, 731907, 884219];

  it('a tactical bot clears all 12 randomized stages through the same rule functions', () => {
    for (let stage = 1; stage <= STAR_FLEET_STAGE_COUNT; stage += 1) {
      for (const seed of sampleSeeds) {
        const spec = generateStarFleetStage(stage, seed);
        const { actions } = solveStarFleetStage(spec);
        expect(actions.length, `stage ${stage} seed ${seed} produced plan`).toBeGreaterThan(0);
        const finalRun = playActionsThroughRules(spec, actions);
        expect(finalRun.phase, `stage ${stage} seed ${seed}`).toBe('belt_formed');
        expect(finalRun.beltFormed, `stage ${stage} seed ${seed}`).toBe(true);
        expect(ringCompletionRatio(finalRun), `stage ${stage} seed ${seed}`).toBe(1);
        expect(finalRun.stars, `stage ${stage} seed ${seed}`).toBeGreaterThanOrEqual(2);
        expect(finalRun.score, `stage ${stage} seed ${seed}`).toBeGreaterThan(800);
      }
    }
  });

  it('random careless play fails regularly and clears under 15% from stage 6 onward', () => {
    const rng = createSeededRng(20261229);
    let lateClears = 0;
    let lateRuns = 0;
    let totalFails = 0;
    const trialsPerStage = 80;

    for (let stage = 1; stage <= STAR_FLEET_STAGE_COUNT; stage += 1) {
      let stageClears = 0;
      for (let t = 0; t < trialsPerStage; t += 1) {
        const seed = 100000 + stage * 997 + t * 37;
        const spec = generateStarFleetStage(stage, seed);
        const run = playRandomFleetRun(spec, rng);
        if (run.phase === 'belt_formed') stageClears += 1;
        else totalFails += 1;
      }
      if (stage >= 2) {
        expect(stageClears, `stage ${stage} random play must fail at least sometimes`).toBeLessThan(trialsPerStage);
      }
      if (stage >= 6) {
        lateClears += stageClears;
        lateRuns += trialsPerStage;
        expect(stageClears / trialsPerStage, `stage ${stage} late random clear rate`).toBeLessThan(0.15);
      }
    }

    expect(lateClears / lateRuns).toBeLessThan(0.05);
    expect(totalFails / (trialsPerStage * STAR_FLEET_STAGE_COUNT)).toBeGreaterThan(0.7);
  });
});
