import {
  FREECELL_SUITS,
  type FreeCellDestination,
  type FreeCellSource,
  type FreeCellState,
} from './freecell';

// A best-first FreeCell solver for hints and for proving deals winnable.
// Cards are packed as suit * 13 + (power - 1), with the suits in FREECELL_SUITS
// order (hearts, diamonds = red). Each search step is one legal move of the
// UI's own rules (single cards, plus runs within the supermove limit), followed
// by the same "safe" foundation moves the UI collects automatically.

export type FreeCellSolverMove = {
  source: FreeCellSource;
  destination: FreeCellDestination;
  /** True for a safe foundation move the UI makes on its own. */
  auto: boolean;
};

export type FreeCellSolveResult =
  | { solved: true; moves: FreeCellSolverMove[]; explored: number }
  | { solved: false; reason: 'unsolvable' | 'limit'; explored: number };

type Packed = { cols: number[][]; cells: number[]; found: number[] };

const suitOf = (card: number) => Math.floor(card / 13);
const powerOf = (card: number) => (card % 13) + 1;
const isRed = (card: number) => suitOf(card) < 2;

function pack(state: FreeCellState): Packed {
  const code = (suit: string, power: number) => FREECELL_SUITS.indexOf(suit as never) * 13 + power - 1;
  return {
    cols: state.tableau.map((pile) => pile.map((card) => code(card.suit, card.power))),
    cells: state.freeCells.map((card) => (card ? code(card.suit, card.power) : -1)),
    found: state.foundation.map((pile) => pile.length),
  };
}

function clone(s: Packed): Packed {
  return { cols: s.cols.map((c) => c.slice()), cells: s.cells.slice(), found: s.found.slice() };
}

function key(s: Packed): string {
  const cols = s.cols.map((c) => c.join(',')).sort().join('|');
  const cells = s.cells.filter((c) => c >= 0).sort((a, b) => a - b).join(',');
  return `${s.found.join(',')}/${cells}/${cols}`;
}

function canFound(s: Packed, card: number): boolean {
  return s.found[suitOf(card)] === powerOf(card) - 1;
}

function isSafe(s: Packed, card: number): boolean {
  const power = powerOf(card);
  if (power <= 2) return true;
  const opposite = isRed(card) ? [2, 3] : [0, 1];
  return opposite.every((suit) => s.found[suit] >= power - 1);
}

function fits(onto: number | undefined, card: number): boolean {
  return onto === undefined || (powerOf(onto) === powerOf(card) + 1 && isRed(onto) !== isRed(card));
}

/** Apply the UI's automatic safe foundation moves in place; returns them. */
function autoCollect(s: Packed): FreeCellSolverMove[] {
  const out: FreeCellSolverMove[] = [];
  for (;;) {
    let moved = false;
    for (let i = 0; i < 4 && !moved; i += 1) {
      const card = s.cells[i];
      if (card >= 0 && canFound(s, card) && isSafe(s, card)) {
        s.cells[i] = -1;
        s.found[suitOf(card)] += 1;
        out.push({ source: { type: 'free', index: i }, destination: { type: 'foundation', index: suitOf(card) }, auto: true });
        moved = true;
      }
    }
    for (let i = 0; i < 8 && !moved; i += 1) {
      const col = s.cols[i];
      const card = col[col.length - 1];
      if (card !== undefined && canFound(s, card) && isSafe(s, card)) {
        col.pop();
        s.found[suitOf(card)] += 1;
        out.push({ source: { type: 'tableau', index: i, cardIndex: col.length }, destination: { type: 'foundation', index: suitOf(card) }, auto: true });
        moved = true;
      }
    }
    if (!moved) return out;
  }
}

function runLength(col: number[]): number {
  let n = col.length ? 1 : 0;
  for (let i = col.length - 1; i > 0; i -= 1) {
    if (fits(col[i - 1], col[i])) n += 1;
    else break;
  }
  return n;
}

type Step = { s: Packed; moves: FreeCellSolverMove[] };

