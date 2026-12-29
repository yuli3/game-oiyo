import { describe, expect, it } from 'vitest';
import {
  STAR_FLEET_STAGE_COUNT,
  createSeededRng,
  generateStarFleetStage,
  playGreedyFleetRun,
  playRandomFleetRun,
  replayFleetActions,
  solveStarFleetStage,
} from './star-fleet';

// 봇 증명: 화면에 보이는 정보만으로 짠 최단 계획을 플레이어와 같은 규칙 함수로 둔다.
const SEEDS = Array.from({ length: 12 }, (_, i) => 104729 + i * 65537);

describe('star-fleet bot proof', () => {
  it('어떤 판이든 최단 턴, 무피해, S등급으로 깰 수 있다', () => {
    for (let stage = 1; stage <= STAR_FLEET_STAGE_COUNT; stage += 1) {
      for (const seed of SEEDS) {
        const spec = generateStarFleetStage(stage, seed);
        const { run, actions } = solveStarFleetStage(spec);
        const at = `stage ${stage} seed ${seed}`;
        expect(run.phase, at).toBe('belt_formed');
        expect(run.pulse, at).toBe(spec.par);
        expect(run.damageTaken, at).toBe(0);
        expect([run.rank, run.stars], at).toEqual(['S', 3]);
        expect(replayFleetActions(spec, actions), at).toEqual(run);
      }
    }
  });

  it('뒤로 갈수록 눈앞의 가까운 칸만 고르거나 아무 칸이나 눌러서는 깨지 못한다', () => {
    const rng = createSeededRng(20261229);
    const rate = (stage: number, play: 'greedy' | 'random') =>
      SEEDS.filter((seed) => {
        const spec = generateStarFleetStage(stage, seed);
        return (play === 'greedy' ? playGreedyFleetRun(spec) : playRandomFleetRun(spec, rng)).phase === 'belt_formed';
      }).length / SEEDS.length;

    expect(rate(1, 'greedy')).toBe(1);
    expect(rate(1, 'random')).toBeGreaterThan(0.8);
    const late = [9, 10, 11, 12];
    expect(late.reduce((sum, s) => sum + rate(s, 'greedy'), 0) / late.length).toBeLessThan(0.5);
    expect(late.reduce((sum, s) => sum + rate(s, 'random'), 0) / late.length).toBeLessThan(0.05);
  });
});
