// Gomoku four-chain puzzles: 30 stages and a daily puzzle (2026-12-07, indie bar 5).
// Black to move wins by making a four every move. White's reply is forced and played by the game. The data lives
// in gomoku-puzzles-data.ts (generated) and is loaded only when the player opens the puzzles.

import { createGomokuBoard, GOMOKU_CELL_COUNT, type GomokuCell } from "./gomoku";

export interface GomokuPuzzle {
  /** Black moves needed, the last one making five. */
  moves: number;
  black: number[];
  white: number[];
}

const pair = (n: number) => n.toString(36).padStart(2, "0");

export function encodeGomokuPuzzle(puzzle: GomokuPuzzle): string {
  return `${puzzle.moves}:${puzzle.black.map(pair).join("")}:${puzzle.white.map(pair).join("")}`;
}

export function decodeGomokuPuzzle(code: string): GomokuPuzzle | null {
  const [moves, black, white] = code.split(":");
  const n = Number(moves);
  if (!Number.isInteger(n) || n < 1 || black === undefined || white === undefined) return null;
  const points = (text: string) => {
    const out: number[] = [];
    for (let i = 0; i + 1 < text.length; i += 2) out.push(parseInt(text.slice(i, i + 2), 36));
    return out;
  };
  const puzzle = { moves: n, black: points(black), white: points(white) };
  const all = [...puzzle.black, ...puzzle.white];
  if (all.some((p) => !Number.isInteger(p) || p < 0 || p >= GOMOKU_CELL_COUNT) || new Set(all).size !== all.length) return null;
  return puzzle;
}

export function gomokuPuzzleBoard(puzzle: GomokuPuzzle): GomokuCell[] {
  const board = createGomokuBoard();
  for (const p of puzzle.black) board[p] = 1;
  for (const p of puzzle.white) board[p] = 2;
  return board;
}

/** Which daily puzzle a day gets: the pool repeats after its length. */
export function gomokuDailyIndex(day: number, poolSize: number): number {
  return ((day % poolSize) + poolSize) % poolSize;
}

export const GOMOKU_PUZZLE_PROGRESS_KEY = "oiyo:gomoku-puzzles:v1";

export interface GomokuPuzzleProgress {
  /** Stars per cleared stage (index = stage), 1 to 3. */
  stars: number[];
}

/** 3 stars with no wrong move and no hint, 2 with one slip, 1 otherwise. */
export function gomokuPuzzleStars(wrongMoves: number, hintsUsed: number): 1 | 2 | 3 {
  const slips = wrongMoves + hintsUsed * 2;
  return slips === 0 ? 3 : slips === 1 ? 2 : 1;
}

/** Stage `index` is open when every stage before it is cleared. */
export function gomokuStageUnlocked(progress: GomokuPuzzleProgress, index: number): boolean {
  for (let i = 0; i < index; i += 1) if (!progress.stars[i]) return false;
  return true;
}

export function recordGomokuStage(progress: GomokuPuzzleProgress, index: number, stars: number): GomokuPuzzleProgress {
  const next = progress.stars.slice();
  while (next.length <= index) next.push(0);
  next[index] = Math.max(next[index] ?? 0, stars);
  return { stars: next };
}

export function parseGomokuPuzzleProgress(raw: string | null): GomokuPuzzleProgress {
  if (!raw) return { stars: [] };
  try {
    const value = JSON.parse(raw) as Partial<GomokuPuzzleProgress>;
    if (!Array.isArray(value.stars)) return { stars: [] };
    return { stars: value.stars.map((s) => (typeof s === "number" && s >= 1 && s <= 3 ? Math.floor(s) : 0)) };
  } catch {
    return { stars: [] };
  }
}

export function loadGomokuPuzzleProgress(): GomokuPuzzleProgress {
  try { return parseGomokuPuzzleProgress(window.localStorage.getItem(GOMOKU_PUZZLE_PROGRESS_KEY)); } catch { return { stars: [] }; }
}

export function storeGomokuPuzzleProgress(progress: GomokuPuzzleProgress): void {
  try { window.localStorage.setItem(GOMOKU_PUZZLE_PROGRESS_KEY, JSON.stringify(progress)); } catch { /* private mode */ }
}
