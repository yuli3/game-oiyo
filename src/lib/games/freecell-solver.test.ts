import { describe, expect, it } from 'vitest';
import { isFreeCellWon, moveFreeCellCards, type FreeCellState } from './freecell';
import { FREECELL_MAX_DEAL, createNumberedFreeCellDeal, dailyFreeCellDeal, isValidFreeCellDeal } from './freecell-deals';
import { freeCellHint, solveFreeCell } from './freecell-solver';

const short = (state: FreeCellState, row: number) =>
  state.tableau.map((pile) => `${pile[row].value}${pile[row].suit[0].toUpperCase()}`).join(' ');

function replay(state: FreeCellState, moves: ReturnType<typeof solveFreeCell> & { solved: true }) {
  let current = state;
  for (const move of moves.moves) {
    const result = moveFreeCellCards(current, move.source, move.destination);
    if (!result.ok) throw new Error(`illegal solver move: ${result.reason}`);
    current = result.state;
  }
  return current;
}

describe('numbered FreeCell deals', () => {
  it('matches the classic numbering for deal #1 and #617', () => {
    const one = createNumberedFreeCellDeal(1);
    expect(short(one, 0)).toBe('JD 2D 9H JC 5D 7H 7C 5H');
    expect(short(one, 1)).toBe('KD KC 9S 5S AD QC KH 3H');
    expect(one.tableau.map((pile) => pile.length)).toEqual([7, 7, 7, 7, 6, 6, 6, 6]);
    expect(short(createNumberedFreeCellDeal(617), 0)).toBe('7D AD 5C 3S 5S 8C 2D AH');
  });

  it('deals all 52 cards once and rejects deal numbers outside the range', () => {
    const ids = createNumberedFreeCellDeal(31465).tableau.flat().map((card) => card.id);
    expect(new Set(ids).size).toBe(52);
    expect(isValidFreeCellDeal(0)).toBe(false);
    expect(isValidFreeCellDeal(FREECELL_MAX_DEAL + 1)).toBe(false);
    expect(isValidFreeCellDeal(1.5)).toBe(false);
    expect(() => createNumberedFreeCellDeal(0)).toThrow(RangeError);
  });

  it('gives the same daily deal all day in local time and a different one tomorrow', () => {
    const morning = dailyFreeCellDeal(new Date(2026, 11, 7, 0, 5));
    const night = dailyFreeCellDeal(new Date(2026, 11, 7, 23, 55));
    const tomorrow = dailyFreeCellDeal(new Date(2026, 11, 8, 9, 0));
    expect(morning).toBe(night);
    expect(tomorrow).not.toBe(morning);
    expect(isValidFreeCellDeal(morning)).toBe(true);
  });
});

describe('FreeCell solver', () => {
  it('solves the first 40 numbered deals with moves that the game rules accept', () => {
    for (let deal = 1; deal <= 40; deal += 1) {
      const start = createNumberedFreeCellDeal(deal);
      const result = solveFreeCell(start, { maxNodes: 120_000 });
      expect(result.solved, `deal ${deal}`).toBe(true);
      if (result.solved) expect(isFreeCellWon(replay(start, result))).toBe(true);
    }
  });

  it('does not claim the famous unsolvable deal #11982', () => {
    const result = solveFreeCell(createNumberedFreeCellDeal(11982), { maxNodes: 120_000 });
    expect(result.solved).toBe(false);
  });

  it('hints a legal first move that keeps the game winnable', () => {
    const start = createNumberedFreeCellDeal(7);
    const hint = freeCellHint(start);
    expect(hint && hint !== 'unsolvable').toBeTruthy();
    if (!hint || hint === 'unsolvable') return;
    expect(hint.auto).toBe(false);
    const next = moveFreeCellCards(start, hint.source, hint.destination);
    expect(next.ok).toBe(true);
    if (next.ok) expect(solveFreeCell(next.state, { maxNodes: 120_000 }).solved).toBe(true);
  });
});
