import { describe, expect, it } from "vitest";
import {
  buildRoomInviteUrl,
  computeEloDelta,
  createInitialReversiProfile,
  generateRoomCode,
  isValidRoomCode,
  normalizeNickname,
  parseRoomCodeFromSearch,
  recordReversiAiMatch,
  tierForElo,
} from "./reversi-arena";

describe("reversi-arena AI ELO ranking", () => {
  it("awards larger ELO gains for beating higher AI tiers and tracks streaks", () => {
    const base = createInitialReversiProfile("  세운  ");
    expect(base.nickname).toBe("세운");
    expect(base.elo).toBe(1200);

    const vsL1 = computeEloDelta(1200, 1, "win");
    const vsL3 = computeEloDelta(1200, 3, "win");
    expect(vsL3).toBeGreaterThan(vsL1);

    const r1 = recordReversiAiMatch(base, 3, "win");
    expect(r1.profile.wins).toBe(1);
    expect(r1.profile.streak).toBe(1);
    expect(r1.profile.bestLevelCleared).toBe(3);
    expect(r1.profile.elo).toBe(1200 + vsL3);

    const r2 = recordReversiAiMatch(r1.profile, 3, "loss");
    expect(r2.profile.streak).toBe(0);
    expect(r2.profile.bestStreak).toBe(1);
    expect(r2.profile.losses).toBe(1);
  });

  it("maps ELO ratings to Korean tiers and normalizes blank nicknames", () => {
    expect(normalizeNickname("   ")).toBe("플레이어");
    expect(tierForElo(950)).toBe("입문");
    expect(tierForElo(1200)).toBe("실버");
    expect(tierForElo(1520)).toBe("마스터");
    expect(tierForElo(1750)).toBe("그랜드마스터");
  });
});

describe("reversi-arena friend room invites", () => {
  it("generates, builds, and parses 4-digit room invite links", () => {
    const code = generateRoomCode(() => 0.42545);
    expect(isValidRoomCode(code)).toBe(true);
    expect(code).toBe("4829");

    const url = buildRoomInviteUrl("https://game.oiyo.net/", "ko", code);
    expect(url).toBe("https://game.oiyo.net/ko/reversi/?room=4829");
    expect(parseRoomCodeFromSearch("?room=4829")).toBe("4829");
    expect(parseRoomCodeFromSearch("?room=abc")).toBeNull();
  });
});
