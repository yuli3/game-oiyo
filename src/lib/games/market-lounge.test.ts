import { describe, expect, it } from "vitest";
import { LOUNGE_TOP, POINTS, STREAK_CAP, TIER_COUNT, TIER_THRESHOLDS, loungePoints, nextVisit, readLounge, tierOf, type LoungeState } from "./market-lounge";
import { LG_COPY } from "./market-lounge-text";
import { loadSecret, placeBet } from "./market-oracle";
import { ETF_ASSET_IDS, listEtf } from "./etf-forge";
import { submitRun } from "./long-short-board";

function memoryKv() {
  const data = new Map<string, string>();
  let writes = 0;
  return {
    data,
    writes: () => writes,
    get: async (k: string) => data.get(k) ?? null,
    put: async (k: string, v: string) => {
      writes++;
      data.set(k, v);
    },
  };
}
const at = (day: string) => new Date(`${day}T03:00:00Z`);
const none = { arena: { w: 0, l: 0 }, oracle: { w: 0, l: 0 }, etfStars: 0, firmRank: 0, streak: 0 };

describe("market lounge membership", () => {
  it("has ten rising tiers named in every locale", () => {
    expect(TIER_THRESHOLDS).toHaveLength(TIER_COUNT);
    for (let i = 1; i < TIER_COUNT; i++) expect(TIER_THRESHOLDS[i]).toBeGreaterThan(TIER_THRESHOLDS[i - 1]);
    for (const copy of Object.values(LG_COPY)) expect(copy.tiers).toHaveLength(TIER_COUNT);
  });

  it("adds up points from the four games and the visit streak", () => {
    expect(loungePoints(none).total).toBe(0);
    const got = loungePoints({ arena: { w: 3, l: 2 }, oracle: { w: 1, l: 4 }, etfStars: 7, firmRank: 5, streak: 3 });
    expect(got.parts).toEqual({
      arena: 3 * POINTS.arenaWin + 2 * POINTS.arenaPlay,
      oracle: POINTS.oracleWin + 4 * POINTS.oraclePlay,
      etf: 7 * POINTS.etfStar,
      firm: 4 * POINTS.firmRank,
      streak: 3 * POINTS.streakDay,
    });
    expect(got.total).toBe(70 + 70 + 175 + 60 + 30);
    // tampered or broken local values can't run away
    const wild = loungePoints({ arena: { w: Number.NaN, l: -5 }, oracle: { w: 0, l: 0 }, etfStars: 999, firmRank: 999, streak: 999 });
    expect(wild.total).toBe(30 * POINTS.etfStar + 19 * POINTS.firmRank + STREAK_CAP * POINTS.streakDay);
  });

  it("places points in a tier with progress to the next", () => {
    expect(tierOf(0)).toEqual({ tier: 1, next: 50, progress: 0 });
    expect(tierOf(49).tier).toBe(1);
    expect(tierOf(50).tier).toBe(2);
    expect(tierOf(100)).toEqual({ tier: 2, next: 150, progress: 0.5 });
    expect(tierOf(999_999)).toEqual({ tier: TIER_COUNT, next: null, progress: 1 });
  });

  it("keeps a visit streak only across consecutive days", () => {
    expect(nextVisit(null, "2026-12-01")).toEqual({ day: "2026-12-01", streak: 1 });
    expect(nextVisit({ day: "2026-12-01", streak: 4 }, "2026-12-01")).toEqual({ day: "2026-12-01", streak: 4 });
    expect(nextVisit({ day: "2026-12-01", streak: 4 }, "2026-12-02")).toEqual({ day: "2026-12-02", streak: 5 });
    expect(nextVisit({ day: "2026-11-30", streak: 4 }, "2026-12-02")).toEqual({ day: "2026-12-02", streak: 1 });
    expect(nextVisit({ day: "2026-12-31", streak: 2 }, "2027-01-01").streak).toBe(3);
    expect(nextVisit({ day: "2026-12-01", streak: STREAK_CAP }, "2026-12-02").streak).toBe(STREAK_CAP);
    expect(nextVisit({ day: "nope", streak: 9 }, "2026-12-02").streak).toBe(1);
    expect(nextVisit({ day: "2026-12-05", streak: 9 }, "2026-12-02").streak).toBe(1);
  });
});

describe("market lounge boards", () => {
  it("answers 'kv_unbound' without a binding", async () => {
    expect(await readLounge(undefined)).toEqual({ ok: false, error: "kv_unbound" });
  });

  it("gathers the public boards without writing and without player ids", async () => {
    const kv = memoryKv();
    const monday = at("2026-11-30");
    const weights = ETF_ASSET_IDS.map((id) => ({ bond: 40, gold: 40, food: 20 } as Record<string, number>)[id] ?? 0);
    for (let i = 0; i < 7; i++) {
      const pid = `${i}`.repeat(16);
      expect((await placeBet(kv, { day: "2026-12-01", pid, name: `player${i}`, picks: [i % 2, 1, 0], guess: i * 10 }, monday)).ok).toBe(true);
      expect((await listEtf(kv, { day: "2026-12-01", pid, name: `player${i}`, etf: `fund${i}`, weights }, monday)).ok).toBe(true);
    }
    const run = await submitRun(kv, { day: "2026-12-01", pid: "a".repeat(16), name: "trader", actions: [] }, at("2026-12-01"));
    expect(run.ok).toBe(true);
    await loadSecret(kv);
    const before = kv.writes();

    const state = (await readLounge(kv, at("2026-12-01"))) as LoungeState;
    expect(kv.writes()).toBe(before);
    expect(state).toMatchObject({ ok: true, today: "2026-12-01", week: "2026-11-30" });
    expect(state.arena.daily).toHaveLength(1);
    expect(state.arena.daily[0].name).toBe("trader");
    expect(state.oracle.entries).toHaveLength(LOUNGE_TOP);
    expect(state.oracle.result).toMatchObject({ day: "2026-12-01", bettors: 7 });
    expect(state.oracle.result.crowdUp).toEqual([3, 7, 0]);
    expect(state.oracle.result.moveBp).toHaveLength(3);
    expect(state.etf.entries).toHaveLength(LOUNGE_TOP);
    expect(state.etf.listed).toBe(7);
    const text = JSON.stringify(state);
    for (let i = 0; i < 7; i++) expect(text).not.toContain(`${i}`.repeat(16));
    expect(text).not.toContain(kv.data.get("mo:secret:v1"));
  });
});
