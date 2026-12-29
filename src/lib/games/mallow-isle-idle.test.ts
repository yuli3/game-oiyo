import { describe, expect, it } from "vitest";
import {
  AWAY_AFTER, BOARD_SLOTS, FIND_COUNT, GOODS, GOOD_COUNT, HEART_STEPS, ISLANDS, NEIGHBOURS, QUEST_COUNT, SPOT_RADIUS, STORE_HOURS,
  advance, canDeliver, chooseSpots, createIdleSave, cycleSeconds, dailyPresent, deliverOrder, finishQuest, goodPrice, growSpot, harvestPieces, keptGoods, letterKeys, levelCost, levelsCost,
  lighthouseLit, openCost, parseIdleSave, pickSparkle, questAt, questReady, readLetters, sellGoods, sendBoat, setComplete, shortNumber, thankCoins, totalFinds, waterSpot, welcomeBoat,
  type IdleSave,
} from "./mallow-isle-idle";
import { loadIdleText } from "./mallow-isle-text";
import { createDefaultMallowSave } from "./mallow-isle";
import { COTTAGE_SPOT, makeIsleWish } from "./mallow-isle-wishes";

const HOUR = 3_600_000;
const NOW = new Date(2026, 11, 28, 9).getTime();

/** Plays the way a tidy player would: deliver, finish, pick up, sell, then buy the cheapest thing that helps. */
function visit(input: IdleSave, from: number, seconds: number): { save: IdleSave; now: number } {
  let save = input;
  let now = from;
  for (let step = 0; step < seconds / 5; step += 1) {
    now += 5_000;
    save = advance(save, now, 40).save;
    save = pickSparkle(save, null, 40)?.save ?? save;
    save = welcomeBoat(save, now, 40)?.save ?? save;
    for (let slot = 0; slot < BOARD_SLOTS; slot += 1) save = deliverOrder(save, slot, now, 40)?.save ?? save;
    save = sellGoods(save).save;
    save = finishQuest(save, 40)?.save ?? save;
    if (save.quest >= QUEST_COUNT) break;
    const need = questAt(save.quest).need;
    // Save up for the lamp only when it is within reach.
    const lamp = need.type === "light" && need.coins < save.coins * 12;
    for (let tries = 0; tries < 40 && !lamp; tries += 1) {
      const spots = Array.from({ length: save.islands * 3 }, (_, spot) => spot);
      const price = (spot: number): number => (save.levels[spot] ? levelCost(spot, save.levels[spot]) : openCost(spot));
      const best = spots.sort((a, b) => price(a) / (goodPrice(a) * (save.levels[a] ? 1 : 4)) - price(b) / (goodPrice(b) * (save.levels[b] ? 1 : 4)))[0];
      const next = growSpot(save, best);
      if (!next) break;
      save = next;
    }
  }
  return { save, now };
}

