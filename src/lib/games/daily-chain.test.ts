import { describe, expect, it } from "vitest";
import {
  DAILY_PUZZLE_CHAIN,
  buildTentsDailyShareText,
  buildWaffleShareText,
  pickNextDailyPuzzle,
} from "./daily-chain";

describe("daily-chain", () => {
  it("picks the next uncompleted puzzle in ring order", () => {
    const next = pickNextDailyPuzzle("tents-and-trees", new Set(["tents-and-trees", "word-groups"]));
    expect(next?.slug).toBe("domino-logic");
  });

  it("wraps around from the last puzzle back to the first uncompleted puzzle", () => {
    const next = pickNextDailyPuzzle("five-letter-guess", new Set(["five-letter-guess"]));
    expect(next?.slug).toBe("tents-and-trees");
  });

  it("falls back to the immediate next puzzle when all puzzles are cleared today", () => {
    const allDone = new Set(DAILY_PUZZLE_CHAIN.map((item) => item.slug));
    const next = pickNextDailyPuzzle("word-groups", allDone);
    expect(next?.slug).toBe("domino-logic");
  });

  it("handles empty chain and unknown currentSlug gracefully", () => {
    expect(pickNextDailyPuzzle("tents-and-trees", new Set(), [])).toBeNull();
    expect(pickNextDailyPuzzle("unknown-slug", new Set())).toEqual(DAILY_PUZZLE_CHAIN[0]);
  });

  it("formats spoiler-free Tents & Trees daily share text", () => {
    const text = buildTentsDailyShareText({
      title: "Tents & Trees",
      dateKey: "2026-12-12",
      size: 6,
      trees: 7,
      streak: 4,
      url: "https://game.oiyo.net/en/tents-and-trees/",
    });
    expect(text).toBe(
      "⛺ OIYO Tents & Trees · 2026-12-12\n🌲×7 · 6×6 · 🔥4\nhttps://game.oiyo.net/en/tents-and-trees/",
    );
  });

  it("omits streak badge when streak is 0 or undefined and clamps waffle stars", () => {
    const tentsNoStreak = buildTentsDailyShareText({
      title: "Tents & Trees",
      dateKey: "2026-12-12",
      size: 6,
      trees: 7,
      streak: 0,
      url: "https://game.oiyo.net/en/tents-and-trees/",
    });
    expect(tentsNoStreak).not.toContain("🔥");

    const waffleZero = buildWaffleShareText({
      title: "Word Waffle",
      stars: 0,
      swapsRemaining: 0,
      grid: [[{ status: "correct" }]],
      url: "https://game.oiyo.net/en/word-waffle/",
    });
    expect(waffleZero).toContain("☆ (0)");

    const waffleClamped = buildWaffleShareText({
      title: "Word Waffle",
      stars: 99,
      swapsRemaining: 5,
      grid: [[{ status: "correct" }]],
      url: "https://game.oiyo.net/en/word-waffle/",
    });
    expect(waffleClamped).toContain("⭐⭐⭐⭐⭐ (5)");
  });

  it("formats Word Waffle emoji grid with holes and stars", () => {
    const text = buildWaffleShareText({
      title: "Word Waffle",
      stars: 5,
      swapsRemaining: 5,
      grid: [
        [{ status: "correct" }, { status: "present" }, { status: "absent" }],
        [{ status: "correct" }, null, { status: "correct" }],
      ],
      url: "https://game.oiyo.net/en/word-waffle/",
    });
    expect(text).toBe(
      "🧇 OIYO Word Waffle ⭐⭐⭐⭐⭐ (5)\n🟩🟨⬜\n🟩⬛🟩\nhttps://game.oiyo.net/en/word-waffle/",
    );
  });
});
