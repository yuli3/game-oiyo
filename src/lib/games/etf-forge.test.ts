import { describe, expect, it } from "vitest";
import {
  ASSET_COUNT, EQUAL_INDEX, ETF_ASSET_IDS, ETF_DAILY_WRITES, ETF_MISSIONS, MISSION_COUNT, MISSION_DAYS, REGIME_IDS, TRADE_COST_BP,
  backtest, blend, bookKey, dayReturns, etfWritesKey, hotAssets, leagueDay, listEtf, missionResult, missionSeries, parseBook, parseWeights,
  readForge, standing, topHoldings, turnover, weekOf, weekRegime, weightIssue, type ForgeState, type Weights,
} from "./etf-forge";
import { kstWeek } from "./long-short-board";
import { EF_COPY } from "./etf-forge-text";

const W = (o: Partial<Record<(typeof ETF_ASSET_IDS)[number], number>>): Weights => ETF_ASSET_IDS.map((id) => o[id] ?? 0);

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

const PID = "0123456789abcdef";
const MON = new Date("2026-11-30T03:00:00Z"); // Monday noon KST
const at = (day: string) => new Date(`${day}T03:00:00Z`);
const SAFE = W({ bond: 40, gold: 40, food: 20 });
const GROWTH = W({ chip: 30, ev: 30, game: 20, coin: 20 });

describe("etf forge market", () => {
  it("is deterministic and bounded", () => {
    for (const regime of REGIME_IDS) {
      const a = dayReturns(42, regime, [0]);
      expect(a).toEqual(dayReturns(42, regime, [0]));
      expect(a).toHaveLength(ASSET_COUNT);
      for (const r of a) expect(Number.isInteger(r) && Math.abs(r) <= 2500).toBe(true);
    }
  });

  it("tilts the assets the briefing names", () => {
    const mean = (regime: (typeof REGIME_IDS)[number], id: (typeof ETF_ASSET_IDS)[number]) => {
      let sum = 0;
      for (let seed = 0; seed < 3000; seed++) sum += dayReturns(seed, regime)[ETF_ASSET_IDS.indexOf(id)];
      return sum / 3000;
    };
    expect(mean("rate_up", "bank")).toBeGreaterThan(mean("rate_up", "reit") + 40);
    expect(mean("rate_down", "reit")).toBeGreaterThan(mean("rate_down", "bank") + 40);
    expect(mean("risk_off", "gold")).toBeGreaterThan(mean("risk_off", "coin") + 60);
    expect(mean("growth", "ev")).toBeGreaterThan(mean("growth", "food") + 30);
    expect(mean("bull", "chip")).toBeGreaterThan(mean("bull", "bond") + 30);
    expect(mean("bear", "bond")).toBeGreaterThan(mean("bear", "chip") + 30);
    expect(mean("coin_mania", "coin")).toBeGreaterThan(100);
  });

  it("an announcement widens that asset's swings", () => {
    const spread = (hot: number[]) => {
      let sq = 0;
      for (let seed = 0; seed < 2000; seed++) sq += dayReturns(seed, "sideways", hot)[3] ** 2;
      return Math.sqrt(sq / 2000);
    };
    expect(spread([3])).toBeGreaterThan(spread([]) * 1.5);
  });
});

describe("etf forge portfolios", () => {
  it("accepts only 3 to 8 holdings in 5% steps, at most 40% each, adding to 100", () => {
    expect(parseWeights(SAFE)).toEqual(SAFE);
    expect(parseWeights(EQUAL_INDEX)).toBeNull(); // 12 holdings
    expect(parseWeights(W({ chip: 50, ev: 30, coin: 20 }))).toBeNull();
    expect(parseWeights(W({ chip: 40, ev: 40, coin: 15 }))).toBeNull();
    expect(parseWeights(W({ chip: 40, ev: 40, coin: 17, bond: 3 }))).toBeNull();
    expect(parseWeights(W({ chip: 40, ev: 60 }))).toBeNull();
    expect(parseWeights([1, 2, 3])).toBeNull();
    expect(parseWeights("x")).toBeNull();
    expect(weightIssue(W({ chip: 40 }))).toBe("sum");
    expect(weightIssue(W({ chip: 40, ev: 40, bio: 20 }))).toBeNull();
    expect(weightIssue(W({ chip: 20, ev: 20, bio: 20, bank: 5, game: 5, ship: 5, def: 5, food: 5, reit: 15 }))).toBe("many");
  });

  it("blends, measures turnover and picks the top holdings", () => {
    const r = ETF_ASSET_IDS.map((_, i) => (i + 1) * 10);
    expect(blend(W({ chip: 40, ev: 40, bio: 20 }), r)).toBeCloseTo(0.4 * 10 + 0.4 * 20 + 0.2 * 30);
    expect(turnover(SAFE, SAFE)).toBe(0);
    expect(turnover(SAFE, GROWTH)).toBe(1);
    expect(topHoldings(GROWTH)).toEqual([0, 1, 4]);
  });

  it("backtests a flat market to zero and tracks the drawdown", () => {
    const flat = Array.from({ length: 5 }, () => new Array(ASSET_COUNT).fill(0));
    expect(backtest(SAFE, flat)).toMatchObject({ bp: 0, mddBp: 0, volBp: 0 });
    const dip = [new Array(ASSET_COUNT).fill(-1000), new Array(ASSET_COUNT).fill(1000)];
    const run = backtest(SAFE, dip);
    expect(run.mddBp).toBe(1000);
    expect(run.bp).toBe(-100);
    expect(run.curve).toHaveLength(3);
  });
});

