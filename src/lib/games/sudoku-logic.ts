import type { SudokuValue } from "./logic-puzzles";

/**
 * A human-style Sudoku solver. It works only with the deductions a person makes on paper,
 * simplest first, and reports each one: which technique, which cells prove it, and what it
 * places or rules out. Hints and difficulty grading both come from here.
 */

export const SUDOKU_TECHNIQUES = [
  "nakedSingle",
  "hiddenSingle",
  "pointing",
  "claiming",
  "nakedPair",
  "hiddenPair",
  "nakedTriple",
  "xWing",
  "yWing",
] as const;
export type SudokuTechnique = (typeof SUDOKU_TECHNIQUES)[number];

/** How hard each technique feels, used to grade a puzzle by the hardest step it needs. */
export const SUDOKU_TECHNIQUE_TIER: Record<SudokuTechnique, 1 | 2 | 3> = {
  nakedSingle: 1,
  hiddenSingle: 1,
  pointing: 2,
  claiming: 2,
  nakedPair: 2,
  hiddenPair: 2,
  nakedTriple: 3,
  xWing: 3,
  yWing: 3,
};

export type SudokuUnit = { kind: "row" | "column" | "box"; index: number };

export interface SudokuStep {
  technique: SudokuTechnique;
  /** A digit to write in (singles). */
  place?: { cell: number; digit: number };
  /** Candidates this step rules out. */
  eliminate: { cell: number; digit: number }[];
  /** The cells that make the pattern (shown when hinting). */
  cells: number[];
  /** The digits the pattern is about. */
  digits: number[];
  /** The unit the step works in, when there is one. */
  unit?: SudokuUnit;
}

const ALL = 0b1111111110; // bits 1..9

const ROWS: number[][] = Array.from({ length: 9 }, (_, r) => Array.from({ length: 9 }, (_, c) => r * 9 + c));
const COLUMNS: number[][] = Array.from({ length: 9 }, (_, c) => Array.from({ length: 9 }, (_, r) => r * 9 + c));
const BOXES: number[][] = Array.from({ length: 9 }, (_, b) => {
  const r0 = Math.floor(b / 3) * 3;
  const c0 = (b % 3) * 3;
  const cells: number[] = [];
  for (let r = r0; r < r0 + 3; r++) for (let c = c0; c < c0 + 3; c++) cells.push(r * 9 + c);
  return cells;
});
const UNITS: { unit: SudokuUnit; cells: number[] }[] = [
  ...ROWS.map((cells, index) => ({ unit: { kind: "row" as const, index }, cells })),
  ...COLUMNS.map((cells, index) => ({ unit: { kind: "column" as const, index }, cells })),
  ...BOXES.map((cells, index) => ({ unit: { kind: "box" as const, index }, cells })),
];

export const rowOf = (cell: number) => Math.floor(cell / 9);
export const columnOf = (cell: number) => cell % 9;
export const boxOf = (cell: number) => Math.floor(rowOf(cell) / 3) * 3 + Math.floor(columnOf(cell) / 3);

const PEERS: number[][] = Array.from({ length: 81 }, (_, cell) => {
  const set = new Set<number>([...ROWS[rowOf(cell)], ...COLUMNS[columnOf(cell)], ...BOXES[boxOf(cell)]]);
  set.delete(cell);
  return [...set];
});

export const sees = (a: number, b: number) => a !== b && (rowOf(a) === rowOf(b) || columnOf(a) === columnOf(b) || boxOf(a) === boxOf(b));

const bits = (mask: number): number[] => {
  const out: number[] = [];
  for (let d = 1; d <= 9; d++) if (mask & (1 << d)) out.push(d);
  return out;
};
const count = (mask: number) => {
  let n = 0;
  for (let m = mask; m; m &= m - 1) n++;
  return n;
};

/** The board as the solver sees it: placed digits (0 = empty) and candidate masks. */
export interface SudokuLogicState {
  values: number[];
  candidates: number[];
}

