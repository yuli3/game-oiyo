import { describe, expect, it } from "vitest";
import {
  AWAY_AFTER_MS, COST_GROWTH, DESKS, DESK_COUNT, MARKET_SECONDS, NEWS_WINDOW_MS, PRESTIGE_RANK, RANK_COUNT, RANK_THRESHOLDS, UPGRADES,
  advance, affordable, awayTerms, baseIncome, buyDesk, buyUpgrade, claimNews, click, clickValue, deskCost, deskUnlocked, incomePerSec,
  milestoneMult, newFirm, newsActive, nextUpgrades, parseFirm, rankOf, regimeAt, regimeMult, relist, repGain,
} from "./fund-tycoon";
import { FT_COPY, ftMoney } from "./fund-tycoon-text";

const T0 = 1_800_000_000_000;

describe("fund tycoon economy", () => {
  it("has twenty rising stages and copy for every desk and rank in every locale", () => {
    expect(RANK_THRESHOLDS).toHaveLength(RANK_COUNT);
    for (let i = 1; i < RANK_COUNT; i++) expect(RANK_THRESHOLDS[i]).toBeGreaterThan(RANK_THRESHOLDS[i - 1]);
    expect(rankOf(0)).toBe(1);
    expect(rankOf(RANK_THRESHOLDS[1])).toBe(2);
    expect(rankOf(RANK_THRESHOLDS[RANK_COUNT - 1] * 10)).toBe(RANK_COUNT);
    for (const copy of Object.values(FT_COPY)) {
      expect(copy.desks).toHaveLength(DESK_COUNT);
      expect(copy.ranks).toHaveLength(RANK_COUNT);
    }
  });

  it("prices desks 15% apart and sums a batch exactly", () => {
    expect(deskCost(0, 0)).toBe(15);
    expect(deskCost(0, 1)).toBe(Math.ceil(15 * COST_GROWTH));
    const batch = deskCost(2, 5, 10);
    let sum = 0;
    for (let k = 0; k < 10; k++) sum += DESKS[2].cost * COST_GROWTH ** (5 + k);
    expect(batch).toBe(Math.ceil(sum));
  });

  it("buys only what is unlocked and affordable", () => {
    const s = newFirm(T0, 1);
    expect(buyDesk(s, 0)).toBe(false);
    s.cash = 15;
    expect(affordable(s, 0)).toBe(1);
    expect(deskUnlocked(s, 1)).toBe(false);
    expect(buyDesk(s, 0)).toBe(true);
    expect(s.cash).toBe(0);
    expect(deskUnlocked(s, 1)).toBe(true);
    s.cash = 1e9;
    expect(buyDesk(s, 3)).toBe(false); // desk 2 not owned yet
    const n = affordable(s, 1);
    expect(deskCost(1, 0, n)).toBeLessThanOrEqual(s.cash);
    expect(deskCost(1, 0, n + 1)).toBeGreaterThan(s.cash);
    expect(buyDesk(s, 9)).toBe(false);
    expect(buyDesk(s, 0, 0)).toBe(false);
  });

  it("doubles a desk at each milestone and adds rank and reputation bonuses", () => {
    expect(milestoneMult(9)).toBe(1);
    expect(milestoneMult(10)).toBe(2);
    expect(milestoneMult(25)).toBe(4);
    expect(milestoneMult(200)).toBe(64);
    const s = newFirm(T0, 1);
    s.desks[0] = 10;
    expect(baseIncome(s)).toBeCloseTo(0.1 * 10 * 2);
    s.run = RANK_THRESHOLDS[2];
    expect(baseIncome(s)).toBeCloseTo(2 * 1.1);
    s.rep = 50;
    expect(baseIncome(s)).toBeCloseTo(2 * 1.1 * 2);
  });

  it("upgrades go in tier order, one line at a time", () => {
    const s = newFirm(T0, 1);
    expect(nextUpgrades(s).map((u) => u.id)).toEqual(["click1", "hedge1", "away1", "news1"]);
    s.cash = 1e12;
    expect(buyUpgrade(s, "hedge2")).toBe(false);
    expect(buyUpgrade(s, "hedge1")).toBe(true);
    expect(regimeMult(s, "bear")).toBe(0.75);
    expect(buyUpgrade(s, "hedge1")).toBe(false);
    expect(buyUpgrade(s, "away1")).toBe(true);
    expect(awayTerms(s)).toEqual({ rate: 0.5, hours: 8 });
    for (const u of UPGRADES) buyUpgrade(s, u.id);
    for (const u of UPGRADES) buyUpgrade(s, u.id);
    for (const u of UPGRADES) buyUpgrade(s, u.id);
    expect(nextUpgrades(s)).toHaveLength(0);
    expect(regimeMult(s, "bear")).toBe(1);
    expect(awayTerms(s)).toEqual({ rate: 1, hours: 16 });
  });
});

