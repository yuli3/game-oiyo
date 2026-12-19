import { describe, expect, it } from "vitest";
import {
  activeLiveSeat,
  buildLivePlayAction,
  formatLiveTileLabel,
  isLiveTileRummyState,
  isMyLiveTurn,
  sortLiveRack,
  type LiveTileRummyState,
} from "./tile-rummy-live-sync";

function sampleState(overrides: Partial<LiveTileRummyState> = {}): LiveTileRummyState {
  return {
    bag: [{ id: 100, color: "red", value: 1 }],
    table: [],
    racks: {
      "seat-1": [
        { id: 3, color: "blue", value: 5 },
        { id: 1, color: "red", value: 10 },
        { id: 2, color: "red", value: 2 },
        { id: 4, color: "joker", value: 0 },
      ],
      "seat-2": [{ id: 5, color: "ink", value: 7 }],
    },
    opened: { "seat-1": false, "seat-2": false },
    seats: ["seat-1", "seat-2"],
    turnIndex: 0,
    winner: null,
    ...overrides,
  };
}

describe("tile-rummy-live-sync", () => {
  it("validates live room snapshots and detects active turn", () => {
    const state = sampleState();
    expect(isLiveTileRummyState(state)).toBe(true);
    expect(isLiveTileRummyState(null)).toBe(false);
    expect(activeLiveSeat(state)).toBe("seat-1");
    expect(isMyLiveTurn(state, "seat-1")).toBe(true);
    expect(isMyLiveTurn(state, "seat-2")).toBe(false);
    expect(isMyLiveTurn(sampleState({ winner: "seat-1" }), "seat-1")).toBe(false);
  });

  it("sorts rack tiles deterministically by color and value", () => {
    const sorted = sortLiveRack(sampleState().racks["seat-1"]);
    expect(sorted.map(formatLiveTileLabel)).toEqual(["R2", "R10", "B5", "★"]);
  });

  it("builds a play action only when at least 3 distinct tiles are selected", () => {
    expect(buildLivePlayAction([1, 2])).toBeNull();
    expect(buildLivePlayAction([1, 1, 2])).toBeNull();
    expect(buildLivePlayAction([10, 11, 12])).toEqual({ type: "play", melds: [[10, 11, 12]] });
  });
});