export function sudokuLogicState(grid: SudokuValue[][]): SudokuLogicState {
  const values = Array.from({ length: 81 }, (_, i) => grid[rowOf(i)]?.[columnOf(i)] ?? 0) as number[];
  const candidates = values.map((v, cell) => {
    if (v) return 0;
    let mask = ALL;
    for (const p of PEERS[cell]) if (values[p]) mask &= ~(1 << values[p]);
    return mask;
  });
  return { values, candidates };
}

function place(state: SudokuLogicState, cell: number, digit: number): void {
  state.values[cell] = digit;
  state.candidates[cell] = 0;
  for (const p of PEERS[cell]) state.candidates[p] &= ~(1 << digit);
}

/** Apply a step to a state (in place). */
export function applySudokuStep(state: SudokuLogicState, step: SudokuStep): void {
  if (step.place) place(state, step.place.cell, step.place.digit);
  for (const { cell, digit } of step.eliminate) state.candidates[cell] &= ~(1 << digit);
}

function nakedSingle(s: SudokuLogicState): SudokuStep | null {
  for (let cell = 0; cell < 81; cell++) {
    if (!s.values[cell] && count(s.candidates[cell]) === 1) {
      const digit = bits(s.candidates[cell])[0];
      return { technique: "nakedSingle", place: { cell, digit }, eliminate: [], cells: [cell], digits: [digit] };
    }
  }
  return null;
}

function hiddenSingle(s: SudokuLogicState): SudokuStep | null {
  // Boxes first: that is where people look first.
  for (const { unit, cells } of [...UNITS.slice(18), ...UNITS.slice(0, 18)]) {
    for (let d = 1; d <= 9; d++) {
      const spots = cells.filter((c) => s.candidates[c] & (1 << d));
      if (spots.length === 1 && !cells.some((c) => s.values[c] === d)) {
        return { technique: "hiddenSingle", place: { cell: spots[0], digit: d }, eliminate: [], cells: spots, digits: [d], unit };
      }
    }
  }
  return null;
}

function lockedCandidates(s: SudokuLogicState): SudokuStep | null {
  // Pointing: in a box, a digit sits only in one row/column, so the rest of that line loses it.
  for (let b = 0; b < 9; b++) {
    for (let d = 1; d <= 9; d++) {
      const spots = BOXES[b].filter((c) => s.candidates[c] & (1 << d));
      if (spots.length < 2) continue;
      for (const [line, of] of [[ROWS, rowOf], [COLUMNS, columnOf]] as const) {
        const first = of(spots[0]);
        if (!spots.every((c) => of(c) === first)) continue;
        const eliminate = line[first].filter((c) => boxOf(c) !== b && s.candidates[c] & (1 << d)).map((cell) => ({ cell, digit: d }));
        if (eliminate.length) return { technique: "pointing", eliminate, cells: spots, digits: [d], unit: { kind: "box", index: b } };
      }
    }
  }
  // Claiming: in a row/column, a digit sits only in one box, so the rest of that box loses it.
  for (const [line, kind] of [[ROWS, "row"], [COLUMNS, "column"]] as const) {
    for (let i = 0; i < 9; i++) {
      for (let d = 1; d <= 9; d++) {
        const spots = line[i].filter((c) => s.candidates[c] & (1 << d));
        if (spots.length < 2) continue;
        const b = boxOf(spots[0]);
        if (!spots.every((c) => boxOf(c) === b)) continue;
        const eliminate = BOXES[b].filter((c) => !line[i].includes(c) && s.candidates[c] & (1 << d)).map((cell) => ({ cell, digit: d }));
        if (eliminate.length) return { technique: "claiming", eliminate, cells: spots, digits: [d], unit: { kind, index: i } };
      }
    }
  }
  return null;
}

