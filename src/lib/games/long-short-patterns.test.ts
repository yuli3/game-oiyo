import { describe, expect, it } from "vitest";
import {
  ASSET_IDS, ASSETS, HISTORY, LS_STAGES, PATTERN_DAILY_FROM, PATTERN_KINDS, PATTERNS, TICKS,
  buildMarket, dailyScenario, hashString, movingAverage, packOpen, priceAt, randomScenario, replay, visiblePatterns,
  type Action, type Market, type PatternKind,
} from "./long-short";

const fingerprint = (m: Market) => hashString(ASSET_IDS.map((id) => m.candles[id].map((k) => `${k.o},${k.h},${k.l},${k.c}`).join(";")).join("|"));

describe("chart patterns", () => {
  it("leave the ten stages and the first daily market exactly as they were", () => {
    // fingerprints taken before patterns existed: old boards and stage goals stay valid
    expect(LS_STAGES.map((s) => fingerprint(buildMarket(s.scenario)))).toEqual([
      2563170775, 4052312004, 1910447816, 3944307107, 854792774, 860058761, 2706838284, 2356388032, 679908441, 984529949,
    ]);
    expect(fingerprint(buildMarket(dailyScenario("2026-12-01")))).toBe(3679912992);
    expect(dailyScenario("2026-12-01").patterns).toBeUndefined();
  });

  it("drive the daily market from 12-02 on, the same for everyone", () => {
    const a = dailyScenario(PATTERN_DAILY_FROM);
    expect(a.patterns?.length).toBeGreaterThan(3);
    expect(fingerprint(buildMarket(a))).toBe(fingerprint(buildMarket(dailyScenario(PATTERN_DAILY_FROM))));
    expect(fingerprint(buildMarket(dailyScenario("2026-12-03")))).not.toBe(fingerprint(buildMarket(a)));
  });

  it("every shape starts at its anchor and every kind turns up across seeds", () => {
    for (const kind of PATTERN_KINDS) expect(Math.abs(PATTERNS[kind].path[0][0]) + Math.abs(PATTERNS[kind].path[0][1])).toBe(0);
    const seen = new Set<PatternKind>();
    for (let s = 1; s <= 60; s++) for (const p of randomScenario(s * 7919).patterns ?? []) seen.add(p.kind);
    expect([...seen].sort()).toEqual([...PATTERN_KINDS].sort());
  });

  it("random markets are pure in their seed, cover the whole chart and stay sane", () => {
    for (let s = 0; s < 150; s++) {
      const seed = (s * 2654435761) >>> 0;
      const sc = randomScenario(seed);
      const m = buildMarket(sc);
      expect(fingerprint(buildMarket(randomScenario(seed)))).toBe(fingerprint(m));
      for (const id of ASSET_IDS) {
        const mine = (sc.patterns ?? []).filter((p) => p.asset === id);
        expect(mine[0].from).toBeLessThanOrEqual(0);
        expect(Math.max(...mine.map((p) => p.from + p.len))).toBeGreaterThanOrEqual(TICKS - 10);
        for (const k of m.candles[id]) {
          expect(k.l).toBeGreaterThan(0);
          expect(k.h).toBeGreaterThanOrEqual(Math.max(k.o, k.c));
          expect(k.l).toBeLessThanOrEqual(Math.min(k.o, k.c));
          expect(Number.isInteger(k.v) && k.v > 0).toBe(true);
        }
        const last = priceAt(m, id, TICKS) / ASSETS[id].base;
        expect(last).toBeGreaterThan(0.25);
        expect(last).toBeLessThan(4);
      }
    }
  });

  it("buy and hold is roughly a coin flip on random markets, so the board rewards trading", () => {
    let sum = 0;
    let wins = 0;
    const N = 200;
    for (let s = 0; s < N; s++) {
      const m = buildMarket(randomScenario(s + 1));
      const bp = replay(m, [[0, "long", "chip", packOpen(2, 0)]] as Action[]).bp;
      sum += bp;
      if (bp > 0) wins++;
    }
    expect(Math.abs(sum / N)).toBeLessThan(400);
    expect(wins / N).toBeGreaterThan(0.3);
    expect(wins / N).toBeLessThan(0.7);
  });

  it("breakouts come with a volume spike", () => {
    let spikes = 0;
    for (let s = 0; s < 20; s++) {
      const sc = { seed: 500 + s, regimes: { chip: { drift: 0, volMult: 1 }, ev: { drift: 0, volMult: 1 }, coin: { drift: 0, volMult: 1 } }, events: [], patterns: [{ asset: "chip" as const, kind: "breakout" as const, from: 0, len: 40, amp: 0.09 }] };
      const k = buildMarket(sc).candles.chip.slice(HISTORY - 1);
      const quiet = k.slice(10, 24).reduce((a, x) => a + x.v, 0) / 14;
      const burst = Math.max(...k.slice(28, 32).map((x) => x.v));
      if (burst > quiet * 2) spikes++;
    }
    expect(spikes).toBeGreaterThanOrEqual(16);
  });

  it("reveals only patterns the player could see", () => {
    const sc = randomScenario(42);
    for (const p of visiblePatterns(sc)) {
      expect(p.from).toBeGreaterThanOrEqual(1 - HISTORY);
      expect(p.to).toBeLessThanOrEqual(TICKS);
      expect(p.to - p.from).toBeGreaterThanOrEqual(6);
    }
  });

  it("moving averages average the last n closes", () => {
    const cs = [1, 2, 3, 4, 5].map((c) => ({ o: c, h: c, l: c, c, v: 1 }));
    expect(movingAverage(cs, 3)).toEqual([null, null, 2, 3, 4]);
  });
});