describe("fund tycoon clock", () => {
  it("turns the market every 60 seconds, the same for the same firm", () => {
    const s = newFirm(T0, 77);
    const first = regimeAt(s, T0 + 1000);
    expect(first.endsAt).toBe(T0 + MARKET_SECONDS * 1000);
    expect(regimeAt(s, T0 + 59_000).id).toBe(first.id);
    const seen = new Set<string>();
    let bearRun = 0;
    for (let b = 0; b < 400; b++) {
      const id = regimeAt(s, T0 + b * 60_000 + 5).id;
      seen.add(id);
      bearRun = id === "bear" ? bearRun + 1 : 0;
      expect(bearRun).toBeLessThanOrEqual(1);
    }
    expect(seen).toEqual(new Set(["bull", "side", "bear"]));
  });

  it("accrues income through each market block", () => {
    const s = newFirm(T0, 77);
    s.desks[1] = 4; // 4 per second
    let now = T0;
    let expected = 0;
    for (let k = 0; k < 30; k++) {
      expected += incomePerSec(s, regimeAt(s, now).id) * 9;
      now += 9000;
      advance(s, now);
    }
    // rank bonuses kick in along the way, so compare loosely against the stepwise sum
    expect(s.cash).toBeGreaterThan(expected * 0.9);
    expect(s.cash).toBeLessThan(expected * 1.2);
    expect(s.run).toBe(s.cash);
    expect(advance(s, now - 5000).earned).toBe(0);
  });

  it("pays time away at the away rate, up to the cap", () => {
    const make = () => {
      const s = newFirm(T0, 5);
      s.desks[1] = 10;
      return s;
    };
    const live = make();
    for (let t = T0 + 5000; t <= T0 + 3600_000; t += 5000) advance(live, t);
    const away = make();
    const result = advance(away, T0 + 3600_000);
    expect(result.away).toMatchObject({ seconds: 3600, capped: false });
    expect(away.cash / live.cash).toBeGreaterThan(0.15); // the live firm also climbs ranks on the way
    expect(away.cash / live.cash).toBeLessThan(0.3);

    const long = make();
    const day = advance(long, T0 + 24 * 3600_000);
    expect(day.away?.capped).toBe(true);
    const four = make();
    advance(four, T0 + 4 * 3600_000);
    expect(long.cash).toBeCloseTo(four.cash, 6);
    expect(AWAY_AFTER_MS).toBeGreaterThan(5000);
  });

  it("a tap earns at least one unit and more with income", () => {
    const s = newFirm(T0, 5);
    const first = click(s, T0 + 10);
    expect(first).toBeGreaterThanOrEqual(0.6);
    expect(s.clicks).toBe(1);
    s.desks[4] = 10;
    expect(clickValue(s, "side")).toBeGreaterThan(50);
  });

  it("a news flash can be claimed once inside its window and reschedules", () => {
    const s = newFirm(T0, 5);
    s.desks[1] = 10;
    expect(newsActive(s, T0 + 1000)).toBe(false);
    expect(claimNews(s, T0 + 1000)).toBe(0);
    const at = s.newsAt;
    expect(newsActive(s, at + 100)).toBe(true);
    const before = s.cash;
    const due = 60 * baseIncome(s);
    const got = claimNews(s, at + 100);
    expect(got).toBeCloseTo(due, 6);
    expect(s.cash - before).toBe(got);
    expect(s.newsAt).toBeGreaterThanOrEqual(at + 100 + 45_000);
    expect(claimNews(s, at + 200)).toBe(0);
    // an unclaimed flash is replaced
    const missed = s.newsAt;
    advance(s, missed + NEWS_WINDOW_MS + 1);
    expect(s.newsAt).toBeGreaterThan(missed + NEWS_WINDOW_MS);
  });
});

describe("fund tycoon relisting and saves", () => {
  it("relists from stage 10 for lasting reputation", () => {
    const s = newFirm(T0, 5);
    s.run = RANK_THRESHOLDS[PRESTIGE_RANK - 1] - 1;
    expect(repGain(s)).toBe(0);
    expect(relist(s, T0)).toBe(0);
    s.run = 1e8;
    s.lifetime = 1e8;
    s.cash = 5e7;
    s.desks[3] = 20;
    s.ups = ["click1"];
    const gain = repGain(s);
    expect(gain).toBe(Math.floor(Math.cbrt(1e4)));
    expect(relist(s, T0 + 99)).toBe(gain);
    expect(s).toMatchObject({ cash: 0, run: 0, lifetime: 1e8, rep: gain, relists: 1, ups: [], born: T0 + 99 });
    expect(s.desks.every((d) => d === 0)).toBe(true);
  });

  it("round-trips a save and rejects a broken one", () => {
    const s = newFirm(T0, 5);
    s.cash = 123.5;
    s.run = 500;
    s.lifetime = 900;
    s.desks[0] = 3;
    s.ups = ["click1"];
    expect(parseFirm(JSON.stringify(s), T0 + 1)).toEqual(s);
    expect(parseFirm(null, T0)).toBeNull();
    expect(parseFirm("{", T0)).toBeNull();
    expect(parseFirm(JSON.stringify({ ...s, v: 2 }), T0)).toBeNull();
    expect(parseFirm(JSON.stringify({ ...s, cash: -1 }), T0)).toBeNull();
    expect(parseFirm(JSON.stringify({ ...s, cash: null }), T0)).toBeNull();
    expect(parseFirm(JSON.stringify({ ...s, desks: [1, 2] }), T0)).toBeNull();
    expect(parseFirm(JSON.stringify({ ...s, ups: ["free-money"] }), T0)).toBeNull();
    // a save from the future (clock set back) is pulled to now
    expect(parseFirm(JSON.stringify({ ...s, last: T0 + 9e9 }), T0 + 5)?.last).toBe(T0 + 5);
  });

  it("formats play money per locale", () => {
    expect(ftMoney("ko", 0.5)).toBe("5,000 원");
    expect(ftMoney("ko", 15)).toBe("15만 원");
    expect(ftMoney("ko", 12_345)).toBe("1.23억 원");
    expect(ftMoney("ko", 3e8)).toBe("3조 원");
    expect(ftMoney("ja", 15)).toBe("15万ウォン");
    expect(ftMoney("zh", 20_000)).toBe("2亿韩元");
    expect(ftMoney("en", 15)).toBe("₩150K");
    expect(ftMoney("en", 0.05)).toBe("₩500");
    expect(ftMoney("fr", 125)).toBe("₩1,25 M");
  });
});
