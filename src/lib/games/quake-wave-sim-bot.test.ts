import { describe, expect, it } from "vitest";
import {
  CATCH_STAGE_COUNT, applyCup, catchRank, catchWindowSec, cupPoints, finishRound, gradeTap, makeCatchRound,
  startRun, stageShapes, visibleWaves, type CatchCup, type CatchRound, type CatchRun,
} from "./quake-catch";
import { mulberry32 } from "./daily";
import { P_WAVE_SPEED_KM_S, S_WAVE_SPEED_KM_S } from "./quake-wave";

/** 언제 누를지(화면 초)를 정하는 봇으로 한 번 끝까지 한다. */
function play(seed: number, tapAt: (cup: CatchCup, round: CatchRound) => number): CatchRun {
  let run = startRun();
  while (run.outcome === "playing") {
    const round = makeCatchRound(seed, run.stage, run.attempt);
    const grades = round.cups.map((cup) => {
      const r = applyCup(run, cup.sSec - tapAt(cup, round), round.windowSec);
      run = r.run;
      return r.grade;
    });
    run = finishRound(run, grades);
  }
  return run;
}
const SEEDS = Array.from({ length: 120 }, (_, i) => i * 7919 + 3);

describe("quake-wave-sim noodle guard", () => {
  it("a bot clears all 12 stages using only what the player can see", () => {
    // P파가 닿은 순간에 속도 비를 곱해 S파를 셈한다. 사람 손의 흔들림 ±0.15초를 넣는다.
    for (const seed of SEEDS) {
      const rng = mulberry32(seed);
      const run = play(seed, (cup) => cup.pSec * (P_WAVE_SPEED_KM_S / S_WAVE_SPEED_KM_S) - 0.3 + (rng() - 0.5) * 0.3);
      expect(run.outcome, `seed ${seed}`).toBe("won");
      expect(run.lives).toBe(3);
    }
  });

  it("random or fixed-beat tapping does not clear", () => {
    const random = SEEDS.filter((seed) => { const rng = mulberry32(seed); return play(seed, () => 2 + rng() * 8).outcome === "won"; });
    const beat = SEEDS.filter((seed) => play(seed, () => 5).outcome === "won");
    expect(random.length).toBe(0);
    expect(beat.length).toBe(0);
  });

  it("gives every stage the promised cups, time to react and distinct arrivals", () => {
    for (const seed of SEEDS) {
      const shapes = stageShapes(seed);
      expect(shapes).toHaveLength(CATCH_STAGE_COUNT);
      for (let stage = 0; stage < CATCH_STAGE_COUNT; stage += 1) {
        for (const attempt of [0, 1, 2]) {
          const round = makeCatchRound(seed, stage, attempt);
          expect(round.cups).toHaveLength(shapes[stage].cups);
          expect(round.cups[0].sSec).toBeGreaterThan(3);
          expect(round.cups[round.cups.length - 1].sSec).toBeLessThan(14);
          round.cups.slice(1).forEach((c, i) => expect(c.sSec - round.cups[i].sSec).toBeGreaterThan(0.7));
        }
      }
    }
  });

  it("is the same for a shared seed and different for another", () => {
    expect(makeCatchRound(42, 5)).toEqual(makeCatchRound(42, 5));
    expect(makeCatchRound(42, 5).quakes).not.toEqual(makeCatchRound(43, 5).quakes);
    expect(makeCatchRound(42, 5, 1).quakes).not.toEqual(makeCatchRound(42, 5, 0).quakes);
  });

  it("gets steadily tighter and hides more", () => {
    for (let s = 1; s < CATCH_STAGE_COUNT; s += 1) expect(catchWindowSec(s, "rings")).toBeLessThan(catchWindowSec(s - 1, "rings"));
    const fade = SEEDS.map((seed) => ({ seed, s: stageShapes(seed).findIndex((x) => x.view === "fade") }))[0];
    const round = makeCatchRound(fade.seed, fade.s);
    expect(visibleWaves(round, 0).s).toBe(true);
    expect(visibleWaves(round, round.cups[0].sSec - 0.1).s).toBe(false);
  });

  it("grades and scores by how close the lid was", () => {
    expect([0.1, 0.4, 0.9, 1.5, 0, -0.2].map((l) => gradeTap(l, 1))).toEqual(["perfect", "great", "good", "early", "spill", "spill"]);
    expect(cupPoints(0.1, 1, 0)).toBe(1000);
    expect(cupPoints(0.1, 1, 30)).toBe(2000);
    expect(cupPoints(0.4, 1, 0)).toBeGreaterThan(cupPoints(0.8, 1, 0));
    expect(cupPoints(1.2, 1, 5)).toBe(0);
  });

  it("keeps the top rank for near-perfect runs", () => {
    const sharp = SEEDS.map((s) => play(s, (c) => c.sSec - 0.1));
    const steady = SEEDS.map((s) => play(s, (c) => c.sSec - 0.6));
    expect(sharp.every((r) => catchRank(r) === "S")).toBe(true);
    expect(steady.every((r) => catchRank(r) !== "S")).toBe(true);
  });
});
