import { describe, expect, it } from 'vitest';
import { playTents, playMinesweeper, playAim, AIM_BOTS, percentile } from './difficulty-autoplay';
import { TENTS_STAGE_COUNT, tentsStagePuzzle } from '../tents-stages';
import { validateTents } from '../tents';
import { MINESWEEPER_STAGE_COUNT, createMinesweeperStageBoard, minesweeperStageDifficulty } from '../minesweeper-stages';
import { createEmptyBoard, revealMinesweeperCell } from '../minesweeper';
import { AIM_COURSE } from '../aim-trainer';
import { sampleVariants } from '../stage-variety';

describe('difficulty autoplay', () => {
  it('solves every tents stage and all eight actual replay layouts from clues', () => {
    for (let stage = 0; stage < TENTS_STAGE_COUNT; stage++) {
      for (let variant = 0; variant < 8; variant++) {
        const puzzle = tentsStagePuzzle(stage, variant);
        const before = JSON.stringify(puzzle);
        const play = playTents(puzzle, stage * 8 + variant);
        expect({ stage, variant, status: play.status }).toEqual({ stage, variant, status: 'won' });
        expect(validateTents(play.tents, puzzle).complete).toBe(true);
        expect(JSON.stringify(puzzle)).toBe(before);
      }
    }
  });

  it('distinguishes an impossible puzzle from a search that ran out of budget', () => {
    expect(playTents({ size: 2, trees: [[0, 0]], rowHints: [2, 0], colHints: [1, 1] }, 1).status).toBe('stalled');
    expect(playTents(tentsStagePuzzle(49), 1, 1).status).toBe('budget');
  });

  it('clears every minesweeper stage with hints across reproducible replay seeds', () => {
    for (let stage = 0; stage < MINESWEEPER_STAGE_COUNT; stage++) {
      for (const seed of [0, ...sampleVariants(8, 15)]) {
        const start = createMinesweeperStageBoard(stage, seed);
        const before = JSON.stringify(start.board);
        expect(start.verified, `stage ${stage + 1}, seed ${seed}`).toBe(true);
        expect(playMinesweeper(start.board, minesweeperStageDifficulty(stage).mineCount).status).toBe('won');
        expect(JSON.stringify(start.board)).toBe(before);
      }
    }
  });

  it('recognizes an opening that already won and a position without information', () => {
    const board = createEmptyBoard(3, 3);
    expect(playMinesweeper(board, 0).status).toBe('stalled');
    expect(playMinesweeper(revealMinesweeperCell(board, 1, 1).board, 0)).toEqual({ status: 'won', moves: 0 });
  });

  it('plays every aim stage with the fast motor model and actual score rules', () => {
    for (const stage of AIM_COURSE) {
      for (const seed of sampleVariants(8, 15)) {
        const play = playAim(stage, seed, AIM_BOTS.ceiling);
        expect(play.passed, JSON.stringify({ stage, seed, play })).toBe(true);
        expect(play.simulatedMs).toBe(30000);
        expect(playAim(stage, seed, AIM_BOTS.ceiling)).toEqual(play);
      }
    }
  });

  it('can fail with a slow bot, so passing is not hardcoded', () => {
    for (const stage of AIM_COURSE) {
      expect(playAim(stage, 15, { reactionMs: 10000, pixelsPerMs: 0.01, errorPx: 300 }).passed).toBe(false);
    }
  });

  it('reports nearest-rank median and p95 without mutating the samples', () => {
    const values = [10, 1, 3, 2, 20];
    expect(percentile(values, 0.5)).toBe(3);
    expect(percentile(values, 0.95)).toBe(20);
    expect(values).toEqual([10, 1, 3, 2, 20]);
    expect(() => percentile([], 0.5)).toThrow(RangeError);
    expect(() => percentile(values, 1.1)).toThrow(RangeError);
  });
});
