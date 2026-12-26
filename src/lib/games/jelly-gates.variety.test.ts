// Replays turn a tray into one of its checked variants (stage-variety). Every variant in JELLY_VARIANTS was
// chosen offline against the full jelly-gates.test.ts proofs (plan, human-like players, random flicks);
// this re-checks the plan and the random flicks on one variant per tray, which keeps CI fast.
import { describe, expect, it } from "vitest";
import { JELLY_STAGES, JELLY_VARIANTS, pilot, stageVariant, starsFor } from "./jelly-gates";

const T = 120_000;
const turned = JELLY_STAGES.map((st, i) => {
  const ok = JELLY_VARIANTS[i];
  return ok.length ? stageVariant(st, ok[i % ok.length]) : st;
});

describe("jelly-gates variants", () => {
  it("keeps an answer that clears every turned tray in par, for three stars", () => {
    for (const st of turned) {
      const t = pilot(st, { mode: "plan" });
      expect(t.won).toBe(true);
      expect(t.moves).toBe(st.par);
      expect(starsFor(t)).toBe(3);
    }
  }, T);

  it("still loses to random flicks on turned trays", () => {
    let wins = 0;
    for (const st of turned) for (const seed of [21, 22, 23, 24]) if (pilot(st, { mode: "random", seed }).won) wins++;
    expect(wins).toBeLessThan(10);
    for (const st of turned) for (const seed of [1, 2, 3, 4, 5, 6]) expect(pilot(st, { mode: "random", seed }).won).toBe(false);
  }, T);
});
