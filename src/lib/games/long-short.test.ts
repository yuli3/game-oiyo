import { describe, expect, it } from "vitest";
import {
  ASSET_IDS, ASSETS, FRACTIONS, LS_STAGES, MAX_ACTIONS, START_CASH, STAGE_COUNT, TICKS,
  act, advance, buildMarket, candleAt, dailyScenario, equity, isDayKey, kstDay, newRun, normCdf,
  optionMid, packOpen, parseActions, priceAt, replay, returnBp, starsFor, type Action, type AssetId,
} from "./long-short";

const L = (t: number, a: AssetId, f = 2, l = 0): Action => [t, "long", a, packOpen(f, l)];
const S = (t: number, a: AssetId, f = 2, l = 0): Action => [t, "short", a, packOpen(f, l)];
const X = (t: number, a: AssetId): Action => [t, "close", a, 0];

// What each stage teaches, played only on what the screen shows at that moment
// (the trend so far and the headline that just came in) — never on future prices.
const LESSONS: Record<number, Action[]> = {
  1: [L(0, "chip")],
  2: [S(0, "chip")],
  3: [[19, "call", "chip", 1], [22, "sell", "chip", 1]],
  4: [L(18, "coin", 1), X(30, "coin")],
  5: [S(28, "coin", 1), [28, "put", "ev", 1]],
  6: [L(26, "ev", 1), X(32, "ev")],
  7: [[35, "put", "ev", 1], [38, "sell", "ev", 1]],
  8: [S(22, "coin", 1), X(30, "coin")],
  9: [L(15, "ev", 1), [33, "put", "chip", 1]],
  10: [S(20, "chip", 0), S(20, "ev", 1), X(42, "chip"), X(42, "ev"), L(42, "ev", 2)],
};

/** Hindsight player: every ten candles, the asset that moves most, at 2x. Bounds what's possible. */
function oracle(m: ReturnType<typeof buildMarket>): Action[] {
  const acts: Action[] = [];
  for (let t = 0; t < TICKS; t += 10) {
    let best: AssetId = "chip";
    let move = 0;
    for (const id of ASSET_IDS) {
      const r = priceAt(m, id, Math.min(TICKS, t + 10)) / priceAt(m, id, t) - 1;
      if (Math.abs(r) > Math.abs(move)) { move = r; best = id; }
    }
    acts.push([t, move > 0 ? "long" : "short", best, packOpen(2, 1)]);
    if (t + 10 < TICKS) acts.push(X(t + 10, best));
  }
  return acts;
}

describe("long-short market", () => {
  it("is deterministic for a seed", () => {
    const a = buildMarket(LS_STAGES[0].scenario);
    const b = buildMarket(LS_STAGES[0].scenario);
    expect(a.candles).toEqual(b.candles);
  });

  it("keeps every candle well formed and prices positive", () => {
    for (const s of LS_STAGES) {
      const m = buildMarket(s.scenario);
      for (const id of ASSET_IDS) {
        for (const c of m.candles[id]) {
          expect(c.l).toBeGreaterThan(0);
          expect(c.h).toBeGreaterThanOrEqual(Math.max(c.o, c.c));
          expect(c.l).toBeLessThanOrEqual(Math.min(c.o, c.c));
          expect(Number.isInteger(c.c)).toBe(true);
        }
      }
    }
  });

  it("gives the same daily market to everyone on a day, and a new one the next day", () => {
    const d1 = dailyScenario("2026-12-01");
    expect(dailyScenario("2026-12-01")).toEqual(d1);
    expect(dailyScenario("2026-12-02").seed).not.toBe(d1.seed);
    for (let i = 1; i <= 28; i++) {
      const day = `2027-02-${String(i).padStart(2, "0")}`;
      const sc = dailyScenario(day);
      expect(sc.events.length).toBeGreaterThanOrEqual(3);
      for (const e of sc.events) {
        expect(e.t).toBeGreaterThanOrEqual(1);
        expect(e.t).toBeLessThan(TICKS);
      }
      buildMarket(sc);
    }
  });

  it("reads the Korean calendar day", () => {
    expect(kstDay(new Date("2026-12-01T14:59:00Z"))).toBe("2026-12-01");
    expect(kstDay(new Date("2026-12-01T15:00:00Z"))).toBe("2026-12-02");
    expect(isDayKey("2026-12-01")).toBe(true);
    expect(isDayKey("2026-13-01")).toBe(false);
    expect(isDayKey("../x")).toBe(false);
  });
});

