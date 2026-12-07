import { describe, expect, it } from "vitest";
import { MAX_SPATIAL_LEVEL, generateSequence, scoreForRound } from "./spatial-memory";
import {
  DAILY_LEVELS,
  betterDaily,
  dailyRoundSeed,
  dailySeed,
  dailyShareLine,
  parseSpatialDaily,
  parseSpatialRun,
  randomRoundSeed,
  simulateRun,
  type SpatialPicker,
} from "./spatial-memory-run";

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const perfect: SpatialPicker = (sequence, step) => sequence[step];
const randomPicker = (random: () => number): SpatialPicker => (_sequence, _step, markers) => Math.floor(random() * markers);

describe("Spatial Memory bot proof", () => {
  it("a player with perfect recall clears all ten levels, free play and daily", () => {
    const random = mulberry(7);
    for (let run = 0; run < 40; run += 1) {
      const seeds = Array.from({ length: MAX_SPATIAL_LEVEL }, () => randomRoundSeed(random));
      expect(simulateRun(perfect, (level) => seeds[level - 1]).cleared).toBe(MAX_SPATIAL_LEVEL);
    }
    for (const day of ["2026-12-07", "2026-12-08", "2027-01-01", "2027-02-28"]) {
      const result = simulateRun(perfect, (level) => dailyRoundSeed(day, level), DAILY_LEVELS, scoreForRound);
      expect(result.cleared).toBe(DAILY_LEVELS);
      expect(result.score).toBeGreaterThan(0);
    }
  });

  it("a random picker fails almost every run and never clears the curve", () => {
    const random = mulberry(11);
    let failedAtOnce = 0;
    let best = 0;
    const runs = 400;
    for (let run = 0; run < runs; run += 1) {
      const seeds = Array.from({ length: MAX_SPATIAL_LEVEL }, () => randomRoundSeed(random));
      const { cleared } = simulateRun(randomPicker(random), (level) => seeds[level - 1]);
      if (cleared === 0) failedAtOnce += 1;
      best = Math.max(best, cleared);
    }
    expect(failedAtOnce / runs).toBeGreaterThan(0.95);
    expect(best).toBeLessThan(3);
  });

  it("a player who forgets the last beacon of a round fails at that round", () => {
    const forgetful: SpatialPicker = (sequence, step, markers) =>
      step === sequence.length - 1 && sequence.length >= 6 ? (sequence[step] + 1) % markers : sequence[step];
    const result = simulateRun(forgetful, (level) => dailyRoundSeed("2026-12-07", level));
    // Level 4 is the first with six beacons.
    expect(result.cleared).toBe(3);
  });
});

describe("Spatial Memory daily", () => {
  it("is the same for everyone on a day and differs between days", () => {
    expect(dailySeed("2026-12-07")).toBe(dailySeed("2026-12-07"));
    expect(dailySeed("2026-12-07")).not.toBe(dailySeed("2026-12-08"));
    const a = generateSequence(3, dailyRoundSeed("2026-12-07", 3));
    const b = generateSequence(3, dailyRoundSeed("2026-12-07", 3));
    const c = generateSequence(3, dailyRoundSeed("2026-12-08", 3));
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it("gives every level its own sequence", () => {
    const seeds = new Set(Array.from({ length: DAILY_LEVELS }, (_, i) => dailyRoundSeed("2026-12-07", i + 1)));
    expect(seeds.size).toBe(DAILY_LEVELS);
  });

  it("keeps the better attempt: more levels first, then more points", () => {
    const day = "2026-12-07";
    expect(betterDaily(null, { day, cleared: 2, score: 10 })).toEqual({ day, cleared: 2, score: 10 });
    expect(betterDaily({ day, cleared: 4, score: 10 }, { day, cleared: 3, score: 999 }).cleared).toBe(4);
    expect(betterDaily({ day, cleared: 4, score: 10 }, { day, cleared: 4, score: 20 }).score).toBe(20);
    expect(betterDaily({ day: "2026-12-06", cleared: 9, score: 900 }, { day, cleared: 1, score: 5 }).day).toBe(day);
  });

  it("writes a share line with a level bar", () => {
    const line = dailyShareLine("Spatial Memory", "2026-12-07", 7, 1234, "https://game.oiyo.net/en/spatial-memory/");
    expect(line).toContain("7/10 ■■■■■■■□□□");
    expect(line).toContain("1234");
    expect(line).toContain("https://game.oiyo.net/en/spatial-memory/");
  });

  it("validates the stored daily record", () => {
    expect(parseSpatialDaily({ day: "2026-12-07", cleared: 3, score: 100 }, "2026-12-07")).toEqual({ day: "2026-12-07", cleared: 3, score: 100 });
    expect(parseSpatialDaily({ day: "2026-12-06", cleared: 3, score: 100 }, "2026-12-07")).toBeNull();
    expect(parseSpatialDaily({ day: "2026-12-07", cleared: 11, score: 100 }, "2026-12-07")).toBeNull();
    expect(parseSpatialDaily("nope", "2026-12-07")).toBeNull();
  });
});

describe("Spatial Memory saved run", () => {
  const today = "2026-12-07";

  it("accepts a valid free run and a valid daily run of today", () => {
    expect(parseSpatialRun({ v: 1, mode: "free", level: 4, score: 300, streak: 3, seed: 12345 }, today)).toEqual({ v: 1, mode: "free", level: 4, score: 300, streak: 3, seed: 12345 });
    const seed = dailyRoundSeed(today, 5);
    expect(parseSpatialRun({ v: 1, mode: "daily", level: 5, score: 500, streak: 4, seed, day: today }, today)?.mode).toBe("daily");
  });

  it("drops runs that are stale, out of range or edited", () => {
    const bad: unknown[] = [
      null,
      "x",
      { v: 2, mode: "free", level: 1, score: 0, streak: 0, seed: 1 },
      { v: 1, mode: "zen", level: 1, score: 0, streak: 0, seed: 1 },
      { v: 1, mode: "free", level: 0, score: 0, streak: 0, seed: 1 },
      { v: 1, mode: "free", level: MAX_SPATIAL_LEVEL + 1, score: 0, streak: 0, seed: 1 },
      { v: 1, mode: "free", level: 2.5, score: 0, streak: 0, seed: 1 },
      { v: 1, mode: "free", level: 2, score: -1, streak: 0, seed: 1 },
      { v: 1, mode: "free", level: 2, score: 10, streak: 0, seed: 2 ** 33 },
      { v: 1, mode: "free", level: 2, score: "10", streak: 0, seed: 1 },
      { v: 1, mode: "daily", level: 2, score: 10, streak: 1, seed: dailyRoundSeed("2026-12-06", 2), day: "2026-12-06" },
      { v: 1, mode: "daily", level: 2, score: 10, streak: 1, seed: 999, day: today },
    ];
    for (const raw of bad) expect(parseSpatialRun(raw, today), JSON.stringify(raw)).toBeNull();
  });
});
