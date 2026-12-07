import { describe, expect, it } from "vitest";
import { createGomokuBoard, getGomokuResult, type GomokuCell } from "./gomoku";
import {
  decodeGomokuPuzzle,
  encodeGomokuPuzzle,
  gomokuDailyIndex,
  gomokuPuzzleBoard,
  gomokuPuzzleStars,
  gomokuStageUnlocked,
  parseGomokuPuzzleProgress,
  recordGomokuStage,
  type GomokuPuzzle,
} from "./gomoku-puzzles";
import { GOMOKU_DAILY_CODES, GOMOKU_STAGE_CODES } from "./gomoku-puzzles-data";
import { fivePoints, fivePointsThrough, judgeVcfMove, vcfFirstMove, vcfLength } from "./gomoku-vcf";

const at = (x: number, y: number) => y * 15 + x;

function boardWith(black: number[], white: number[] = []): GomokuCell[] {
  const board = createGomokuBoard();
  for (const p of black) board[p] = 1;
  for (const p of white) board[p] = 2;
  return board;
}

/** Plays a puzzle out: `choose` picks Black's move, White blocks the one five point. */
function playPuzzle(puzzle: GomokuPuzzle, choose: (board: GomokuCell[], movesLeft: number) => number | null): boolean {
  let board = gomokuPuzzleBoard(puzzle);
  for (let left = puzzle.moves; left >= 1; left -= 1) {
    const move = choose(board, left);
    if (move === null || board[move] !== null) return false;
    const verdict = judgeVcfMove(board, move, left);
    if (verdict.kind === "wrong") return false;
    board = board.slice();
    board[move] = 1;
    if (verdict.kind === "five") return getGomokuResult(board, move) === 1;
    if (verdict.kind === "unstoppable") {
      board[verdict.fives[0]] = 2;
      continue;
    }
    board[verdict.block] = 2;
  }
  return false;
}

describe("continuous-four solver", () => {
  it("sees a five, an open four and a broken four", () => {
    const four = boardWith([at(5, 7), at(6, 7), at(7, 7), at(8, 7)]);
    expect(fivePoints(four, 1).sort((a, b) => a - b)).toEqual([at(4, 7), at(9, 7)]);
    const broken = boardWith([at(5, 7), at(6, 7), at(8, 7), at(9, 7)]);
    expect(fivePoints(broken, 1)).toEqual([at(7, 7)]);
  });

  it("finds a one-move open four and calls it two moves", () => {
    const board = boardWith([at(6, 7), at(7, 7), at(8, 7)]);
    expect(vcfLength(board, 4)).toBe(2);
    expect(judgeVcfMove(board, at(5, 7), 2).kind).toBe("unstoppable");
  });

  it("rejects a closed three: a four that is blocked at once leads nowhere", () => {
    const board = boardWith([at(6, 7), at(7, 7), at(8, 7)], [at(5, 7)]);
    expect(vcfLength(board, 3)).toBeNull();
    expect(judgeVcfMove(board, at(9, 7), 3)).toEqual({ kind: "wrong", reason: "no-win" });
  });

  it("refuses a move that is not a four, and any move while White threatens five", () => {
    const board = boardWith([at(6, 7), at(7, 7), at(8, 7)], [at(2, 2), at(3, 2), at(4, 2), at(5, 2)]);
    expect(judgeVcfMove(board, at(5, 7), 2)).toEqual({ kind: "wrong", reason: "white-wins" });
    const quiet = boardWith([at(6, 7), at(7, 7)]);
    expect(judgeVcfMove(quiet, at(9, 9), 3)).toEqual({ kind: "wrong", reason: "not-four" });
  });
});

describe("solver shortcut", () => {
  it("after a move on a board with no five point, the five points through that move are all the five points", () => {
    let seed = 11;
    const random = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    let checked = 0;
    let fours = 0;
    for (let k = 0; k < 4000; k += 1) {
      const board = createGomokuBoard();
      const stones = 6 + Math.floor(random() * 16);
      for (let s = 0; s < stones; s += 1) board[(3 + Math.floor(random() * 9)) * 15 + 3 + Math.floor(random() * 9)] = s % 2 === 0 ? 1 : 2;
      if (fivePoints(board, 1).length > 0) continue;
      const empty = board.map((cell, i) => (cell === null ? i : -1)).filter((i) => i >= 0);
      // Mostly next to Black's own stones, so many moves make a four.
      const near = empty.filter((i) => [-16, -15, -14, -1, 1, 14, 15, 16].some((d) => board[i + d] === 1));
      const pool = near.length && random() < 0.8 ? near : empty;
      const move = pool[Math.floor(random() * pool.length)];
      board[move] = 1;
      if (getGomokuResult(board, move) === 1) continue;
      const all = fivePoints(board, 1).sort((a, b) => a - b);
      expect(fivePointsThrough(board, move, 1).sort((a, b) => a - b)).toEqual(all);
      checked += 1;
      if (all.length > 0) fours += 1;
    }
    expect(checked).toBeGreaterThan(2000);
    // The case that matters: moves that did make a four.
    expect(fours).toBeGreaterThan(40);
  });
});

