import { describe, expect, it } from 'vitest';
import { chessApplyState, chessInCheck, chessLegalStateMoves, type ChessMove, type ChessState } from './ai/chess';
import { chessSquareName, formatChessMove } from './chess-notation';
import {
  DAILY_CHESS_PUZZLES,
  getDailyChessPuzzle,
  isDailyChessSolution,
} from './chess-daily-puzzles';

function stateFromFen(fen: string): ChessState {
  const fields = fen.split(' ');
  expect(fields).toHaveLength(6);
  const [placement, turn, rights, ep, halfmove, fullmove] = fields;
  expect(['w', 'b']).toContain(turn);
  const board = placement.split('/').map((rank) => [...rank].flatMap((symbol) => {
    if (/^[1-8]$/.test(symbol)) return Array<string | null>(Number(symbol)).fill(null);
    expect(symbol).toMatch(/^[prnbqkPRNBQK]$/);
    return [symbol];
  }));
  expect(board).toHaveLength(8);
  board.forEach((rank) => expect(rank).toHaveLength(8));
  for (const king of ['K', 'k']) expect(board.flat().filter((piece) => piece === king)).toHaveLength(1);
  return {
    board,
    whiteToMove: turn === 'w',
    castling: { K: rights.includes('K'), Q: rights.includes('Q'), k: rights.includes('k'), q: rights.includes('q') },
    enPassant: ep === '-' ? null : [8 - Number(ep[1]), ep.charCodeAt(0) - 97],
    halfmoveClock: Number(halfmove),
    fullmoveNumber: Number(fullmove),
  };
}

function uci(move: ChessMove): string {
  return `${chessSquareName(move.from)}${chessSquareName(move.to)}${move.promotion ?? ''}`;
}

describe('daily chess tactical puzzles', () => {
  it.each(DAILY_CHESS_PUZZLES)('$id has a legal mate-in-one solution and matching SAN', (puzzle) => {
    const state = stateFromFen(puzzle.fen);
    expect(state.whiteToMove).toBe(puzzle.sideToMove === 'white');
    // The opponent just moved, so its king cannot already be in check.
    expect(chessInCheck(state.board, !state.whiteToMove)).toBe(false);
    const move = chessLegalStateMoves(state).find((candidate) => uci(candidate) === puzzle.bestMoveUci);
    expect(move, puzzle.bestMoveUci).toBeDefined();
    const next = chessApplyState(state, move!);
    expect(chessInCheck(next.board, state.whiteToMove)).toBe(false);
    expect(chessInCheck(next.board, next.whiteToMove)).toBe(true);
    expect(chessLegalStateMoves(next)).toHaveLength(0);
    expect(formatChessMove(state, move!, next)).toBe(puzzle.solutionSan);
  });

  it('returns the same puzzle on the same calendar day and cycles cleanly', () => {
    const a = new Date(2026, 11, 28, 8, 0);
    const b = new Date(2026, 11, 28, 22, 30);
    const c = new Date(2026, 11, 29, 0, 5);
    expect(getDailyChessPuzzle(a).id).toBe(getDailyChessPuzzle(b).id);
    expect(getDailyChessPuzzle(a).id).not.toBe(getDailyChessPuzzle(c).id);
  });

  it('validates UCI solutions for every puzzle in the pool', () => {
    expect(DAILY_CHESS_PUZZLES.length).toBeGreaterThanOrEqual(7);
    for (const p of DAILY_CHESS_PUZZLES) {
      expect(isDailyChessSolution(p, p.bestMoveUci)).toBe(true);
      expect(isDailyChessSolution(p, p.bestMoveUci.toUpperCase())).toBe(true);
      expect(isDailyChessSolution(p, 'a2a3')).toBe(false);
    }
  });
});
