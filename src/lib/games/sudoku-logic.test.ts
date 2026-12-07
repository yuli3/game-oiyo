import { describe, expect, it } from "vitest";
import type { SudokuValue } from "./logic-puzzles";
import { generateSudokuPuzzle, sudokuDailySeed, type SudokuDifficultyId } from "./sudoku";
import { gradedSudoku, gradedSudokuDailySeed, SUDOKU_TIER_FOR } from "./sudoku-grade";
import {
  applySudokuStep,
  columnOf,
  nextSudokuStep,
  rowOf,
  solveSudokuByLogic,
  sudokuHint,
  sudokuLogicState,
  SUDOKU_TECHNIQUE_TIER,
} from "./sudoku-logic";

const DIFFICULTIES: SudokuDifficultyId[] = ["easy", "medium", "hard"];

describe("sudoku logic solver", () => {
  it("never makes a false deduction: every placement and elimination agrees with the solution", () => {
    for (const difficulty of DIFFICULTIES) {
      for (let seed = 1; seed <= 40; seed++) {
        const { givens, solution } = generateSudokuPuzzle(difficulty, seed * 104729);
        const state = sudokuLogicState(givens);
        for (let guard = 0; guard < 400; guard++) {
          const step = nextSudokuStep(state);
          if (!step) break;
          if (step.place) expect(solution[rowOf(step.place.cell)][columnOf(step.place.cell)]).toBe(step.place.digit);
          for (const { cell, digit } of step.eliminate) expect(solution[rowOf(cell)][columnOf(cell)]).not.toBe(digit);
          applySudokuStep(state, step);
        }
      }
    }
  });

  it("solves an easy puzzle with singles only", () => {
    const { givens, solution } = generateSudokuPuzzle("easy", 42);
    const result = solveSudokuByLogic(givens);
    expect(result.solved).toBe(true);
    expect(result.tier).toBe(1);
    expect(result.values).toEqual(solution.flat());
  });
});

describe("graded puzzles", () => {
  it("are solvable by logic alone at exactly their tier, and stay on the same generator", () => {
    for (const difficulty of DIFFICULTIES) {
      for (let base = 1; base <= 12; base++) {
        const graded = gradedSudoku(difficulty, base * 1_000_003);
        expect(graded.logic.solved).toBe(true);
        expect(graded.logic.tier).toBe(SUDOKU_TIER_FOR[difficulty]);
        // Saves and challenge links store the seed; the same generator rebuilds the same board.
        expect(generateSudokuPuzzle(difficulty, graded.seed)).toEqual(graded.puzzle);
      }
    }
  }, 60_000);

  it("gives a stable daily seed per day", () => {
    expect(gradedSudokuDailySeed(100, "medium")).toBe(gradedSudokuDailySeed(100, "medium"));
    expect(gradedSudokuDailySeed(100, "medium")).not.toBe(gradedSudokuDailySeed(101, "medium"));
    const raw = sudokuDailySeed(100);
    expect(gradedSudokuDailySeed(100, "medium") - raw).toBeGreaterThanOrEqual(0);
  });

  it("names a technique of the right tier somewhere in every hard puzzle", () => {
    const graded = gradedSudoku("hard", 7);
    expect(graded.logic.steps.some((s) => SUDOKU_TECHNIQUE_TIER[s.technique] === 3)).toBe(true);
  });
});

function fill(grid: SudokuValue[][], cell: number, digit: number): SudokuValue[][] {
  const next = grid.map((row) => [...row]);
  next[rowOf(cell)][columnOf(cell)] = digit;
  return next;
}

describe("hint bot", () => {
  it("clears graded puzzles of every difficulty using only the hints a player sees", () => {
    for (const difficulty of DIFFICULTIES) {
      for (let base = 1; base <= 5; base++) {
        const { puzzle } = gradedSudoku(difficulty, base * 7_777_777);
        let grid = puzzle.givens.map((row) => [...row]);
        // The bot keeps its own candidate eliminations, as a player keeps notes.
        const state = sudokuLogicState(grid);
        let hints = 0;
        while (grid.some((row) => row.some((v) => v === null)) && hints < 600) {
          const step = nextSudokuStep(state);
          expect(step).not.toBeNull();
          hints++;
          applySudokuStep(state, step!);
          if (step!.place) grid = fill(grid, step!.place.cell, step!.place.digit);
        }
        expect(grid).toEqual(puzzle.solution);
      }
    }
  }, 60_000);

  it("points at a wrong digit before anything else", () => {
    const { givens, solution } = generateSudokuPuzzle("medium", 9);
    const empty = givens.flat().findIndex((v) => v === null);
    const wrongDigit = (solution[rowOf(empty)][columnOf(empty)] % 9) + 1;
    const hint = sudokuHint(fill(givens, empty, wrongDigit), solution);
    expect(hint).toEqual({ kind: "wrong", cells: [empty] });
  });

  it("random play fails: filling empty cells with random digits never solves a puzzle", () => {
    let seed = 99;
    const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    let solved = 0;
    for (let base = 1; base <= 20; base++) {
      const { givens, solution } = generateSudokuPuzzle("medium", base);
      const grid = givens.map((row) => row.map((v) => v ?? 1 + Math.floor(random() * 9)));
      if (JSON.stringify(grid) === JSON.stringify(solution)) solved++;
    }
    expect(solved).toBe(0);
  });
});

describe("graded walk off the main thread", () => {
  it("the async walk finds the same seed as the sync one, and the cache re-checks it", async () => {
    const { gradedSudoku, gradedSudokuAsync, cachedGradedSeed, rememberGradedSeed } = await import("./sudoku-grade");
    const sync = gradedSudoku("hard", 12345);
    const async = await gradedSudokuAsync("hard", 12345, { sliceMs: 1 });
    expect(async?.seed).toBe(sync.seed);
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    expect(cachedGradedSeed("hard", 12345, storage)).toBeNull();
    rememberGradedSeed("hard", 12345, sync.seed, storage);
    expect(cachedGradedSeed("hard", 12345, storage)).toBe(sync.seed);
    // A poisoned cache entry whose puzzle is not hard-tier is ignored.
    let poison = 1;
    while (solveSudokuByLogic(generateSudokuPuzzle("hard", poison).givens).tier === 3) poison++;
    rememberGradedSeed("hard", 7, poison, storage);
    expect(cachedGradedSeed("hard", 7, storage)).toBeNull();
  });
});

describe("placement hints", () => {
  it("every hint on a hard puzzle places the solution digit, and some name a tier-3 idea", async () => {
    const { sudokuNextPlacement } = await import("./sudoku-logic");
    const { puzzle } = gradedSudoku("hard", 777);
    const grid = puzzle.givens.map((row) => [...row]) as SudokuValue[][];
    let hardSeen = false;
    for (let i = 0; i < 81; i++) {
      const hint = sudokuNextPlacement(grid, puzzle.solution);
      if (hint.kind !== "place") break;
      expect(hint.digit).toBe(puzzle.solution[Math.floor(hint.cell / 9)][hint.cell % 9]);
      expect(grid[Math.floor(hint.cell / 9)][hint.cell % 9]).toBeNull();
      if (SUDOKU_TECHNIQUE_TIER[hint.technique] === 3) hardSeen = true;
      grid[Math.floor(hint.cell / 9)][hint.cell % 9] = hint.digit;
    }
    expect(grid.flat().every((v) => v !== null)).toBe(true);
    expect(hardSeen).toBe(true);
  });
});
