import { describe, expect, it } from "vitest";
import {
  buildTileRummyInviteUrl,
  createInitialTileRummyProfile,
  generateTileRummyRoomCode,
  parseTileRummyRoomCode,
  recordTileRummyAiMatch,
  tierForTileRummyElo,
} from "./tile-rummy-arena";

describe("tile-rummy-arena", () => {
  it("updates ELO, streak, and tier after AI league matches", () => {
    const p0 = createInitialTileRummyProfile("세운");
    const r1 = recordTileRummyAiMatch(p0, 1400, "win");
    expect(r1.delta).toBeGreaterThan(20);
    expect(r1.profile.streak).toBe(1);
    expect(tierForTileRummyElo(r1.profile.elo)).toBe("실버");

    const r2 = recordTileRummyAiMatch(r1.profile, 1400, "loss");
    expect(r2.profile.streak).toBe(0);
    expect(r2.profile.bestStreak).toBe(1);
    expect(r2.profile.losses).toBe(1);
  });

  it("creates and parses 4-digit Rummikub friend room invite links", () => {
    const code = generateTileRummyRoomCode(() => 0.7777);
    expect(code).toBe("7999");
    expect(buildTileRummyInviteUrl("https://game.oiyo.net/", "ko", code)).toBe(
      "https://game.oiyo.net/ko/tile-rummy/?room=7999",
    );
    expect(parseTileRummyRoomCode("?room=7999")).toBe("7999");
    expect(parseTileRummyRoomCode("?room=99")).toBeNull();
  });
});
