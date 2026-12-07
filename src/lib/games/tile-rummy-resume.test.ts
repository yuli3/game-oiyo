import { describe, expect, it } from "vitest";

import { applyRummy, createTileRummy } from "./tile-rummy";
import { parseTileRummySnapshot, shouldSaveHand, type TileRummySnapshot } from "./tile-rummy-resume";

function snapshot(overrides: Partial<TileRummySnapshot> = {}): TileRummySnapshot {
  return {
    v: 1,
    setup: { mode: "run", opponents: 2, level: 2 },
    game: createTileRummy({ seed: 7, opponents: 2 }),
    tableLevel: 2,
    augment: "peek",
    chaos: null,
    owned: { peek: 1 },
    streak: 3,
    runIndex: 3,
    league: null,
    mulliganUsed: false,
    pendingSeed: 12345,
    elapsedMs: 40_000,
    ...overrides,
  };
}

describe("tile rummy hand in progress", () => {
  it("round-trips a saved hand exactly", () => {
    const saved = snapshot();
    expect(parseTileRummySnapshot(JSON.stringify(saved), "2026-12-07")).toEqual(saved);
  });

  it("drops a daily hand from another day", () => {
    const daily = createTileRummy({ seed: 1, opponents: 1, mode: "daily", dateKey: "2026-12-06" });
    const raw = JSON.stringify(snapshot({ setup: { mode: "daily", opponents: 1, level: 2 }, game: daily }));
    expect(parseTileRummySnapshot(raw, "2026-12-07")).toBeNull();
    expect(parseTileRummySnapshot(raw, "2026-12-06")).not.toBeNull();
  });

  it("refuses damaged or foreign data", () => {
    expect(parseTileRummySnapshot(null, "2026-12-07")).toBeNull();
    expect(parseTileRummySnapshot("{bad", "2026-12-07")).toBeNull();
    expect(parseTileRummySnapshot(JSON.stringify({ ...snapshot(), v: 2 }), "2026-12-07")).toBeNull();
    expect(parseTileRummySnapshot(JSON.stringify(snapshot({ augment: "nope" as never })), "2026-12-07")).toBeNull();
    const broken = snapshot();
    (broken.game as { hands: unknown }).hands = [[{ id: "x" }]];
    expect(parseTileRummySnapshot(JSON.stringify(broken), "2026-12-07")).toBeNull();
  });

  it("only saves on the player's own turn of a live hand", () => {
    const game = createTileRummy({ seed: 3, opponents: 1 });
    expect(shouldSaveHand(game, true)).toBe(true);
    expect(shouldSaveHand(game, false)).toBe(false);
    const rivalTurn = applyRummy(game, { type: "draw" });
    expect(rivalTurn?.turn).toBe(1);
    expect(shouldSaveHand(rivalTurn, true)).toBe(false);
    expect(parseTileRummySnapshot(JSON.stringify(snapshot({ game: rivalTurn! })), "2026-12-07")).toBeNull();
  });
});
