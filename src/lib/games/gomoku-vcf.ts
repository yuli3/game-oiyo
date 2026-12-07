// Gomoku "victory by continuous fours" (VCF) solver (2026-12-07, indie bar 5 and 8).
// The puzzle rule: every Black move must make a four (threaten five), so White's reply is forced, and Black must
// end in a five. A solver proves each puzzle has such a win of exactly the stated length and none shorter, and it
// judges the player's moves, so any winning move counts, not only the one the puzzle was built from.

import { GOMOKU_CELL_COUNT, GOMOKU_SIZE, getGomokuResult, type GomokuCell, type GomokuPlayer } from "./gomoku";

type Board = readonly GomokuCell[];

const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]] as const;

function other(player: GomokuPlayer): GomokuPlayer {
  return player === 1 ? 2 : 1;
}

/** Empty points where `player` would make five (or more) at once. */
export function fivePoints(board: Board, player: GomokuPlayer): number[] {
  const out: number[] = [];
  for (let i = 0; i < GOMOKU_CELL_COUNT; i += 1) {
    if (board[i] !== null || !hasNeighbour(board, i, player)) continue;
    if (makesFive(board, i, player)) out.push(i);
  }
  return out;
}

function hasNeighbour(board: Board, index: number, player: GomokuPlayer): boolean {
  const x = index % GOMOKU_SIZE;
  const y = Math.floor(index / GOMOKU_SIZE);
  for (const [dx, dy] of DIRS) {
    for (const sign of [-1, 1]) {
      const nx = x + dx * sign;
      const ny = y + dy * sign;
      if (nx < 0 || ny < 0 || nx >= GOMOKU_SIZE || ny >= GOMOKU_SIZE) continue;
      if (board[ny * GOMOKU_SIZE + nx] === player) return true;
    }
  }
  return false;
}

function makesFive(board: Board, index: number, player: GomokuPlayer): boolean {
  const x = index % GOMOKU_SIZE;
  const y = Math.floor(index / GOMOKU_SIZE);
  for (const [dx, dy] of DIRS) {
    let count = 1;
    for (const sign of [-1, 1]) {
      for (let d = 1; d < 5; d += 1) {
        const nx = x + dx * d * sign;
        const ny = y + dy * d * sign;
        if (nx < 0 || ny < 0 || nx >= GOMOKU_SIZE || ny >= GOMOKU_SIZE || board[ny * GOMOKU_SIZE + nx] !== player) break;
        count += 1;
      }
    }
    if (count >= 5) return true;
  }
  return false;
}

/**
 * Five points of `player` on the four lines through `index`, within four of it. Right after a stone lands on
 * `index`, these are the only new five points it can have made, so the solver checks ~32 points, not all 225.
 */
export function fivePointsThrough(board: Board, index: number, player: GomokuPlayer): number[] {
  const x = index % GOMOKU_SIZE;
  const y = Math.floor(index / GOMOKU_SIZE);
  const out: number[] = [];
  for (const [dx, dy] of DIRS) {
    for (let d = -4; d <= 4; d += 1) {
      if (d === 0) continue;
      const nx = x + dx * d;
      const ny = y + dy * d;
      if (nx < 0 || ny < 0 || nx >= GOMOKU_SIZE || ny >= GOMOKU_SIZE) continue;
      const point = ny * GOMOKU_SIZE + nx;
      if (board[point] === null && !out.includes(point) && makesFive(board, point, player)) out.push(point);
    }
  }
  return out;
}

/** Empty points within two of any stone: the only places a four can be made. */
function nearPoints(board: Board): number[] {
  const out: number[] = [];
  for (let i = 0; i < GOMOKU_CELL_COUNT; i += 1) {
    if (board[i] !== null) continue;
    const x = i % GOMOKU_SIZE;
    const y = Math.floor(i / GOMOKU_SIZE);
    let near = false;
    for (let dy = -2; dy <= 2 && !near; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= GOMOKU_SIZE || ny >= GOMOKU_SIZE) continue;
        if (board[ny * GOMOKU_SIZE + nx] !== null) { near = true; break; }
      }
    }
    if (near) out.push(i);
  }
  return out;
}