describe("etf forge missions", () => {
  it("has ten 30-day stages with rising star thresholds and copy in every locale", () => {
    expect(ETF_MISSIONS).toHaveLength(MISSION_COUNT);
    for (const m of ETF_MISSIONS) {
      expect(missionSeries(m)).toHaveLength(MISSION_DAYS);
      expect(m.stars[0]).toBeLessThan(m.stars[1]);
      expect(m.stars[1]).toBeLessThan(m.stars[2]);
      for (const copy of Object.values(EF_COPY)) expect(copy.missions[m.key]?.title.length).toBeGreaterThan(0);
    }
  });

  // the measured balance the thresholds were tuned to
  const briefed: Record<string, Weights> = {
    bull: W({ chip: 30, ev: 30, coin: 20, game: 20 }), sideways: W({ bond: 40, food: 30, gold: 15, bank: 15 }),
    rate_up: W({ bank: 40, ship: 30, def: 15, food: 15 }), rate_down: W({ reit: 40, bond: 20, chip: 20, ev: 20 }),
    growth: W({ chip: 30, ev: 30, game: 20, coin: 20 }), risk_off: W({ gold: 40, def: 30, bond: 15, food: 15 }),
    bear: SAFE, coin_mania: W({ coin: 40, bond: 30, gold: 15, food: 15 }),
    crash_rebound: W({ bond: 30, gold: 25, chip: 25, food: 20 }), rotation: W({ chip: 25, bank: 25, gold: 30, def: 20 }),
  };

  it("the equal-weight index fails every stage and a portfolio that follows the briefing passes", () => {
    for (const m of ETF_MISSIONS) {
      expect(missionResult(m, EQUAL_INDEX).pass, `index on ${m.key}`).toBe(false);
      const run = missionResult(m, briefed[m.key]);
      expect(run.pass, `briefed on ${m.key}`).toBe(true);
      expect(run.stars).toBeGreaterThanOrEqual(1);
    }
  });

  it("a drawdown over the cap fails even with a good return", () => {
    const coin = ETF_MISSIONS.find((m) => m.key === "coin_mania")!;
    const wild = missionResult(coin, W({ coin: 40, ev: 40, game: 20 }));
    expect(wild.mddBp).toBeGreaterThan(coin.mddCapBp!);
    expect(wild.pass).toBe(false);
    expect(wild.stars).toBe(0);
  });
});