describe("mallow isle idle rules", () => {
  it("fills beds with time and pays for what is sold", () => {
    const start = createIdleSave(NOW, 7);
    const { save } = advance(start, NOW + 60_000, 0);
    expect(save.goods[0]).toBe(20);
    const kept = keptGoods(save)[0];
    const sold = sellGoods(save);
    expect(sold.coins).toBe(Math.max(0, 20 - kept) * goodPrice(0));
    expect(sold.save.goods[0]).toBe(Math.min(20, kept));
    expect(start.goods[0]).toBe(0);
  });

  it("a small island is never left without money coming in", () => {
    // Seen in play: with goods kept for all four requests, a new player pressed Sell for +0 for minutes.
    let save = createIdleSave(NOW, 7);
    let now = NOW;
    let dry = 0;
    for (let step = 0; step < 60; step += 1) {
      save = advance(save, now += 10_000, 0).save;
      const before = save.coins;
      save = sellGoods(save).save;
      for (let slot = 0; slot < BOARD_SLOTS; slot += 1) save = deliverOrder(save, slot, now, 0)?.save ?? save;
      dry = save.coins > before ? 0 : dry + 1;
      expect(dry).toBeLessThan(9);
      save = finishQuest(save, 0)?.save ?? save;
      save = growSpot(save, 0) ?? save;
    }
    expect(save.levels[0]).toBeGreaterThan(5);
  });

  it("the first upgrade is affordable within half a minute", () => {
    const { save } = advance(createIdleSave(NOW, 7), NOW + 30_000, 0);
    expect(sellGoods({ ...save, board: [] }).coins).toBeGreaterThanOrEqual(levelCost(0, 1));
  });

  it("gives away goods only up to what the storehouse holds", () => {
    const start = createIdleSave(NOW, 7);
    const day = advance(start, NOW + 24 * HOUR, 0);
    const four = advance(start, NOW + STORE_HOURS[0] * HOUR, 0);
    expect(day.away?.counted).toBe(STORE_HOURS[0] * HOUR);
    expect(day.save.goods[0]).toBe(four.save.goods[0]);
    expect(advance(start, NOW + AWAY_AFTER, 0).away).toBeNull();
  });

  it("a clock that goes back takes nothing and does not freeze the island", () => {
    const grown = advance(createIdleSave(NOW, 7), NOW + HOUR, 0).save;
    const back = advance(grown, NOW - 5 * HOUR, 0).save;
    expect(back.goods).toEqual(grown.goods);
    expect(advance(back, NOW - 5 * HOUR + 60_000, 0).save.goods[0]).toBeGreaterThan(back.goods[0]);
  });

  it("watering doubles the growth for ten minutes", () => {
    const start = createIdleSave(NOW, 7);
    const wet = advance(waterSpot(start, 0, NOW)!, NOW + 2 * 60_000, 0).save.goods[0];
    expect(wet).toBe(advance(start, NOW + 2 * 60_000, 0).save.goods[0] * 2);
    expect(waterSpot(start, 1, NOW)).toBeNull();
  });

  it("buys levels only when they can be paid, at the shown price", () => {
    const start = { ...createIdleSave(NOW, 7), coins: levelsCost(0, 1, 10) };
    const next = growSpot(start, 0, 10)!;
    expect(next.levels[0]).toBe(11);
    expect(next.coins).toBe(0);
    expect(growSpot(next, 0)).toBeNull();
    expect(growSpot({ ...start, coins: 1e15 }, 3)).toBeNull();
  });

  it("later things always cost and pay more", () => {
    const income = (spot: number): number => (goodPrice(spot) * harvestPieces(spot, 1)) / cycleSeconds(spot);
    for (let spot = 1; spot < GOOD_COUNT; spot += 1) expect(income(spot), GOODS[spot]).toBeGreaterThan(income(spot - 1));
    // The first bed of an island is cheap on purpose, so compare the same bed on the island before.
    for (let spot = 4; spot < GOOD_COUNT; spot += 1) expect(openCost(spot), GOODS[spot]).toBeGreaterThan(openCost(spot - 3));
  });

  it("requests pay more than the market and bring hearts", () => {
    let { save } = advance(createIdleSave(NOW, 7), NOW + 90_000, 0);
    const slot = save.board.findIndex(({ order }) => order);
    const order = save.board[slot].order!;
    save = { ...save, goods: save.goods.map(() => 1e6) };
    expect(canDeliver(save, slot)).toBe(true);
    const done = deliverOrder(save, slot, NOW + 90_000, 0)!;
    expect(done.save.coins - save.coins).toBeGreaterThan(order.wants.reduce((sum, { good, n }) => sum + goodPrice(good) * n, 0) * 2);
    expect(done.save.hearts[order.who]).toBeGreaterThan(0);
    expect(done.save.board[slot].order).toBeNull();
  });

  it("the boat needs a second island, and comes back with finds", () => {
    const start = createIdleSave(NOW, 7);
    expect(sendBoat(start, 0, 1, NOW)).toBeNull();
    const out = sendBoat({ ...start, islands: 2 }, 1, 4, NOW)!;
    expect(welcomeBoat(out, NOW + HOUR, 0)).toBeNull();
    const back = welcomeBoat(out, NOW + 4 * HOUR, 0)!;
    expect(back.found).toHaveLength(2);
    expect(back.found.every(({ find }) => find >= 7 && find < 13)).toBe(true);
    expect(back.save.trip).toBeNull();
  });

  it("gives one present a day and none on the very first", () => {
    const first = dailyPresent(createIdleSave(NOW, 7), NOW, 0)!;
    expect(first.coins).toBe(0);
    expect(dailyPresent(first.save, NOW + HOUR, 0)).toBeNull();
    expect(dailyPresent(first.save, NOW + 24 * HOUR, 0)!.coins).toBeGreaterThan(0);
  });

  it("letters arrive with friendship and stay read", () => {
    const save = { ...createIdleSave(NOW, 7), hearts: { ...createIdleSave(NOW, 7).hearts, fox: HEART_STEPS[3] } };
    expect(letterKeys(save)).toEqual(["fox:0", "fox:1"]);
    expect(readLetters(readLetters(save, "fox"), "fox").letters).toEqual(["fox:0", "fox:1"]);
    expect(thankCoins(save, 3, 0).coins).toBeGreaterThan(0);
  });

  it.each([3, 11, 2026])("a player who drops in four times a day finishes the story (seed %i)", (seed) => {
    let save = createIdleSave(NOW, seed);
    let now = NOW;
    let second = Infinity;
    for (let day = 0; day < 45 && save.quest < QUEST_COUNT; day += 1) {
      for (const minutes of [12, 5, 5, 8]) {
        ({ save, now } = visit(save, now, minutes * 60));
        if (save.islands > 1) second = Math.min(second, now - NOW);
        if (!save.trip && save.islands > 1) {
          const island = Array.from({ length: save.islands }, (_, i) => i).find((i) => !setComplete(save, i)) ?? 0;
          save = sendBoat(save, island, 4, now) ?? save;
        }
        now += 5.5 * HOUR;
      }
    }
    expect(save.quest).toBe(QUEST_COUNT);
    expect(second).toBeLessThanOrEqual(12 * 60_000);
    expect((now - NOW) / (24 * HOUR)).toBeGreaterThan(5);
    ISLANDS.forEach((_, island) => expect(lighthouseLit(save, island)).toBe(true));
    expect(totalFinds(save)).toBeGreaterThan(FIND_COUNT / 2);
    expect(questReady(save)).toBe(false);
    for (const n of [save.coins, save.earned, ...save.goods]) expect(Number.isFinite(n) && n >= 0).toBe(true);
  });

  it("reads back what it wrote and repairs what is broken", () => {
    const save = visit(createIdleSave(NOW, 5), NOW, 300).save;
    expect(parseIdleSave(JSON.stringify(save), NOW, 1)).toEqual(save);
    expect(parseIdleSave("{oops", NOW, 5)).toEqual(createIdleSave(NOW, 5));
    const broken = parseIdleSave(JSON.stringify({ ...save, coins: -4, levels: [3, "x", 1e9], board: [1], trip: { island: 99 }, hearts: null, wateredUntil: [NOW + 99 * HOUR] }), NOW, 1);
    expect(broken.coins).toBe(0);
    expect(broken.levels).toHaveLength(GOOD_COUNT);
    expect(broken.levels[0]).toBe(3);
    expect(broken.levels[2]).toBe(200);
    expect(broken.board).toHaveLength(BOARD_SLOTS);
    expect(broken.trip).toBeNull();
    expect(broken.hearts.fox).toBe(0);
    expect(broken.wateredUntil[0]).toBeLessThan(NOW + HOUR);
    expect(broken.quest).toBe(save.quest);
  });

  it("puts the beds clear of a decorated garden, the house and each other", () => {
    for (const variant of [0, 1, 2, 3, 9, 14, 40]) {
      const { decorations } = createDefaultMallowSave(variant);
      const spots = chooseSpots(decorations);
      expect(spots).toHaveLength(3);
      spots.forEach(([x, z], i) => {
        decorations.forEach((item) => expect(Math.hypot(item.x - x, item.z - z)).toBeGreaterThan(SPOT_RADIUS));
        expect(Math.hypot(COTTAGE_SPOT.x - x, COTTAGE_SPOT.z - z)).toBeGreaterThan(COTTAGE_SPOT.radius);
        spots.slice(i + 1).forEach(([ox, oz]) => expect(Math.hypot(ox - x, oz - z)).toBeGreaterThan(SPOT_RADIUS * 2));
      });
      for (let number = 0; number < 12; number += 1) {
        const wish = makeIsleWish(decorations, number, spots);
        if (wish) spots.forEach(([x, z]) => expect(Math.hypot(wish.x - x, wish.z - z)).toBeGreaterThan(SPOT_RADIUS));
      }
    }
  });

  it("writes large numbers the short way of each language", () => {
    expect(shortNumber(1_234, "ko")).toBe("1,234");
    expect(shortNumber(12_345, "ko")).toBe("1.23만");
    expect(shortNumber(12_345, "en")).toBe("12.3K");
  });
});

