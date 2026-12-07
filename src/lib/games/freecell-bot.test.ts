import { describe, expect, it } from 'vitest';
import { findSafeFoundationMove, isFreeCellWon, moveFreeCellCards, type FreeCellDestination, type FreeCellSource, type FreeCellState } from './freecell';
import { createNumberedFreeCellDeal, dailyFreeCellDeal } from './freecell-deals';
import { solveFreeCell } from './freecell-solver';
import { freeCellRunStart, freeCellTryMove, slotToDestination, type FreeCellSlot } from './freecell-table';

// A bot that plays only through the keyboard grid's rule: pick a pile (a column picks its whole run),
// then pick a destination; the table moves the longest tail that fits. It asks the solver for a line,
// follows it, and asks again whenever the table's choice differs from the solver's.
function settle(state: FreeCellState): FreeCellState {
  for (;;) {
    const move = findSafeFoundationMove(state);
    if (!move) return state;
    const result = moveFreeCellCards(state, move.source, move.destination);
    if (!result.ok) return state;
    state = result.state;
  }
}

function playThroughGrid(deal: number): { won: boolean; picks: number } {
  let state = settle(createNumberedFreeCellDeal(deal)); // the table collects safe cards after the deal lands
  let picks = 0;
  for (let solves = 0; solves < 20 && !isFreeCellWon(state); solves++) {
    const line = solveFreeCell(state, { maxNodes: 200_000 });
    if (!line.solved) return { won: false, picks };
    for (const move of line.moves.filter((m) => !m.auto)) {
      const { source, destination } = move;
      if (source.type === 'foundation') return { won: false, picks };
      const pick = source.type === 'tableau' ? { ...source, cardIndex: freeCellRunStart(state, source.index) } : source;
      const slot: FreeCellSlot = destination.type === 'tableau' ? { type: 'tableau', index: destination.index, cardIndex: null } : destination;
      const planned = freeCellTryMove(state, pick, slotToDestination(slot));
      if (!planned) return { won: false, picks };
      picks += 1;
      const intended = moveFreeCellCards(state, source, destination);
      state = settle(planned.state);
      if (!intended.ok || JSON.stringify(settle(intended.state)) !== JSON.stringify(state)) break;
    }
  }
  return { won: isFreeCellWon(state), picks };
}

describe('FreeCell bot through the keyboard grid', () => {
  it("clears today's deal and deals 1-30", () => {
    for (const deal of [dailyFreeCellDeal(new Date(2026, 11, 7)), ...Array.from({ length: 30 }, (_, i) => i + 1)]) {
      const run = playThroughGrid(deal);
      expect(run.won, `deal ${deal}`).toBe(true);
      expect(run.picks).toBeGreaterThan(20);
    }
  }, 120_000);
});

describe('FreeCell random play', () => {
  it('fails: 60 random legal moves never clear a deal, and the solver proves the losses', () => {
    let seed = 12345;
    const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const legalMoves = (state: FreeCellState) => {
      const sources: FreeCellSource[] = [];
      state.freeCells.forEach((card, index) => card && sources.push({ type: 'free', index }));
      state.tableau.forEach((pile, index) => pile.length && sources.push({ type: 'tableau', index, cardIndex: pile.length - 1 }));
      const destinations: FreeCellDestination[] = [
        ...[0, 1, 2, 3].flatMap((index): FreeCellDestination[] => [{ type: 'free', index }, { type: 'foundation', index }]),
        ...[0, 1, 2, 3, 4, 5, 6, 7].map((index): FreeCellDestination => ({ type: 'tableau', index })),
      ];
      return sources.flatMap((source) => destinations.map((destination) => ({ source, destination })))
        .filter(({ source, destination }) => moveFreeCellCards(state, source, destination).ok);
    };
    let wins = 0;
    let provenLost = 0;
    for (let deal = 1; deal <= 20; deal += 1) {
      let state = settle(createNumberedFreeCellDeal(deal));
      for (let n = 0; n < 60 && !isFreeCellWon(state); n += 1) {
        const moves = legalMoves(state);
        if (!moves.length) break;
        const { source, destination } = moves[Math.floor(random() * moves.length)];
        const result = moveFreeCellCards(state, source, destination);
        if (!result.ok) break;
        state = settle(result.state);
      }
      if (isFreeCellWon(state)) wins += 1;
      else if (legalMoves(state).length) {
        const check = solveFreeCell(state, { maxNodes: 120_000 });
        if (!check.solved && check.reason === 'unsolvable') provenLost += 1;
      }
    }
    expect(wins).toBe(0);
    expect(provenLost).toBeGreaterThan(0);
  }, 120_000);
});