describe("gomoku puzzle data", () => {
  const stages = GOMOKU_STAGE_CODES.map(decodeGomokuPuzzle);
  const daily = GOMOKU_DAILY_CODES.map(decodeGomokuPuzzle);

  it("has 30 stages and 200 daily puzzles that all decode and round-trip", () => {
    expect(stages).toHaveLength(30);
    expect(daily).toHaveLength(200);
    for (const [code, puzzle] of [...GOMOKU_STAGE_CODES.map((c, i) => [c, stages[i]] as const), ...GOMOKU_DAILY_CODES.map((c, i) => [c, daily[i]] as const)]) {
      expect(puzzle).not.toBeNull();
      expect(encodeGomokuPuzzle(puzzle!)).toBe(code);
    }
  });

  it("stages climb from 2 to 5 moves and never drop by more than one", () => {
    const lengths = stages.map((p) => p!.moves);
    expect(lengths[0]).toBe(2);
    expect(lengths.at(-1)).toBe(5);
    for (let i = 1; i < lengths.length; i += 1) expect(lengths[i]).toBeGreaterThanOrEqual(lengths[i - 1] - 1);
  });

  it("every puzzle is proven: the shortest continuous-four win is exactly its length, and no one can make five yet", () => {
    for (const puzzle of [...stages, ...daily]) {
      const board = gomokuPuzzleBoard(puzzle!);
      expect(fivePoints(board, 1)).toEqual([]);
      expect(fivePoints(board, 2)).toEqual([]);
      expect(vcfLength(board, puzzle!.moves)).toBe(puzzle!.moves);
    }
  }, 60_000);

  it("the solver bot clears all 30 stages", () => {
    const cleared = stages.filter((p) => playPuzzle(p!, (board, left) => vcfFirstMove(board, left)));
    expect(cleared).toHaveLength(30);
  }, 60_000);

  it("random fours fail often: a player who makes any four at random loses most stages of 3 moves or more", () => {
    let seed = 7;
    const random = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const randomFour = (board: GomokuCell[]) => {
      const fours: number[] = [];
      for (let i = 0; i < board.length; i += 1) {
        if (board[i] !== null) continue;
        const next = board.slice();
        next[i] = 1;
        if (getGomokuResult(next, i) === 1 || fivePoints(next, 1).length > 0) fours.push(i);
      }
      return fours.length ? fours[Math.floor(random() * fours.length)] : null;
    };
    const hard = stages.filter((p) => p!.moves >= 3);
    const failed = hard.filter((p) => !playPuzzle(p!, randomFour)).length;
    expect(failed).toBeGreaterThan(hard.length / 2);
  }, 60_000);
});

describe("gomoku puzzle progress", () => {
  it("scores stars from slips and hints", () => {
    expect(gomokuPuzzleStars(0, 0)).toBe(3);
    expect(gomokuPuzzleStars(1, 0)).toBe(2);
    expect(gomokuPuzzleStars(0, 1)).toBe(1);
    expect(gomokuPuzzleStars(4, 0)).toBe(1);
  });

  it("unlocks stages in order and keeps the best stars", () => {
    let progress = parseGomokuPuzzleProgress(null);
    expect(gomokuStageUnlocked(progress, 0)).toBe(true);
    expect(gomokuStageUnlocked(progress, 1)).toBe(false);
    progress = recordGomokuStage(progress, 0, 2);
    progress = recordGomokuStage(progress, 0, 1);
    expect(progress.stars[0]).toBe(2);
    expect(gomokuStageUnlocked(progress, 1)).toBe(true);
  });

  it("reads stored progress and falls back on bad data", () => {
    expect(parseGomokuPuzzleProgress(JSON.stringify({ stars: [3, 9, "x", 1] }))).toEqual({ stars: [3, 0, 0, 1] });
    expect(parseGomokuPuzzleProgress("{bad")).toEqual({ stars: [] });
  });

  it("maps any day, even before the epoch, onto the daily pool", () => {
    expect(gomokuDailyIndex(0, 200)).toBe(0);
    expect(gomokuDailyIndex(201, 200)).toBe(1);
    expect(gomokuDailyIndex(-1, 200)).toBe(199);
  });
});
