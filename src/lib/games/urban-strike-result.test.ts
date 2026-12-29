import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getBest, getBestForConditions, getRecord, recordBest, recordBestForConditions } from "./records";
import { UNITY_BEST_CONDITIONS } from "./unity-main-shell";
import { readUrbanStrikeBest, saveUrbanStrikeResult } from "./urban-strike-result";

beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, String(value)),
    removeItem: (key: string) => data.delete(key),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("Urban Strike port keeps the existing edition's record contract", () => {
  it("keeps the quick-play best separate and continues the Unity score cohort", () => {
    recordBest("urban-strike", 700, "score", "old quick play", { trackPlay: false });
    recordBestForConditions("urban-strike", 1200, "score", UNITY_BEST_CONDITIONS);
    const quick = getBest("urban-strike");
    expect(readUrbanStrikeBest()).toBe(1200);
    expect(saveUrbanStrikeResult(true, 1400)).toBe(1400);
    expect(getBest("urban-strike")).toEqual(quick);
    expect(getBestForConditions("urban-strike", UNITY_BEST_CONDITIONS)?.value).toBe(1400);
    expect(getRecord("urban-strike")).toEqual({ w: 1, l: 0, d: 0 });
  });
  it("preserves the best on a lower score, records a loss and leaves other games alone", () => {
    recordBest("biathlon", 3, "score", undefined, { trackPlay: false });
    const other = getBest("biathlon");
    saveUrbanStrikeResult(true, 1000);
    expect(saveUrbanStrikeResult(false, 100)).toBe(1000);
    expect(getRecord("urban-strike")).toEqual({ w: 1, l: 1, d: 0 });
    expect(getBest("biathlon")).toEqual(other);
  });
});
