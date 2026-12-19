import { describe, expect, it } from "vitest";
import { applyReversiAction, createReversiState, legalMovesFor } from "../src/reversi-authority";

describe("reversi-authority", () => {
  it("starts with standard 4 center discs and 4 legal opening moves for black", () => {
    const state = createReversiState();
    expect(state.turn).toBe(1);
    expect(legalMovesFor(state.board, 1).sort((a, b) => a - b)).toEqual([19, 26, 37, 44]);
  });

  it("enforces turn order, seat assignment, flips, and rejects spectator/illegal moves", () => {
    const s0 = createReversiState();
    expect(applyReversiAction(s0, { index: 19 }, "seat-2")).toBeNull();
    expect(applyReversiAction(s0, { index: 19 }, "seat-3")).toBeNull();
    expect(applyReversiAction(s0, { index: 0 }, "seat-1")).toBeNull();

    const s1 = applyReversiAction(s0, { index: 19 }, "seat-1");
    expect(s1).not.toBeNull();
    expect(s1!.turn).toBe(2);
    expect(s1!.board[19]).toBe(1);
    expect(s1!.board[27]).toBe(1);
    expect(s1!.lastMove).toBe(19);
    expect(s1!.seatMark["seat-1"]).toBe(1);

    const s2 = applyReversiAction(s1!, { index: 18 }, "seat-2");
    expect(s2).not.toBeNull();
    expect(s2!.turn).toBe(1);
    expect(s2!.board[18]).toBe(2);
    expect(s2!.board[27]).toBe(2);
  });

  it("handles game over and determines winner by disc count", () => {
    const board = new Array<0 | 1 | 2>(64).fill(1);
    board[0] = 0;
    board[1] = 2;
    board[2] = 1;
    const endState = applyReversiAction(
      { board, turn: 1, winner: null, seatMark: { "seat-1": 1, "seat-2": 2 }, lastMove: null, passedBy: null },
      { index: 0 },
      "seat-1",
    );
    expect(endState).not.toBeNull();
    expect(endState!.winner).toBe(1);
    expect(applyReversiAction(endState!, { index: 0 }, "seat-2")).toBeNull();
  });
});
