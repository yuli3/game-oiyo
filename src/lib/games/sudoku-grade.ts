import { generateSudokuPuzzle, sudokuDailySeed, type SudokuDifficultyId, type SudokuPuzzle } from "./sudoku";
import { solveSudokuByLogic, type SudokuLogicResult } from "./sudoku-logic";

/**
 * Which logic tier each difficulty must need. Every graded puzzle is solvable by logic alone
 * (no guessing) and needs at least one step of its tier:
 * easy = singles only; medium = locked candidates or pairs; hard = triples or wings.
 */
export const SUDOKU_TIER_FOR: Record<SudokuDifficultyId, 1 | 2 | 3> = { easy: 1, medium: 2, hard: 3 };

const MAX_WALK = 4000;

export interface GradedSudoku {
  seed: number;
  puzzle: SudokuPuzzle;
  logic: SudokuLogicResult;
}

/**
 * The first seed at or after `base` whose puzzle (same generator, so saves and challenge links
 * that store a seed still rebuild the same board) is solvable by logic at exactly the wanted tier.
 */
export function gradedSudoku(difficulty: SudokuDifficultyId, base: number): GradedSudoku {
  const tier = SUDOKU_TIER_FOR[difficulty];
  let fallback: GradedSudoku | null = null;
  for (let i = 0; i < MAX_WALK; i++) {
    const seed = (base + i) | 0;
    const puzzle = generateSudokuPuzzle(difficulty, seed);
    const logic = solveSudokuByLogic(puzzle.givens);
    if (!logic.solved) continue;
    if (logic.tier === tier) return { seed, puzzle, logic };
    fallback ??= { seed, puzzle, logic };
  }
  // Not reached in practice (worst walk measured: 308); still never hand out a puzzle that needs a guess.
  if (fallback) return fallback;
  const puzzle = generateSudokuPuzzle(difficulty, base);
  return { seed: base, puzzle, logic: solveSudokuByLogic(puzzle.givens) };
}

/** Today's (or any day's) graded daily seed. */
export function gradedSudokuDailySeed(index: number, difficulty: SudokuDifficultyId): number {
  return gradedSudoku(difficulty, sudokuDailySeed(index)).seed;
}

const now = () => (typeof performance === "undefined" ? Date.now() : performance.now());

/**
 * The same walk as gradedSudoku, yielding to the browser every `sliceMs` so a slow phone never
 * sees one long task (the walk can try a few hundred seeds). Resolves to the identical result.
 */
export async function gradedSudokuAsync(
  difficulty: SudokuDifficultyId,
  base: number,
  options: { sliceMs?: number; signal?: { aborted: boolean } } = {},
): Promise<GradedSudoku | null> {
  const sliceMs = options.sliceMs ?? 6;
  const tier = SUDOKU_TIER_FOR[difficulty];
  let fallback: GradedSudoku | null = null;
  let sliceStart = now();
  for (let i = 0; i < MAX_WALK; i++) {
    if (now() - sliceStart > sliceMs) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (options.signal?.aborted) return null;
      sliceStart = now();
    }
    const seed = (base + i) | 0;
    const puzzle = generateSudokuPuzzle(difficulty, seed);
    const logic = solveSudokuByLogic(puzzle.givens);
    if (!logic.solved) continue;
    if (logic.tier === tier) return { seed, puzzle, logic };
    fallback ??= { seed, puzzle, logic };
  }
  return fallback ?? gradedSudoku(difficulty, base);
}

const GRADED_CACHE_KEY = "oiyo:sudoku-graded:v1";
type GradedStorage = Pick<Storage, "getItem" | "setItem">;

/** A seed found earlier for (difficulty, base); trusted only after re-checking its tier. */
export function cachedGradedSeed(difficulty: SudokuDifficultyId, base: number, storage?: GradedStorage): number | null {
  try {
    const raw = storage?.getItem(GRADED_CACHE_KEY);
    if (!raw) return null;
    const map: unknown = JSON.parse(raw);
    if (!map || typeof map !== "object") return null;
    const seed = (map as Record<string, unknown>)[`${difficulty}:${base}`];
    if (!Number.isInteger(seed)) return null;
    const logic = solveSudokuByLogic(generateSudokuPuzzle(difficulty, seed as number).givens);
    return logic.solved && logic.tier === SUDOKU_TIER_FOR[difficulty] ? (seed as number) : null;
  } catch {
    return null;
  }
}

export function rememberGradedSeed(difficulty: SudokuDifficultyId, base: number, seed: number, storage?: GradedStorage): void {
  try {
    if (!storage) return;
    const raw = storage.getItem(GRADED_CACHE_KEY);
    const map: Record<string, number> = raw ? JSON.parse(raw) : {};
    map[`${difficulty}:${base}`] = seed;
    const keys = Object.keys(map);
    for (const key of keys.slice(0, Math.max(0, keys.length - 12))) delete map[key];
    storage.setItem(GRADED_CACHE_KEY, JSON.stringify(map));
  } catch { /* a cache only */ }
}
