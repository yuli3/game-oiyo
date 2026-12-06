import { describe, expect, it } from 'vitest';
import { MINESWEEPER_DIFFICULTIES, createNoGuessMinesweeperBoard, findMinesweeperHint, minesweeperDailySeed, revealMinesweeperCell, toggleMinesweeperFlag, type MinesweeperBoard } from './minesweeper';
import { dayIndex } from './daily';
import { MINESWEEPER_STAGE_COUNT, createMinesweeperStageBoard, minesweeperStageDifficulty } from './minesweeper-stages';

// Indie bar 8: a bot plays every stage with nothing but the in-game logic hint (no peeking at mines) and must clear
// it. A stage the hint cannot finish would force a guess, which the stage mode promises never to ask for.
function playWithHints(start: MinesweeperBoard, mineCount: number): { status: 'playing' | 'won' | 'lost'; moves: number } {
  let board = start;
  let status: 'playing' | 'won' | 'lost' = 'playing';
  let moves = 0;
  while (status === 'playing' && moves < 2000) {
    const hint = findMinesweeperHint(board);
    if (!hint) break;
    for (const { x, y } of hint.targets) {
      if (hint.conclusion === 'mine') {
        if (!board[y][x].isFlagged) board = toggleMinesweeperFlag(board, x, y, mineCount);
      } else if (!board[y][x].isRevealed) {
        const r = revealMinesweeperCell(board, x, y);
        board = r.board;
        status = r.status;
        if (status !== 'playing') break;
      }
      moves += 1;
    }
  }
  return { status, moves };
}

describe('minesweeper stage bot', () => {
  it('clears all 30 stages with logic hints alone', () => {
    for (let i = 0; i < MINESWEEPER_STAGE_COUNT; i += 1) {
      const { board } = createMinesweeperStageBoard(i);
      const result = playWithHints(board, minesweeperStageDifficulty(i).mineCount);
      expect({ stage: i + 1, status: result.status }).toEqual({ stage: i + 1, status: 'won' });
    }
  });

  // The daily board is the one players share, so the no-guess promise has to hold for it too: a year of dates from
  // today, each generated exactly as the page does (same seed, centre opening) and played with hints alone.
  it('clears a year of daily boards with logic hints alone', () => {
    const difficulty = MINESWEEPER_DIFFICULTIES.intermediate;
    const cx = Math.floor(difficulty.width / 2);
    const cy = Math.floor(difficulty.height / 2);
    const start = dayIndex(new Date(2026, 11, 1));
    for (let day = start; day < start + 365; day += 1) {
      const generated = createNoGuessMinesweeperBoard(difficulty, cx, cy, minesweeperDailySeed(day));
      const opened = revealMinesweeperCell(generated.board, cx, cy).board;
      const result = playWithHints(opened, difficulty.mineCount);
      expect({ day, verified: generated.verifiedNoGuess, status: result.status }).toEqual({ day, verified: true, status: 'won' });
    }
  });

  it('loses when it digs at random, so the boards ask for thought', () => {
    let losses = 0;
    for (let i = 10; i < MINESWEEPER_STAGE_COUNT; i += 1) {
      let { board } = createMinesweeperStageBoard(i);
      let seed = i * 7919;
      for (let n = 0; n < 40; n += 1) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        const hidden = board.flat().filter((c) => !c.isRevealed && !c.isFlagged);
        if (hidden.length === 0) break;
        const pick = hidden[seed % hidden.length];
        const r = revealMinesweeperCell(board, pick.x, pick.y);
        board = r.board;
        if (r.status === 'lost') { losses += 1; break; }
        if (r.status === 'won') break;
      }
    }
    expect(losses).toBeGreaterThan(15);
  });
});
