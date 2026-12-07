import { execFileSync } from "node:child_process";
import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  getCompletedDates,
  recordDailyPuzzleClear,
  isDailyPuzzleCompleted,
  getDailyStreak,
  getDaysInMonth,
  getTodayDateStr,
} from "./daily-calendar";

describe("daily-calendar module", () => {
  const mockStorage: Record<string, string> = {};

  beforeEach(() => {
    Object.keys(mockStorage).forEach((k) => delete mockStorage[k]);
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => mockStorage[key] ?? null,
      setItem: (key: string, val: string) => {
        mockStorage[key] = val;
      },
      removeItem: (key: string) => {
        delete mockStorage[key];
      },
      clear: () => {
        Object.keys(mockStorage).forEach((k) => delete mockStorage[k]);
      },
    });
  });

  it("records and retrieves completed daily puzzle dates", () => {
    expect(getCompletedDates("sudoku")).toEqual([]);
    recordDailyPuzzleClear("sudoku", "2026-10-24");
    recordDailyPuzzleClear("sudoku", "2026-10-25");

    const dates = getCompletedDates("sudoku");
    expect(dates).toContain("2026-10-24");
    expect(dates).toContain("2026-10-25");
    expect(isDailyPuzzleCompleted("sudoku", "2026-10-25")).toBe(true);
    expect(isDailyPuzzleCompleted("sudoku", "2026-10-23")).toBe(false);
  });

  it("calculates consecutive daily streaks correctly", () => {
    recordDailyPuzzleClear("sudoku", "2026-10-23");
    recordDailyPuzzleClear("sudoku", "2026-10-24");
    recordDailyPuzzleClear("sudoku", "2026-10-25");

    const streak = getDailyStreak("sudoku", "2026-10-25");
    expect(streak).toBe(3);
  });

  it("counts a clear made on the reference day itself", () => {
    recordDailyPuzzleClear("gomoku", "2026-10-30");
    expect(getDailyStreak("gomoku", "2026-10-30")).toBe(1);
    expect(getDailyStreak("gomoku", "2026-10-5x")).toBe(0);
  });

  // The 2026-12-07 bug only shows east of UTC, and V8 reads TZ when the process starts, so check it in child
  // processes pinned to zones on both sides of UTC; CI runners run in UTC.
  it("counts today's clear in time zones east and west of UTC", () => {
    const script = `
      const store = {};
      globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
      const { recordDailyPuzzleClear, getDailyStreak } = await import(${JSON.stringify(new URL("./daily-calendar.ts", import.meta.url).pathname)});
      recordDailyPuzzleClear("z", "2026-10-29");
      recordDailyPuzzleClear("z", "2026-10-30");
      process.stdout.write(String(getDailyStreak("z", "2026-10-30")));
    `;
    const tsx = new URL("../../../node_modules/.bin/tsx", import.meta.url).pathname;
    for (const tz of ["Asia/Seoul", "Pacific/Kiritimati", "UTC", "America/Los_Angeles"]) {
      const out = execFileSync(tsx, ["--input-type=module", "-e", script], { env: { ...process.env, TZ: tz }, encoding: "utf8" });
      expect(`${tz}: ${out.trim()}`).toBe(`${tz}: 2`);
    }
  }, 60_000);

  it("generates calendar days with completed stamps", () => {
    recordDailyPuzzleClear("tents", "2026-10-15");
    const days = getDaysInMonth("tents", 2026, 10, "2026-10-25");

    expect(days.length).toBe(31);
    const day15 = days.find((d) => d.dayNumber === 15);
    expect(day15?.isCompleted).toBe(true);
    expect(day15?.isPast).toBe(true);

    const day25 = days.find((d) => d.dayNumber === 25);
    expect(day25?.isToday).toBe(true);

    const day28 = days.find((d) => d.dayNumber === 28);
    expect(day28?.isFuture).toBe(true);
    expect(getTodayDateStr()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