describe("mallow isle words", () => {
  const LOCALES = ["ko", "en", "ja", "zh", "fr", "es"] as const;
  /** Every line of text, with the functions called once with sample values. */
  const lines = (value: unknown): string[] =>
    typeof value === "string" ? [value]
      : typeof value === "function" ? [String((value as (...args: unknown[]) => unknown)(3, 5))]
        : Object.values(value as object).flatMap(lines);

  it.each(LOCALES)("%s has every name, request, find and letter", async (locale) => {
    const text = await loadIdleText(locale);
    expect(text.islands).toHaveLength(ISLANDS.length);
    expect(text.goods).toHaveLength(GOOD_COUNT);
    expect(text.story.flat()).toHaveLength(QUEST_COUNT);
    expect(text.finds.flat()).toHaveLength(FIND_COUNT);
    expect(new Set(text.finds.flat()).size).toBe(FIND_COUNT);
    expect(text.notes).toHaveLength(ISLANDS.length);
    for (const who of NEIGHBOURS) expect(text.neighbours[who].letters).toHaveLength(2);
    for (const line of lines(text)) {
      expect(line.trim().length).toBeGreaterThan(0);
      if (locale !== "ko") expect(line).not.toMatch(/[가-힣]/);
      if (locale === "ko" || locale === "en" || locale === "fr" || locale === "es") expect(line).not.toMatch(/[\u3040-\u30ff\u4e00-\u9fff]/);
      if (locale === "zh") expect(line).not.toMatch(/[\u3040-\u30ff]/);
    }
  });
});
