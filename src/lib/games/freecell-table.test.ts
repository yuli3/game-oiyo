import { describe, expect, it } from 'vitest';
import type { FreeCellCard, FreeCellState, FreeCellSuit } from './freecell';
import { createNumberedFreeCellDeal } from './freecell-deals';
import {
  freeCellCardRect,
  freeCellFanStep,
  freeCellHasNoMoves,
  freeCellHitTest,
  freeCellLayout,
  freeCellRunStart,
  freeCellSmartMove,
  freeCellTryMove,
  slotToSource,
} from './freecell-table';

const VALUES = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const card = (suit: FreeCellSuit, power: number): FreeCellCard => ({
  suit,
  power,
  value: VALUES[power - 1],
  isRed: suit === 'hearts' || suit === 'diamonds',
  id: `${suit}-${VALUES[power - 1]}`,
});
const empty = (): FreeCellState => ({
  tableau: Array.from({ length: 8 }, () => []),
  freeCells: [null, null, null, null],
  foundation: [[], [], [], []],
});

describe('FreeCell table layout', () => {
  it('fits eight columns on a 360 px phone with column targets of at least 44 px', () => {
    for (const width of [358, 373, 388]) {
      const layout = freeCellLayout(width, Math.round(width * 1.25));
      expect(layout.left).toBeGreaterThanOrEqual(0);
      expect(layout.left + layout.pitch * 7 + layout.cardW).toBeLessThanOrEqual(width);
      expect(layout.pitch).toBeGreaterThanOrEqual(44);
    }
  });

  it('gives every free cell and foundation a hit area of at least 44 x 44 px', () => {
    const state = createNumberedFreeCellDeal(1);
    for (const width of [358, 373, 388]) {
      const layout = freeCellLayout(width, Math.round(width * 1.25));
      for (let i = 0; i < 8; i += 1) {
        const want = i < 4 ? { type: 'free', index: i } : { type: 'foundation', index: i - 4 };
        const centre = layout.left + i * layout.pitch + layout.cardW / 2;
        // Probe a 44 x 44 square around the slot's centre, starting at the table's top.
        for (const dx of [-21, 0, 21]) for (const y of [1, 22, 43]) {
          expect(freeCellHitTest(layout, state, centre + dx, y), `${width}px slot ${i} at dx ${dx}, y ${y}`).toEqual(want);
        }
      }
    }
  });

  it('squeezes a long column so its last card stays on the table', () => {
    const layout = freeCellLayout(373, 466);
    for (const cards of [1, 7, 13, 19, 25]) {
      const step = freeCellFanStep(layout, cards);
      const bottom = layout.tableauY + step * (cards - 1) + layout.cardH;
      expect(bottom).toBeLessThanOrEqual(layout.height - layout.gap + 0.01);
      expect(step).toBeGreaterThan(0);
    }
  });

  it('hit-tests the top row, a fanned card, and the space below a column', () => {
    const layout = freeCellLayout(373, 466);
    const state = createNumberedFreeCellDeal(1);
    const cell = freeCellCardRect(layout, { type: 'free', index: 2 });
    expect(freeCellHitTest(layout, state, cell.x + 5, cell.y + 5)).toEqual({ type: 'free', index: 2 });
    const home = freeCellCardRect(layout, { type: 'foundation', index: 1 });
    expect(freeCellHitTest(layout, state, home.x + 5, home.y + 5)).toEqual({ type: 'foundation', index: 1 });
    const third = freeCellCardRect(layout, { type: 'tableau', index: 4, cardIndex: 2 }, state.tableau[4].length);
    expect(freeCellHitTest(layout, state, third.x + 5, third.y + 3)).toEqual({ type: 'tableau', index: 4, cardIndex: 2 });
    // Below the last card still means the column's top card.
    expect(freeCellHitTest(layout, state, third.x + 5, layout.height - 2)).toEqual({ type: 'tableau', index: 4, cardIndex: state.tableau[4].length - 1 });
    // The gap between two columns belongs to one of them.
    expect(freeCellHitTest(layout, state, third.x - layout.gap / 2 + 0.5, third.y + 3)?.type).toBe('tableau');
  });
});

describe('FreeCell one-tap moves', () => {
  it('sends an ace home before anything else', () => {
    const state = empty();
    state.tableau[0] = [card('spades', 9), card('hearts', 1)];
    state.tableau[1] = [card('clubs', 2)];
    const move = freeCellSmartMove(state, { type: 'tableau', index: 0, cardIndex: 1 });
    expect(move?.destination).toEqual({ type: 'foundation', index: 0 });
  });

  it('builds on a column before using an empty column or a free cell', () => {
    const state = empty();
    state.tableau[0] = [card('spades', 9), card('hearts', 6)];
    state.tableau[3] = [card('clubs', 7)];
    const move = freeCellSmartMove(state, { type: 'tableau', index: 0, cardIndex: 1 });
    expect(move?.destination).toEqual({ type: 'tableau', index: 3 });
  });

  it('falls back to an empty column, then to a free cell', () => {
    const state = empty();
    state.tableau[0] = [card('spades', 9), card('hearts', 6)];
    for (let i = 1; i < 7; i += 1) state.tableau[i] = [card('diamonds', 13 - i)];
    expect(freeCellSmartMove(state, { type: 'tableau', index: 0, cardIndex: 1 })?.destination).toEqual({ type: 'tableau', index: 7 });
    state.tableau[7] = [card('diamonds', 3)];
    expect(freeCellSmartMove(state, { type: 'tableau', index: 0, cardIndex: 1 })?.destination).toEqual({ type: 'free', index: 0 });
  });

  it('picks the start of the bottom run when a buried card is tapped', () => {
    const state = empty();
    state.tableau[2] = [card('clubs', 13), card('spades', 10), card('hearts', 9), card('clubs', 8)];
    expect(freeCellRunStart(state, 2)).toBe(1);
    expect(slotToSource(state, { type: 'tableau', index: 2, cardIndex: 0 })).toEqual({ type: 'tableau', index: 2, cardIndex: 1 });
  });

  it('moves the longest tail that fits when the whole run cannot', () => {
    const state = empty();
    state.tableau[0] = [card('spades', 10), card('hearts', 9), card('clubs', 8)];
    state.tableau[1] = [card('diamonds', 9)];
    const planned = freeCellTryMove(state, { type: 'tableau', index: 0, cardIndex: 0 }, { type: 'tableau', index: 1 });
    expect(planned?.source).toEqual({ type: 'tableau', index: 0, cardIndex: 2 });
    expect(planned?.state.tableau[1].map((c) => c.power)).toEqual([9, 8]);
  });

  it('knows a stuck table from one with a move left', () => {
    const state = empty();
    state.freeCells = [card('hearts', 5), card('hearts', 7), card('diamonds', 9), card('diamonds', 11)];
    for (let i = 0; i < 8; i += 1) state.tableau[i] = [card(i % 2 ? 'clubs' : 'spades', 2 + i)];
    // Black 2-9 on the columns and red 5, 7, 9, J in the cells: red 5 builds on the black 6.
    expect(freeCellHasNoMoves(state)).toBe(false);
    state.freeCells = [card('hearts', 13), card('diamonds', 13), card('hearts', 12), card('diamonds', 12)];
    state.tableau = state.tableau.map((_, i) => [card(i % 2 ? 'clubs' : 'spades', 2 + i), card(i % 2 ? 'spades' : 'clubs', 2 + i)]);
    expect(freeCellHasNoMoves(state)).toBe(true);
  });
});
