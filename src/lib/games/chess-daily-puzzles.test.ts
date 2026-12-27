import { describe, expect, it } from 'vitest';
import {
  DAILY_CHESS_PUZZLES,
  getDailyChessPuzzle,
  isDailyChessSolution,
} from './chess-daily-puzzles';

describe('daily chess tactical puzzles', () => {
  it('returns the same puzzle on the same calendar day and cycles cleanly', () => {
    const a = new Date(2026, 11, 28, 8, 0);
    const b = new Date(2026, 11, 28, 22, 30);
    const c = new Date(2026, 11, 29, 0, 5);
    expect(getDailyChessPuzzle(a).id).toBe(getDailyChessPuzzle(b).id);
    expect(getDailyChessPuzzle(a).id).not.toBe(getDailyChessPuzzle(c).id);
  });

  it('validates UCI solutions for every puzzle in the pool', () => {
    expect(DAILY_CHESS_PUZZLES.length).toBeGreaterThanOrEqual(7);
    for (const p of DAILY_CHESS_PUZZLES) {
      expect(isDailyChessSolution(p, p.bestMoveUci)).toBe(true);
      expect(isDailyChessSolution(p, p.bestMoveUci.toUpperCase())).toBe(true);
      expect(isDailyChessSolution(p, 'a2a3')).toBe(false);
    }
  });
});
