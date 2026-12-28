import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BIATHLON_BEST_KEY, loadBest, withResult } from "./biathlon-best";

describe("biathlon best results", () => {
  beforeEach(() => {
    const kept = new Map<string, string>();
    vi.stubGlobal("window", { localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("keeps the most stars and the shortest time, each on its own", () => {
    withResult(loadBest(), 3, 2, 50, true);
    expect(withResult(loadBest(), 3, 1, 48, true)).toEqual({ best: { 3: { stars: 2, time: 48 } }, better: true });
    expect(withResult(loadBest(), 3, 3, 49, true).better).toBe(false);
    expect(loadBest()).toEqual({ 3: { stars: 3, time: 48 } });
  });

  it("ignores lost races and damaged saves", () => {
    expect(withResult({}, 0, 0, 99, false)).toEqual({ best: {}, better: false });
    window.localStorage.setItem(BIATHLON_BEST_KEY, '{"1":{"stars":"x"},"2":null,"4":{"stars":9,"time":40}}');
    expect(loadBest()).toEqual({ 4: { stars: 3, time: 40 } });
    window.localStorage.setItem(BIATHLON_BEST_KEY, "{");
    expect(loadBest()).toEqual({});
  });
});