function successors(s: Packed): Step[] {
  const steps: Step[] = [];
  const freeCells = s.cells.filter((c) => c < 0).length;
  const emptyCols = s.cols.filter((c) => c.length === 0).length;
  const push = (next: Packed, move: FreeCellSolverMove) => {
    steps.push({ s: next, moves: [move, ...autoCollect(next)] });
  };

  // To the foundation (moves the auto-collect would not make on its own).
  s.cells.forEach((card, i) => {
    if (card >= 0 && canFound(s, card)) {
      const next = clone(s);
      next.cells[i] = -1;
      next.found[suitOf(card)] += 1;
      push(next, { source: { type: 'free', index: i }, destination: { type: 'foundation', index: suitOf(card) }, auto: false });
    }
  });
  s.cols.forEach((col, i) => {
    const card = col[col.length - 1];
    if (card !== undefined && canFound(s, card)) {
      const next = clone(s);
      next.cols[i].pop();
      next.found[suitOf(card)] += 1;
      push(next, { source: { type: 'tableau', index: i, cardIndex: col.length - 1 }, destination: { type: 'foundation', index: suitOf(card) }, auto: false });
    }
  });

  // Free cell to tableau.
  s.cells.forEach((card, i) => {
    if (card < 0) return;
    let triedEmpty = false;
    s.cols.forEach((col, j) => {
      if (col.length === 0) {
        if (triedEmpty) return;
        triedEmpty = true;
      } else if (!fits(col[col.length - 1], card)) return;
      const next = clone(s);
      next.cells[i] = -1;
      next.cols[j].push(card);
      push(next, { source: { type: 'free', index: i }, destination: { type: 'tableau', index: j }, auto: false });
    });
  });

  // Tableau to tableau (runs within the supermove limit).
  s.cols.forEach((col, i) => {
    if (!col.length) return;
    const run = runLength(col);
    let triedEmpty = false;
    s.cols.forEach((dest, j) => {
      if (i === j) return;
      const limit = (freeCells + 1) * 2 ** (emptyCols - (dest.length === 0 ? 1 : 0));
      if (dest.length === 0) {
        if (triedEmpty || run === col.length) return; // moving a whole column to an empty one changes nothing
        triedEmpty = true;
        const count = Math.min(run, limit);
        const next = clone(s);
        next.cols[j] = next.cols[i].splice(col.length - count);
        push(next, { source: { type: 'tableau', index: i, cardIndex: col.length - count }, destination: { type: 'tableau', index: j }, auto: false });
        return;
      }
      const top = dest[dest.length - 1];
      for (let count = 1; count <= Math.min(run, limit); count += 1) {
        const head = col[col.length - count];
        if (fits(top, head)) {
          const next = clone(s);
          next.cols[j].push(...next.cols[i].splice(col.length - count));
          push(next, { source: { type: 'tableau', index: i, cardIndex: col.length - count }, destination: { type: 'tableau', index: j }, auto: false });
          break;
        }
      }
    });
  });

  // Tableau to a free cell (one empty cell is enough to try).
  const cell = s.cells.indexOf(-1);
  if (cell >= 0) {
    s.cols.forEach((col, i) => {
      if (!col.length) return;
      const next = clone(s);
      next.cells[cell] = next.cols[i].pop()!;
      push(next, { source: { type: 'tableau', index: i, cardIndex: col.length - 1 }, destination: { type: 'free', index: cell }, auto: false });
    });
  }
  return steps;
}

function heuristic(s: Packed): number {
  const left = 52 - s.found.reduce((a, b) => a + b, 0);
  let buried = 0;
  for (let suit = 0; suit < 4; suit += 1) {
    const want = suit * 13 + s.found[suit];
    if (s.found[suit] === 13) continue;
    for (const col of s.cols) {
      const at = col.indexOf(want);
      if (at >= 0) buried += col.length - 1 - at;
    }
  }
  const used = s.cells.filter((c) => c >= 0).length;
  const empty = s.cols.filter((c) => c.length === 0).length;
  let disorder = 0;
  for (const col of s.cols) disorder += col.length - runLength(col);
  return left * 3 + buried * 2 + used * 2 - empty * 3 + disorder;
}

class Heap {
  private items: { f: number; id: number }[] = [];
  get size() { return this.items.length; }
  push(f: number, id: number) {
    const a = this.items;
    a.push({ f, id });
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].f <= a[i].f) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop(): number {
    const a = this.items;
    const top = a[0];
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l].f < a[m].f) m = l;
        if (r < a.length && a[r].f < a[m].f) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top.id;
  }
}

export function solveFreeCell(state: FreeCellState, { maxNodes = 60_000 } = {}): FreeCellSolveResult {
  const start = pack(state);
  const startAuto = autoCollect(start);
  const nodes: { s: Packed; parent: number; moves: FreeCellSolverMove[]; g: number }[] = [{ s: start, parent: -1, moves: startAuto, g: 0 }];
  const seen = new Set<string>([key(start)]);
  const open = new Heap();
  open.push(heuristic(start), 0);
  let explored = 0;
  while (open.size) {
    const id = open.pop();
    const node = nodes[id];
    explored += 1;
    if (node.s.found.every((n) => n === 13)) {
      const path: FreeCellSolverMove[][] = [];
      for (let at = id; at >= 0; at = nodes[at].parent) path.push(nodes[at].moves);
      return { solved: true, moves: path.reverse().flat(), explored };
    }
    if (explored >= maxNodes) return { solved: false, reason: 'limit', explored };
    for (const step of successors(node.s)) {
      const k = key(step.s);
      if (seen.has(k)) continue;
      seen.add(k);
      const g = node.g + 1;
      nodes.push({ s: step.s, parent: id, moves: step.moves, g });
      open.push(heuristic(step.s) + g * 0.5, nodes.length - 1);
    }
  }
  return { solved: false, reason: 'unsolvable', explored };
}

/** The first move a player should make (skipping the UI's own automatic moves). */
export function freeCellHint(state: FreeCellState, options?: { maxNodes?: number }): FreeCellSolverMove | null | 'unsolvable' {
  const result = solveFreeCell(state, options);
  if (!result.solved) return result.reason === 'unsolvable' ? 'unsolvable' : null;
  return result.moves.find((move) => !move.auto) ?? null;
}