describe("long-short trading", () => {
  const m = buildMarket(LS_STAGES[0].scenario);

  it("doing nothing keeps the starting cash", () => {
    expect(replay(m, [])).toMatchObject({ bp: 0, equity: START_CASH, trades: 0 });
  });

  it("a 1x long tracks the price minus fees", () => {
    const r = replay(m, [L(0, "chip")]);
    const move = priceAt(m, "chip", TICKS) / priceAt(m, "chip", 0) - 1;
    expect(Math.abs(r.bp / 10000 - move)).toBeLessThan(0.003);
  });

  it("a short gains what a long loses", () => {
    const long = replay(m, [L(0, "ev"), X(30, "ev")]);
    const short = replay(m, [S(0, "ev"), X(30, "ev")]);
    expect(Math.abs(long.bp + short.bp)).toBeLessThan(25); // two round trips of fees
  });

  it("liquidates a leveraged position on the wrong side and never goes below zero", () => {
    const bear = buildMarket(LS_STAGES[1].scenario);
    const r = replay(bear, [L(0, "chip", 2, 2)]); // 5x long into a falling market
    expect(r.liquidations).toBe(1);
    expect(r.equity).toBeLessThan(START_CASH * 0.2);
    expect(r.equity).toBeGreaterThanOrEqual(0);
  });

  it("refuses a second position on the same asset and orders it can't afford", () => {
    const run = newRun(m);
    expect(act(run, "long", "chip", packOpen(2, 0))).toBe(true);
    expect(act(run, "short", "chip", packOpen(0, 0))).toBe(false);
    expect(act(run, "long", "ev", packOpen(2, 0))).toBe(false); // no cash left
    expect(act(run, "long", "ev", packOpen(9, 0))).toBe(false);
    expect(act(run, "long", "ev", packOpen(0, 7))).toBe(false);
  });

  it("an option costs at most what was paid for it", () => {
    for (const s of LS_STAGES) {
      const mk = buildMarket(s.scenario);
      for (const type of ["call", "put"] as const) {
        const r = replay(mk, [[0, type, "chip", 0]]);
        expect(r.equity).toBeGreaterThanOrEqual(START_CASH * (1 - FRACTIONS[0]) - 1);
      }
    }
  });

  it("prices options sensibly", () => {
    expect(normCdf(0)).toBeCloseTo(0.5, 6);
    expect(normCdf(1.96)).toBeCloseTo(0.975, 3);
    const atmCall = optionMid("chip", "call", 72_000, 72_000, 30);
    const atmPut = optionMid("chip", "put", 72_000, 72_000, 30);
    expect(atmCall).toBeCloseTo(atmPut, 6);
    expect(atmCall / 72_000).toBeGreaterThan(0.02);
    expect(atmCall / 72_000).toBeLessThan(0.1);
    expect(optionMid("chip", "call", 80_000, 72_000, 0)).toBe(8_000);
    expect(optionMid("chip", "put", 80_000, 72_000, 0)).toBe(0);
  });

  it("closes everything at the bell", () => {
    const run = newRun(m);
    act(run, "long", "coin", packOpen(0, 0));
    act(run, "call", "chip", 0);
    while (!run.over) advance(run);
    expect(run.positions.coin).toBeNull();
    expect(run.options).toHaveLength(0);
    expect(run.equityCurve).toHaveLength(TICKS + 1);
    expect(equity(run)).toBe(run.cash);
    expect(returnBp(run)).toBe(Math.round((run.cash / START_CASH - 1) * 10000));
  });

  it("replays a live session to the same result", () => {
    const run = newRun(m);
    for (let t = 0; t < TICKS; t++) {
      if (t === 3) act(run, "long", "chip", packOpen(1, 1));
      if (t === 7) act(run, "put", "ev", 0);
      if (t === 12) act(run, "short", "coin", packOpen(0, 2));
      if (t === 20) act(run, "close", "chip", 0);
      if (t === 25) act(run, "sell", "ev", 1);
      advance(run);
    }
    expect(replay(m, run.actions).bp).toBe(returnBp(run));
  });
});

describe("submitted action logs", () => {
  it("accepts a well-formed log", () => {
    expect(parseActions([[0, "long", "chip", 20], [5, "close", "chip", 0]])).toHaveLength(2);
  });
  it("rejects bad shapes, time travel and floods", () => {
    expect(parseActions("x")).toBeNull();
    expect(parseActions([[5, "long", "chip", 0], [4, "close", "chip", 0]])).toBeNull();
    expect(parseActions([[TICKS, "long", "chip", 0]])).toBeNull();
    expect(parseActions([[0, "buy", "chip", 0]])).toBeNull();
    expect(parseActions([[0, "long", "tsla", 0]])).toBeNull();
    expect(parseActions([[0, "long", "chip", 1.5]])).toBeNull();
    expect(parseActions(Array.from({ length: MAX_ACTIONS + 1 }, () => [0, "close", "chip", 0]))).toBeNull();
  });
});

describe("long-short stages", () => {
  it("has ten stages with growing goals at the end", () => {
    expect(LS_STAGES).toHaveLength(STAGE_COUNT);
    expect(LS_STAGES.map((s) => s.stage)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(LS_STAGES[9].goalBp).toBeGreaterThanOrEqual(LS_STAGES[0].goalBp);
  });

  for (const s of LS_STAGES) {
    it(`stage ${s.stage} (${s.key}): the lesson clears it, holding cash doesn't, and three stars are possible`, () => {
      const mk = buildMarket(s.scenario);
      const lesson = replay(mk, LESSONS[s.stage]);
      expect(lesson.applied).toBe(LESSONS[s.stage].length);
      expect(starsFor(lesson.bp, s.goalBp)).toBeGreaterThanOrEqual(1);
      expect(starsFor(0, s.goalBp)).toBe(0);
      expect(replay(mk, oracle(mk)).bp).toBeGreaterThanOrEqual(s.goalBp * 3);
    });
  }

  it("uses each asset's own leverage ladder", () => {
    expect(ASSETS.coin.levels.at(-1)).toBe(10);
    expect(ASSETS.chip.levels.at(-1)).toBe(5);
    const r = newRun(buildMarket(LS_STAGES[3].scenario));
    act(r, "long", "coin", packOpen(0, 2));
    expect(r.positions.coin?.lev).toBe(10);
    expect(candleAt(r.market, "coin", 0).c).toBe(priceAt(r.market, "coin", 0));
  });
});
