import {
  FREECELL_SUITS,
  getSourceCards,
  isDescendingAlternatingRun,
  moveFreeCellCards,
  type FreeCellDestination,
  type FreeCellSource,
  type FreeCellState,
} from './freecell';

// Table geometry and the one-tap move rule for the canvas FreeCell table.
// Top row: four free cells, then four foundations (one per suit, FREECELL_SUITS order).
// Below: eight tableau columns. Every slot sits on one shared column pitch, so a
// tap target is a whole column (pitch x height), at least 44 px wide on a 360 px phone.

export type FreeCellRect = { x: number; y: number; w: number; h: number };

export type FreeCellLayout = {
  width: number;
  height: number;
  gap: number;
  cardW: number;
  cardH: number;
  left: number;
  topY: number;
  tableauY: number;
  /** Horizontal distance from one slot to the next. */
  pitch: number;
};

export type FreeCellSlot =
  | { type: 'free'; index: number }
  | { type: 'foundation'; index: number }
  | { type: 'tableau'; index: number; cardIndex: number | null };

export const FREECELL_CARD_RATIO = 1.4;

export function freeCellLayout(width: number, height: number): FreeCellLayout {
  const gap = Math.max(3, Math.min(10, Math.round(width * 0.011)));
  const byWidth = (width - gap * 9) / 8;
  // Leave room for a card plus about ten fanned cards below the top row.
  const byHeight = (height - gap * 4) / (FREECELL_CARD_RATIO * 4.4);
  const cardW = Math.max(20, Math.floor(Math.min(byWidth, byHeight, 110)));
  const cardH = Math.round(cardW * FREECELL_CARD_RATIO);
  const left = Math.round((width - (cardW * 8 + gap * 7)) / 2);
  const topY = gap;
  const tableauY = topY + cardH + gap * 2.5;
  return { width, height, gap, cardW, cardH, left, topY, tableauY, pitch: cardW + gap };
}

/** The x of slot `i` (0-7) in the top row or the tableau. */
export function slotX(layout: FreeCellLayout, i: number): number {
  return layout.left + i * layout.pitch;
}

/** Vertical step between fanned cards: 30% of a card, squeezed so the column fits. */
export function freeCellFanStep(layout: FreeCellLayout, cards: number): number {
  const ideal = layout.cardH * 0.3;
  if (cards <= 1) return ideal;
  const room = layout.height - layout.tableauY - layout.gap - layout.cardH;
  return Math.max(layout.cardH * 0.12, Math.min(ideal, room / (cards - 1)));
}

export function freeCellCardRect(layout: FreeCellLayout, slot: FreeCellSlot, pileLength = 0): FreeCellRect {
  const { cardW: w, cardH: h } = layout;
  if (slot.type === 'free') return { x: slotX(layout, slot.index), y: layout.topY, w, h };
  if (slot.type === 'foundation') return { x: slotX(layout, 4 + slot.index), y: layout.topY, w, h };
  const step = freeCellFanStep(layout, pileLength);
  return { x: slotX(layout, slot.index), y: layout.tableauY + (slot.cardIndex ?? 0) * step, w, h };
}

/** What a pointer at (x, y) is over. Columns answer across their whole pitch and height. */
export function freeCellHitTest(layout: FreeCellLayout, state: FreeCellState, x: number, y: number): FreeCellSlot | null {
  const col = Math.floor((x - layout.left + layout.gap / 2) / layout.pitch);
  if (col < 0 || col > 7) return null;
  if (y < layout.tableauY - layout.gap * 1.25) {
    return col < 4 ? { type: 'free', index: col } : { type: 'foundation', index: col - 4 };
  }
  const pile = state.tableau[col];
  if (!pile.length) return { type: 'tableau', index: col, cardIndex: null };
  const step = freeCellFanStep(layout, pile.length);
  const at = Math.floor((y - layout.tableauY) / step);
  return { type: 'tableau', index: col, cardIndex: Math.max(0, Math.min(pile.length - 1, at)) };
}

/** The deepest card of a column's bottom run (the cards that can move together). */
export function freeCellRunStart(state: FreeCellState, column: number): number {
  const pile = state.tableau[column];
  let start = pile.length - 1;
  while (start > 0 && isDescendingAlternatingRun(pile.slice(start - 1))) start -= 1;
  return start;
}

