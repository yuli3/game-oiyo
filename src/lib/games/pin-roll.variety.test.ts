// Replays turn a lane into one of its checked variants (stage-variety). Every variant in PIN_VARIANTS was
// chosen offline against the full pin-roll.test.ts proofs (careful and human-like bowlers, random rolls);
// this re-checks the careful bowler and the random rolls on one variant per lane, which keeps CI fast.
import { describe, expect, it } from "vitest";
import { PIN_STAGES, PIN_VARIANTS, pilot, stageVariant, starsFor } from "./pin-roll";

const T = 120_000;
const turned = PIN_STAGES.map((st, i) => {
  const ok = PIN_VARIANTS[i];
  return ok.length ? stageVariant(st, ok[i % ok.length]) : st;
});

describe("pin-roll variants", () => {
  for (let from = 0; from < turned.length; from += 10) {
    it(`lets the careful bowler take three stars on turned lanes ${from + 1}–${from + 10}`, () => {
      for (const st of turned.slice(from, from + 10)) expect(starsFor(pilot(st)), `lane ${st.stage + 1}`).toBe(3);
    }, T);
  }

  it("still loses to random rolls on turned lanes", () => {
    let wins = 0;
    for (const st of turned) for (const seed of [21, 22, 23, 24]) if (pilot(st, { mode: "random", seed }).won) wins++;
    expect(wins).toBeLessThan(10);
    for (const st of turned) for (const seed of [1, 2, 3, 4, 5, 6]) expect(pilot(st, { mode: "random", seed }).won).toBe(false);
  }, T);
});
