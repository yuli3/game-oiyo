import { describe, expect, it } from "vitest";
import { FREECELL_KNOWN_UNSOLVABLE, dailyFreeCellDeal, randomFreeCellDeal } from "./freecell-deals";
import { parseFreeCellProgress, recordFreeCellWin } from "./freecell-progress";

describe("FreeCell progress", () => {
  it("keeps the best result per deal: fewer moves first, then less time", () => {
    let progress = parseFreeCellProgress(null);
    let r = recordFreeCellWin(progress, 617, { moves: 90, seconds: 400 });
    expect(r.first).toBe(true);
    progress = r.progress;
    r = recordFreeCellWin(progress, 617, { moves: 95, seconds: 100 });
    expect(r.improved).toBe(false);
    expect(r.progress.won["617"]).toEqual({ moves: 90, seconds: 400 });
    r = recordFreeCellWin(r.progress, 617, { moves: 90, seconds: 300 });
    expect(r.improved).toBe(true);
    expect(r.progress.won["617"]).toEqual({ moves: 90, seconds: 300 });
  });

  it("fails closed on corrupt storage and drops bad entries only", () => {
    expect(parseFreeCellProgress("{")).toEqual({ won: {} });
    expect(parseFreeCellProgress("[1]")).toEqual({ won: {} });
    const parsed = parseFreeCellProgress(JSON.stringify({ won: { "5": { moves: 80, seconds: 200 }, "0": { moves: 1, seconds: 1 }, "07": { moves: 1, seconds: 1 }, "9": { moves: -1, seconds: 2 } } }));
    expect(parsed).toEqual({ won: { "5": { moves: 80, seconds: 200 } } });
  });

  it("never deals a known unwinnable deal as the daily or a random deal", () => {
    expect(randomFreeCellDeal(() => (11982 - 1) / 32000)).toBe(11983);
    for (let day = 0; day < 3000; day += 1) {
      const deal = dailyFreeCellDeal(new Date(2026, 0, 1 + day));
      expect(FREECELL_KNOWN_UNSOLVABLE).not.toContain(deal);
    }
  });
});