export function slotToSource(state: FreeCellState, slot: FreeCellSlot): FreeCellSource | null {
  if (slot.type === 'free') return state.freeCells[slot.index] ? { type: 'free', index: slot.index } : null;
  if (slot.type === 'foundation') return state.foundation[slot.index].length ? { type: 'foundation', index: slot.index } : null;
  const pile = state.tableau[slot.index];
  if (!pile.length) return null;
  // A tap above the bottom run picks the run's start: only a run can move.
  const runStart = freeCellRunStart(state, slot.index);
  const cardIndex = slot.cardIndex === null ? pile.length - 1 : Math.max(slot.cardIndex, runStart);
  return { type: 'tableau', index: slot.index, cardIndex };
}

export function slotToDestination(slot: FreeCellSlot): FreeCellDestination {
  return slot.type === 'tableau' ? { type: 'tableau', index: slot.index } : { type: slot.type, index: slot.index };
}

export type FreeCellPlannedMove = { source: FreeCellSource; destination: FreeCellDestination; state: FreeCellState };

/**
 * Move as much of `source` as the rules allow onto `destination`: for a tableau
 * run, try the whole run first and then shorter tails of it.
 */
export function freeCellTryMove(state: FreeCellState, source: FreeCellSource, destination: FreeCellDestination): FreeCellPlannedMove | null {
  const tails: FreeCellSource[] = [source];
  if (source.type === 'tableau') {
    const end = state.tableau[source.index].length;
    for (let i = source.cardIndex + 1; i < end; i += 1) tails.push({ ...source, cardIndex: i });
  }
  for (const candidate of tails) {
    const result = moveFreeCellCards(state, candidate, destination);
    if (result.ok) return { source: candidate, destination, state: result.state };
  }
  return null;
}

/**
 * The one-tap move: where a tapped card (or run) goes without dragging.
 * Order: its foundation; a column it builds on; an empty column; a free cell.
 * A card already on a foundation does not move by tap.
 */
export function freeCellSmartMove(state: FreeCellState, source: FreeCellSource): FreeCellPlannedMove | null {
  if (source.type === 'foundation') return null;
  const cards = getSourceCards(state, source);
  if (!cards.length) return null;
  if (source.type === 'tableau' && !isDescendingAlternatingRun(cards)) return null;
  const head = cards[0];

  if (cards.length === 1) {
    const home = moveFreeCellCards(state, source, { type: 'foundation', index: FREECELL_SUITS.indexOf(head.suit) });
    if (home.ok) return { source, destination: { type: 'foundation', index: FREECELL_SUITS.indexOf(head.suit) }, state: home.state };
  }
  const from = source.type === 'tableau' ? source.index : -1;
  for (let i = 0; i < 8; i += 1) {
    if (i === from || !state.tableau[i].length) continue;
    const result = moveFreeCellCards(state, source, { type: 'tableau', index: i });
    if (result.ok) return { source, destination: { type: 'tableau', index: i }, state: result.state };
  }
  // An empty column, unless the run already fills its own column from the top.
  if (!(source.type === 'tableau' && source.cardIndex === 0)) {
    const empty = state.tableau.findIndex((pile, i) => i !== from && pile.length === 0);
    if (empty >= 0) {
      const planned = freeCellTryMove(state, source, { type: 'tableau', index: empty });
      if (planned) return planned;
    }
  }
  if (cards.length === 1) {
    const cell = state.freeCells.indexOf(null);
    if (cell >= 0 && source.type !== 'free') {
      const result = moveFreeCellCards(state, source, { type: 'free', index: cell });
      if (result.ok) return { source, destination: { type: 'free', index: cell }, state: result.state };
    }
  }
  // A long run that cannot move whole: move its longest movable tail.
  if (source.type === 'tableau' && cards.length > 1) {
    return freeCellSmartMove(state, { ...source, cardIndex: source.cardIndex + 1 });
  }
  return null;
}

/** True when no card can move anywhere (a stuck table, short of the foundation). */
export function freeCellHasNoMoves(state: FreeCellState): boolean {
  if (state.freeCells.includes(null)) return false;
  if (state.tableau.some((pile) => pile.length === 0)) return false;
  const sources: FreeCellSource[] = [
    ...state.freeCells.map((_, index) => ({ type: 'free' as const, index })),
    ...state.tableau.map((pile, index) => ({ type: 'tableau' as const, index, cardIndex: pile.length - 1 })),
  ];
  return sources.every((source) => !freeCellSmartMove(state, source));
}
