import { describe, expect, it } from "vitest";
import {
  applyTileRummyAction,
  createTileRummyState,
  isValidMeld,
  meldPoints,
  type RummyTile,
} from "../src/tile-rummy-authority";

describe("tile-rummy-authority", () => {
  it("deals 14 tiles per seat from a 106-tile bag", () => {
    const s = createTileRummyState(3, 42);
    expect(s.seats).toEqual(["seat-1", "seat-2", "seat-3"]);
    expect(s.racks["seat-1"]).toHaveLength(14);
    expect(s.racks["seat-2"]).toHaveLength(14);
    expect(s.racks["seat-3"]).toHaveLength(14);
    expect(s.bag).toHaveLength(106 - 42);
  });

  it("validates groups, runs, jokers, and 30-point initial meld rule", () => {
    const group: RummyTile[] = [
      { id: 1, color: "red", value: 10 },
      { id: 2, color: "blue", value: 10 },
      { id: 3, color: "amber", value: 10 },
    ];
    const runWithJoker: RummyTile[] = [
      { id: 4, color: "ink", value: 9 },
      { id: 5, color: "joker", value: 0 },
      { id: 6, color: "ink", value: 11 },
    ];
    const badGroup: RummyTile[] = [
      { id: 7, color: "red", value: 5 },
      { id: 8, color: "red", value: 5 },
      { id: 9, color: "blue", value: 5 },
    ];

    expect(isValidMeld(group)).toBe(true);
    expect(meldPoints(group)).toBe(30);
    expect(isValidMeld(runWithJoker)).toBe(true);
    expect(meldPoints(runWithJoker)).toBe(30);
    expect(isValidMeld(badGroup)).toBe(false);
  });

  it("enforces turn order, initial 30pt meld, draw, and win on empty rack", () => {
    const base = createTileRummyState(2, 7);
    const lowMeld: RummyTile[] = [
      { id: 101, color: "red", value: 2 },
      { id: 102, color: "blue", value: 2 },
      { id: 103, color: "amber", value: 2 },
    ];
    const openMeld: RummyTile[] = [
      { id: 201, color: "red", value: 11 },
      { id: 202, color: "blue", value: 11 },
      { id: 203, color: "amber", value: 11 },
    ];
    const custom = {
      ...base,
      racks: { "seat-1": [...lowMeld, ...openMeld], "seat-2": base.racks["seat-2"] },
    };

    expect(applyTileRummyAction(custom, { type: "draw" }, "seat-2")).toBeNull();
    expect(applyTileRummyAction(custom, { type: "play", melds: [[101, 102, 103]] }, "seat-1")).toBeNull();

    const s1 = applyTileRummyAction(custom, { type: "play", melds: [[201, 202, 203]] }, "seat-1");
    expect(s1).not.toBeNull();
    expect(s1!.opened["seat-1"]).toBe(true);
    expect(s1!.racks["seat-1"]).toHaveLength(3);
    expect(s1!.turnIndex).toBe(1);

    const s2 = applyTileRummyAction(s1!, { type: "draw" }, "seat-2");
    expect(s2).not.toBeNull();
    expect(s2!.turnIndex).toBe(0);

    const s3 = applyTileRummyAction(s2!, { type: "play", melds: [[101, 102, 103]] }, "seat-1");
    expect(s3).not.toBeNull();
    expect(s3!.winner).toBe("seat-1");
  });
});