export type VcfMoveVerdict =
  /** The move made five: the puzzle is solved. */
  | { kind: "five" }
  /** Two or more ways to make five next (an open four or a double four): White cannot stop both. */
  | { kind: "unstoppable"; fives: number[] }
  /** One way to make five next, and the forced block still leaves a continuous-four win. */
  | { kind: "forcing"; block: number }
  /** The move is not a four, lets White win first, or leads nowhere. */
  | { kind: "wrong"; reason: "not-four" | "white-wins" | "no-win" };

/**
 * Shortest number of Black moves that wins by continuous fours from this position, at most `maxMoves`;
 * null if there is none. Black is to move. A position where White already threatens five has no VCF
 * unless Black can make five at once.
 */
export function vcfLength(board: Board, maxMoves: number, attacker: GomokuPlayer = 1): number | null {
  for (let n = 1; n <= maxMoves; n += 1) {
    if (vcfWithin(board as GomokuCell[], n, attacker)) return n;
  }
  return null;
}

/** Whether `attacker` (to move) wins by continuous fours within `moves` of their own moves. */
export function vcfWithin(board: GomokuCell[], moves: number, attacker: GomokuPlayer = 1): boolean {
  if (moves <= 0) return false;
  if (fivePoints(board, attacker).length > 0) return true;
  if (moves === 1) return false;
  const defender = other(attacker);
  if (fivePoints(board, defender).length > 0) return false;
  for (const point of nearPoints(board)) {
    board[point] = attacker;
    // The attacker had no five point before this move (checked above), so any five point now lies on a line
    // through it.
    const fives = fivePointsThrough(board, point, attacker);
    let win = false;
    if (fives.length >= 2) {
      win = true;
    } else if (fives.length === 1 && moves >= 3) {
      const block = fives[0];
      board[block] = defender;
      if (getGomokuResult(board, block) !== defender) win = vcfWithin(board, moves - 1, attacker);
      board[block] = null;
    }
    board[point] = null;
    if (win) return true;
  }
  return false;
}

/**
 * Judges one Black move in a puzzle with `movesLeft` Black moves remaining (including this one). A move is
 * right if it keeps a continuous-four win within the moves left; any such move counts.
 */
export function judgeVcfMove(board: Board, index: number, movesLeft: number, attacker: GomokuPlayer = 1): VcfMoveVerdict {
  if (board[index] !== null) return { kind: "wrong", reason: "not-four" };
  const next = board.slice() as GomokuCell[];
  next[index] = attacker;
  if (getGomokuResult(next, index) === attacker) return { kind: "five" };
  const defender = other(attacker);
  if (fivePoints(board, defender).length > 0) return { kind: "wrong", reason: "white-wins" };
  const fives = fivePoints(next, attacker);
  if (fives.length === 0) return { kind: "wrong", reason: "not-four" };
  if (fives.length >= 2) return movesLeft >= 2 ? { kind: "unstoppable", fives } : { kind: "wrong", reason: "no-win" };
  const block = fives[0];
  next[block] = defender;
  if (getGomokuResult(next, block) === defender) return { kind: "wrong", reason: "white-wins" };
  return vcfWithin(next, movesLeft - 1, attacker) ? { kind: "forcing", block } : { kind: "wrong", reason: "no-win" };
}

/** One winning first move from this position within `moves`, for hints and the solver bot; null if none. */
export function vcfFirstMove(board: Board, moves: number, attacker: GomokuPlayer = 1): number | null {
  const five = fivePoints(board, attacker)[0];
  if (five !== undefined) return five;
  for (const point of nearPoints(board)) {
    const verdict = judgeVcfMove(board, point, moves, attacker);
    if (verdict.kind !== "wrong") return point;
  }
  return null;
}
