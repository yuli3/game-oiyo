import type { FreeCellState } from "./freecell";
import type { FreeCellSolverMove } from "./freecell-solver";

/** Node budgets: proving a fresh deal, answering a hint, checking for a dead end after a move. */
export const FREECELL_SOLVER_BUDGET = { prove: 200_000, hint: 200_000, check: 120_000 } as const;

export type FreeCellSolvePurpose = keyof typeof FREECELL_SOLVER_BUDGET;

export type FreeCellSolveRequest = {
  type: "solve";
  requestId: number;
  purpose: FreeCellSolvePurpose;
  state: FreeCellState;
  maxNodes: number;
};

/**
 * winnable: a full solution was found (next is its first player move).
 * lost: the search ran out of positions, so this position can no longer be won.
 * unknown: the budget ran out first; say nothing.
 */
export type FreeCellSolveResponse = {
  type: "result";
  requestId: number;
  purpose: FreeCellSolvePurpose;
  status: "winnable" | "lost" | "unknown";
  next: FreeCellSolverMove | null;
  playerMoves: number | null;
};