function nakedSubset(s: SudokuLogicState, size: 2 | 3): SudokuStep | null {
  for (const { unit, cells } of UNITS) {
    const open = cells.filter((c) => !s.values[c] && count(s.candidates[c]) <= size);
    const pick = (start: number, chosen: number[]): SudokuStep | null => {
      if (chosen.length === size) {
        const union = chosen.reduce((m, c) => m | s.candidates[c], 0);
        if (count(union) !== size) return null;
        const eliminate = cells
          .filter((c) => !chosen.includes(c) && !s.values[c])
          .flatMap((cell) => bits(s.candidates[cell] & union).map((digit) => ({ cell, digit })));
        if (!eliminate.length) return null;
        return { technique: size === 2 ? "nakedPair" : "nakedTriple", eliminate, cells: chosen, digits: bits(union), unit };
      }
      for (let i = start; i < open.length; i++) {
        const found = pick(i + 1, [...chosen, open[i]]);
        if (found) return found;
      }
      return null;
    };
    const found = pick(0, []);
    if (found) return found;
  }
  return null;
}

function hiddenPair(s: SudokuLogicState): SudokuStep | null {
  for (const { unit, cells } of UNITS) {
    const where: number[][] = Array.from({ length: 10 }, () => []);
    for (let d = 1; d <= 9; d++) where[d] = cells.filter((c) => s.candidates[c] & (1 << d));
    for (let a = 1; a <= 9; a++) {
      if (where[a].length !== 2) continue;
      for (let b = a + 1; b <= 9; b++) {
        if (where[b].length !== 2 || where[b][0] !== where[a][0] || where[b][1] !== where[a][1]) continue;
        const keep = (1 << a) | (1 << b);
        const eliminate = where[a].flatMap((cell) => bits(s.candidates[cell] & ~keep).map((digit) => ({ cell, digit })));
        if (eliminate.length) return { technique: "hiddenPair", eliminate, cells: where[a], digits: [a, b], unit };
      }
    }
  }
  return null;
}

function xWing(s: SudokuLogicState): SudokuStep | null {
  for (const [base, cover, of] of [[ROWS, COLUMNS, columnOf], [COLUMNS, ROWS, rowOf]] as const) {
    for (let d = 1; d <= 9; d++) {
      const lines = base.map((cells) => cells.filter((c) => s.candidates[c] & (1 << d)));
      for (let i = 0; i < 9; i++) {
        if (lines[i].length !== 2) continue;
        for (let j = i + 1; j < 9; j++) {
          if (lines[j].length !== 2) continue;
          const [p, q] = [of(lines[i][0]), of(lines[i][1])];
          if (of(lines[j][0]) !== p || of(lines[j][1]) !== q) continue;
          const corners = [...lines[i], ...lines[j]];
          const eliminate = [...cover[p], ...cover[q]]
            .filter((c) => !corners.includes(c) && s.candidates[c] & (1 << d))
            .map((cell) => ({ cell, digit: d }));
          if (eliminate.length) return { technique: "xWing", eliminate, cells: corners, digits: [d] };
        }
      }
    }
  }
  return null;
}

function yWing(s: SudokuLogicState): SudokuStep | null {
  const pairs = Array.from({ length: 81 }, (_, c) => c).filter((c) => !s.values[c] && count(s.candidates[c]) === 2);
  for (const pivot of pairs) {
    const [x, y] = bits(s.candidates[pivot]);
    const wings = pairs.filter((c) => sees(c, pivot));
    for (const a of wings) {
      const ma = s.candidates[a];
      if (!(ma & (1 << x)) || ma & (1 << y)) continue; // wing A holds x and some z
      const z = bits(ma & ~(1 << x))[0];
      for (const b of wings) {
        if (b === a || s.candidates[b] !== ((1 << y) | (1 << z))) continue;
        const eliminate = Array.from({ length: 81 }, (_, c) => c)
          .filter((c) => c !== pivot && c !== a && c !== b && sees(c, a) && sees(c, b) && s.candidates[c] & (1 << z))
          .map((cell) => ({ cell, digit: z }));
        if (eliminate.length) return { technique: "yWing", eliminate, cells: [pivot, a, b], digits: [x, y, z] };
      }
    }
  }
  return null;
}

const FINDERS: ((s: SudokuLogicState) => SudokuStep | null)[] = [
  nakedSingle,
  hiddenSingle,
  lockedCandidates,
  (s) => nakedSubset(s, 2),
  hiddenPair,
  (s) => nakedSubset(s, 3),
  xWing,
  yWing,
];