describe("etf forge league", () => {
  it("weeks start on the KST Monday", () => {
    expect(weekOf("2026-12-01")).toBe("2026-11-30");
    expect(weekOf("2026-12-06")).toBe("2026-11-30");
    expect(weekOf("2026-12-07")).toBe("2026-12-07");
    expect(weekOf("2026-12-01")).toBe(kstWeek(at("2026-12-01")));
  });

  it("days depend on the secret, and announcements skip the bond and gold", () => {
    expect(leagueDay("a".repeat(32), "2026-12-01")).toEqual(leagueDay("a".repeat(32), "2026-12-01"));
    expect(leagueDay("a".repeat(32), "2026-12-01")).not.toEqual(leagueDay("b".repeat(32), "2026-12-01"));
    expect(REGIME_IDS).toContain(weekRegime("a".repeat(32), "2026-11-30"));
    for (let d = 1; d <= 28; d++) {
      const hot = hotAssets("a".repeat(32), `2026-12-${String(d).padStart(2, "0")}`);
      expect(hot.length).toBeLessThanOrEqual(2);
      for (const i of hot) expect(["bond", "gold"]).not.toContain(ETF_ASSET_IDS[i]);
    }
  });

  it("compounds live days and charges a rebalance", () => {
    const up = new Array(ASSET_COUNT).fill(100);
    const days = [{ day: "2026-11-30", r: up }, { day: "2026-12-01", r: up }, { day: "2026-12-02", r: up }];
    // listed from Tuesday: two live days
    expect(standing([{ day: "2026-12-01", weights: SAFE }], null, days)).toMatchObject({ bp: 201, live: 2 });
    // carried from last week: live all three days
    expect(standing([], SAFE, days)).toMatchObject({ bp: 303, live: 3 });
    // a full switch on Wednesday costs TRADE_COST_BP that day
    const switched = standing([{ day: "2026-12-02", weights: GROWTH }], SAFE, days);
    expect(switched.bp).toBe(Math.round((1.01 * 1.01 * (1 + (100 - TRADE_COST_BP) / 10000) - 1) * 10000));
    expect(switched.weights).toEqual(GROWTH);
    expect(standing([], null, days)).toMatchObject({ bp: 0, live: 0, weights: null });
  });

  it("lists from tomorrow, once a day, and never reveals tomorrow's returns", async () => {
    const kv = memoryKv();
    const ok = await listEtf(kv, { day: "2026-12-01", pid: PID, name: "세운", etf: "든든배당", weights: SAFE }, MON);
    expect(ok).toMatchObject({ ok: true, day: "2026-12-01" });
    expect(kv.writes()).toBe(2); // the counter and the book
    expect(await listEtf(kv, { day: "2026-12-01", pid: PID, name: "세운", etf: "든든배당", weights: GROWTH }, MON)).toMatchObject({ ok: false, error: "already_set" });

    const monday = (await readForge(kv, PID, MON)) as ForgeState;
    expect(monday.history).toHaveLength(30);
    expect(monday.history.at(-1)?.day).toBe("2026-11-30");
    expect(JSON.stringify(monday)).not.toContain(JSON.stringify(leagueDay(kv.data.get("mo:secret:v1")!, "2026-12-01")));
    expect(monday.next).toMatchObject({ day: "2026-12-01", mine: SAFE, open: true });
    expect(monday.board).toHaveLength(0);
    expect(monday.mine).toMatchObject({ etf: "든든배당", live: 0, rank: 0, weights: SAFE });

    const tuesday = (await readForge(kv, PID, at("2026-12-01"))) as ForgeState;
    const secret = kv.data.get("mo:secret:v1")!;
    expect(tuesday.board).toHaveLength(1);
    expect(tuesday.board[0]).toMatchObject({ name: "세운", etf: "든든배당", live: 1, bp: Math.round(blend(SAFE, leagueDay(secret, "2026-12-01"))) });
    expect(tuesday.mine).toMatchObject({ rank: 1, weights: SAFE });
    expect(tuesday.next.mine).toBeNull();
    expect(JSON.stringify(tuesday.board)).not.toContain(PID);
  });

  it("rejects bad input and other days", async () => {
    const kv = memoryKv();
    const base = { day: "2026-12-01", pid: PID, name: "세운", etf: "든든배당", weights: SAFE };
    expect(await listEtf(undefined, base, MON)).toMatchObject({ error: "kv_unbound" });
    expect(await listEtf(kv, { ...base, day: "2026-12-02" }, MON)).toMatchObject({ error: "bad_day" });
    expect(await listEtf(kv, { ...base, day: "2026-11-30" }, MON)).toMatchObject({ error: "bad_day" });
    expect(await listEtf(kv, { ...base, pid: "nope" }, MON)).toMatchObject({ error: "invalid_payload" });
    expect(await listEtf(kv, { ...base, name: "a" }, MON)).toMatchObject({ error: "bad_name" });
    expect(await listEtf(kv, { ...base, etf: "<script>" }, MON)).toMatchObject({ error: "bad_etf" });
    expect(await listEtf(kv, { ...base, weights: EQUAL_INDEX }, MON)).toMatchObject({ error: "bad_weights" });
    expect(kv.writes()).toBe(0);
    expect(await readForge(undefined, PID, MON)).toEqual({ ok: false, error: "kv_unbound" });
  });

  it("a Sunday listing goes into next week's book and last week's ETF carries over once", async () => {
    const kv = memoryKv();
    const sunday = at("2026-12-06");
    expect(await listEtf(kv, { day: "2026-12-07", pid: PID, name: "세운", etf: "든든배당", weights: SAFE }, sunday)).toMatchObject({ ok: true });
    expect(parseBook(kv.data.get(bookKey("2026-12-07")) ?? null)[PID].rows).toHaveLength(1);
    expect(((await readForge(kv, PID, sunday)) as ForgeState).next.mine).toEqual(SAFE);

    const nextWeek = (await readForge(kv, PID, at("2026-12-15"))) as ForgeState; // Tuesday of the week after
    expect(nextWeek.week).toBe("2026-12-14");
    expect(nextWeek.board[0]).toMatchObject({ etf: "든든배당", live: 2 });
    const later = (await readForge(kv, PID, at("2026-12-22"))) as ForgeState;
    expect(later.board).toHaveLength(0);
  });

  it("closes for the day at the write ceiling", async () => {
    const kv = memoryKv();
    kv.data.set(etfWritesKey("2026-11-30"), String(ETF_DAILY_WRITES - 1));
    expect(await listEtf(kv, { day: "2026-12-01", pid: PID, name: "세운", etf: "든든배당", weights: SAFE }, MON)).toMatchObject({ error: "closed" });
    expect(((await readForge(kv, PID, MON)) as ForgeState).next.open).toBe(false);
  });
});
