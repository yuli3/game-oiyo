/**
 * Daily Chess Tactics & Mate-in-1/2 Puzzle Pool (Listdle Daily Chess ready).
 *
 * Every calendar day deterministically selects one verified tactical puzzle via `dayIndex(now)`.
 * Used by ChessBoard & future Daily Chess links without changing standard 3D/2D play.
 */

import { dayIndex } from './daily';

export interface DailyChessPuzzle {
  readonly id: string;
  readonly title: { readonly ko: string; readonly en: string };
  readonly fen: string;
  readonly sideToMove: 'white' | 'black';
  readonly bestMoveUci: string; // e.g. 'e4e5'
  readonly solutionSan: string;
  readonly theme: string;
}

export const DAILY_CHESS_PUZZLES: readonly DailyChessPuzzle[] = [
  {
    id: 'mate-01',
    title: { ko: '백번 메이트 인 1 (백 랭크)', en: 'Back-Rank Mate in 1' },
    fen: '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1',
    sideToMove: 'white',
    bestMoveUci: 'e1e8',
    solutionSan: 'Re8#',
    theme: 'back-rank',
  },
  {
    id: 'mate-02',
    title: { ko: '스콜라스 메이트 패턴', en: 'Queen & Bishop Mate in 1' },
    fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
    sideToMove: 'white',
    bestMoveUci: 'h5f7',
    solutionSan: 'Qxf7#',
    theme: 'f7-attack',
  },
  {
    id: 'mate-03',
    title: { ko: '스모더드 나이트 메이트', en: 'Smothered Mate in 1' },
    fen: '6rk/5Npp/8/8/8/8/6PP/6K1 w - - 0 1',
    sideToMove: 'white',
    bestMoveUci: 'f7h6',
    solutionSan: 'Nh6#',
    theme: 'smothered',
  },
  {
    id: 'mate-04',
    title: { ko: '더블 룩 사다리 메이트', en: 'Ladder Mate in 1' },
    fen: '3k4/R7/1R6/8/8/8/8/6K1 w - - 0 1',
    sideToMove: 'white',
    bestMoveUci: 'b6b8',
    solutionSan: 'Rb8#',
    theme: 'ladder',
  },
  {
    id: 'mate-05',
    title: { ko: '퀸 코너 메이트', en: 'Supported Queen Mate in 1' },
    fen: '6k1/5Q2/6K1/8/8/8/8/8 w - - 0 1',
    sideToMove: 'white',
    bestMoveUci: 'f7g7',
    solutionSan: 'Qg7#',
    theme: 'queen-mate',
  },
  {
    id: 'mate-06',
    title: { ko: '아라비안 나이트-룩 메이트', en: 'Arabian Mate in 1' },
    fen: '7k/7R/5N2/8/8/8/8/6K1 w - - 0 1',
    sideToMove: 'white',
    bestMoveUci: 'h7h8',
    solutionSan: 'Rxh8#',
    theme: 'arabian',
  },
  {
    id: 'mate-07',
    title: { ko: '비숍 콤비네이션 메이트', en: 'Corner Bishop Battery Mate in 1' },
    fen: '5rk1/5Qpp/8/8/2B5/8/6PP/6K1 w - - 0 1',
    sideToMove: 'white',
    bestMoveUci: 'f7f8',
    solutionSan: 'Qxf8#',
    theme: 'battery',
  },
];

/** Returns the exact same tactical puzzle for everyone on a given calendar day. */
export function getDailyChessPuzzle(now: Date = new Date()): DailyChessPuzzle {
  const idx = Math.abs(dayIndex(now)) % DAILY_CHESS_PUZZLES.length;
  return DAILY_CHESS_PUZZLES[idx];
}

/** Checks whether a UCI move (e.g. "e1e8") solves the puzzle (case-insensitive). */
export function isDailyChessSolution(puzzle: DailyChessPuzzle, uciMove: string): boolean {
  return uciMove.trim().toLowerCase() === puzzle.bestMoveUci.toLowerCase();
}