/** The simplest next deduction on this board, or null when none of the techniques applies. */
export function nextSudokuStep(state: SudokuLogicState): SudokuStep | null {
  for (const find of FINDERS) {
    const step = find(state);
    if (step) return step;
  }
  return null;
}

export interface SudokuLogicResult {
  solved: boolean;
  steps: SudokuStep[];
  /** The hardest tier any step needed (1 singles, 2 locked candidates and pairs, 3 triples and wings). */
  tier: 0 | 1 | 2 | 3;
  hardest: SudokuTechnique | null;
  values: number[];
}

/** Solve by logic only. `solved` is false when the techniques run out (the puzzle would need a guess). */
export function solveSudokuByLogic(grid: SudokuValue[][], maxSteps = 2000): SudokuLogicResult {
  const state = sudokuLogicState(grid);
  const steps: SudokuStep[] = [];
  let tier: 0 | 1 | 2 | 3 = 0;
  let hardest: SudokuTechnique | null = null;
  while (steps.length < maxSteps && state.values.some((v) => !v)) {
    const step = nextSudokuStep(state);
    if (!step) break;
    steps.push(step);
    const t = SUDOKU_TECHNIQUE_TIER[step.technique];
    if (t > tier || (t === tier && hardest !== null && SUDOKU_TECHNIQUES.indexOf(step.technique) > SUDOKU_TECHNIQUES.indexOf(hardest))) {
      tier = t;
      hardest = step.technique;
    }
    applySudokuStep(state, step);
  }
  return { solved: state.values.every((v) => v), steps, tier, hardest, values: state.values };
}

/**
 * A hint for the player's board: the next deduction from the digits they have placed.
 * Placed digits that contradict the solution are reported first, since no logic helps past them.
 */
export function sudokuHint(grid: SudokuValue[][], solution: number[][]):
  | { kind: "wrong"; cells: number[] }
  | { kind: "step"; step: SudokuStep }
  | { kind: "none" } {
  const wrong: number[] = [];
  for (let cell = 0; cell < 81; cell++) {
    const v = grid[rowOf(cell)][columnOf(cell)];
    if (typeof v === "number" && v !== solution[rowOf(cell)][columnOf(cell)]) wrong.push(cell);
  }
  if (wrong.length) return { kind: "wrong", cells: wrong };
  const state = sudokuLogicState(grid);
  // Candidates come from the placed digits only (not the player's notes), so the hint is always sound.
  const step = nextSudokuStep(state);
  return step ? { kind: "step", step } : { kind: "none" };
}

export type SudokuPlacementHint =
  | { kind: "wrong"; cells: number[] }
  | {
      kind: "place";
      cell: number;
      digit: number;
      /** The hardest technique on the way to this placement. */
      technique: SudokuTechnique;
      /** The step that shows it: the hardest elimination on the way, or the single itself. */
      step: SudokuStep;
    }
  | { kind: "none" };

/**
 * The next digit a person can prove from the player's board, and the hardest idea it needs.
 * Eliminations alone change nothing the player can see, so they are followed until a digit lands.
 */
export function sudokuNextPlacement(grid: SudokuValue[][], solution: number[][]): SudokuPlacementHint {
  const first = sudokuHint(grid, solution);
  if (first.kind === "wrong") return first;
  if (first.kind === "none") return first;
  const state = sudokuLogicState(grid);
  let key: SudokuStep | null = null;
  for (let i = 0; i < 400; i++) {
    const step = nextSudokuStep(state);
    if (!step) return { kind: "none" };
    if (step.place) {
      const shown = key && SUDOKU_TECHNIQUE_TIER[key.technique] > SUDOKU_TECHNIQUE_TIER[step.technique] ? key : step;
      return { kind: "place", cell: step.place.cell, digit: step.place.digit, technique: shown.technique, step: shown };
    }
    if (!key || SUDOKU_TECHNIQUE_TIER[step.technique] > SUDOKU_TECHNIQUE_TIER[key.technique]) key = step;
    applySudokuStep(state, step);
  }
  return { kind: "none" };
}
