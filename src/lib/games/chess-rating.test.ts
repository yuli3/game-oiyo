import { describe, expect, it } from "vitest";
import { CHESS_RATING_START, applyChessResult, chessRatingDelta, freshChessRating, parseChessRating } from "./chess-rating";

describe("chess rating against the AI", () => {
  it("rewards beating a stronger level more than a weaker one", () => {
    expect(chessRatingDelta(CHESS_RATING_START, 3, 1)).toBeGreaterThan(chessRatingDelta(CHESS_RATING_START, 1, 1));
    expect(chessRatingDelta(CHESS_RATING_START, 1, 1)).toBeGreaterThan(0);
  });

  it("costs more to lose to a weaker level", () => {
    expect(chessRatingDelta(CHESS_RATING_START, 1, 0)).toBeLessThan(chessRatingDelta(CHESS_RATING_START, 3, 0));
  });

  it("gains a little from a draw against a stronger level", () => {
    expect(chessRatingDelta(CHESS_RATING_START, 3, 0.5)).toBeGreaterThan(0);
    expect(chessRatingDelta(CHESS_RATING_START, 1, 0.5)).toBeLessThan(0);
  });

  it("counts games, keeps the best and never drops below the floor", () => {
    let r = freshChessRating();
    for (let i = 0; i < 200; i += 1) r = applyChessResult(r, 1, 0).next;
    expect(r.rating).toBe(100);
    expect(r.games).toBe(200);
    expect(r.best).toBe(CHESS_RATING_START);
  });

  it("reads a stored rating and falls back on bad data", () => {
    expect(parseChessRating(JSON.stringify({ rating: 1234.4, games: 5, best: 1300 }))).toEqual({ rating: 1234, games: 5, best: 1300 });
    expect(parseChessRating("{bad")).toEqual(freshChessRating());
    expect(parseChessRating(JSON.stringify({ rating: "x" }))).toEqual(freshChessRating());
    expect(parseChessRating(null)).toEqual(freshChessRating());
  });

  it("remembers the last level picked and keeps it through a result", () => {
    const stored = parseChessRating(JSON.stringify({ rating: 900, games: 2, best: 900, level: 3 }));
    expect(stored.level).toBe(3);
    expect(applyChessResult(stored, 3, 1).next.level).toBe(3);
    expect(parseChessRating(JSON.stringify({ rating: 900, games: 2, best: 900, level: 9 })).level).toBeUndefined();
  });
});
