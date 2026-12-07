import { FREECELL_SUITS, type FreeCellCard, type FreeCellState, type FreeCellSuit } from './freecell';

// Numbered deals that match the classic FreeCell numbering (deal #1 to
// #1,000,000), so a player can type a deal number they know from elsewhere.
// The numbering is the published linear congruential generator
// (seed * 214013 + 2531011, bits 16-30), dealt left to right in rows of 8.

export const FREECELL_MAX_DEAL = 1_000_000;

const MS_SUIT_ORDER: readonly FreeCellSuit[] = ['clubs', 'diamonds', 'hearts', 'spades'];
const VALUES = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export function isValidFreeCellDeal(deal: number): boolean {
  return Number.isInteger(deal) && deal >= 1 && deal <= FREECELL_MAX_DEAL;
}

function makeCard(suit: FreeCellSuit, power: number): FreeCellCard {
  const value = VALUES[power - 1];
  return { suit, value, power, isRed: suit === 'hearts' || suit === 'diamonds', id: `${suit}-${value}` };
}

export function createNumberedFreeCellDeal(deal: number): FreeCellState {
  if (!isValidFreeCellDeal(deal)) throw new RangeError(`FreeCell deal must be 1-${FREECELL_MAX_DEAL}`);
  let seed = deal;
  const rand = () => {
    seed = (seed * 214013 + 2531011) % 2147483648;
    return Math.floor(seed / 65536);
  };
  const deck = Array.from({ length: 52 }, (_, index) => index);
  const tableau: FreeCellCard[][] = Array.from({ length: 8 }, () => []);
  for (let i = 0; i < 52; i += 1) {
    const left = 52 - i;
    const j = rand() % left;
    const card = deck[j];
    deck[j] = deck[left - 1];
    tableau[i % 8].push(makeCard(MS_SUIT_ORDER[card % 4], Math.floor(card / 4) + 1));
  }
  return { tableau, freeCells: [null, null, null, null], foundation: FREECELL_SUITS.map(() => []) };
}

/** The eight deals of the first million that no one can win (exhaustively searched by FreeCell solvers). */
export const FREECELL_KNOWN_UNSOLVABLE: readonly number[] = [11982, 146692, 186216, 455889, 495505, 512118, 517776, 781948];

const skipUnsolvable = (deal: number) => {
  let d = deal;
  while (FREECELL_KNOWN_UNSOLVABLE.includes(d)) d = (d % FREECELL_MAX_DEAL) + 1;
  return d;
};

const DAILY_EPOCH_UTC = Date.UTC(2026, 0, 1);

/** The deal everyone gets today: a local-date index spread over the deal range. */
export function dailyFreeCellDeal(date: Date = new Date()): number {
  const local = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const day = Math.floor((local - DAILY_EPOCH_UTC) / 86_400_000);
  // A fixed odd multiplier walks the range without repeating for 1,000,000 days.
  const spread = ((((day * 7919) % FREECELL_MAX_DEAL) + FREECELL_MAX_DEAL) % FREECELL_MAX_DEAL);
  return skipUnsolvable(spread + 1);
}

export function randomFreeCellDeal(random: () => number = Math.random): number {
  // The classic first 32,000 deals, the range most players know.
  return skipUnsolvable(1 + Math.floor(random() * 32000));
}
