import { describe, expect, it } from "vitest";
import {
  CATCH_STAGE_COUNT, advanceShift, applyHappening, catchHoldSec, catchRank, closeLid, finishStage, gradePoints,
  makeCatchRound, parseSavedRun, sRingAlpha, stageShapes, startRun, startShift, type CatchRound, type CatchRun, type Shift,
} from "./quake-catch";
import { mulberry32 } from "./daily";
import { P_WAVE_SPEED_KM_S, S_WAVE_SPEED_KM_S } from "./quake-wave";

const DT = 1 / 60;
type Bot = (t: number, shift: Shift) => number[];

/** 화면과 같은 순서로 1/60초씩 돌린다. bot은 지금 누를 컵 번호를 돌려준다. */
function play(seed: number, makeBot: (round: CatchRound) => Bot): CatchRun {
  let run = startRun();
  while (run.outcome === "playing") {
    const round = makeCatchRound(seed, run.stage);
    const shift = startShift(round);
    const bot = makeBot(round);
    for (let t = 0; t < round.endSec && run.outcome === "playing"; t += DT) {
      for (const h of advanceShift(shift, t)) run = applyHappening(run, h).run;
      for (const cup of bot(t, shift)) closeLid(shift, cup, t);
    }
    run = finishStage(run);
  }
  return run;
}

/** 지진이 난 때와 달그락(P파) 소리만 듣고 1.7배를 셈해 미리 누른다. */
const listener = (seed: number, early: number, wobble: number) => (round: CatchRound): Bot => {
  const rng = mulberry32(seed + round.stage);
  const plan = round.events.map((e) => {
    const start = round.quakes[e.quake].startSec;
    return { cup: e.cup, at: start + (e.pSec - start) * (P_WAVE_SPEED_KM_S / S_WAVE_SPEED_KM_S) - early + (rng() - 0.5) * wobble, done: false };
  });
  return (t) => plan.filter((p) => !p.done && t >= p.at).map((p) => { p.done = true; return p.cup; });
};
const SEEDS = Array.from({ length: 80 }, (_, i) => i * 7919 + 3);

describe("quake-wave-sim noodle guard", () => {
  it("a bot clears all 12 stages using only the quake and the rattle a player gets", () => {
    for (const seed of SEEDS) {
      const run = play(seed, listener(seed, 0.3, 0.3));
      expect(run.outcome, `seed ${seed}`).toBe("won");
      expect(run.lives).toBe(3);
    }
  });

  it("mashing, a fixed beat and random taps all lose", () => {
    const mash = () => (_: number, s: Shift) => s.lids.map((_l, i) => i);
    const beat = (round: CatchRound): Bot => (t) => (Math.floor(t / 2) !== Math.floor((t - DT) / 2) ? round.cups.map((_c, i) => i) : []);
    const random = (seed: number) => (round: CatchRound): Bot => { const rng = mulberry32(seed); return () => (rng() < 0.02 ? [Math.floor(rng() * round.cups.length)] : []); };
    expect(SEEDS.filter((s) => play(s, mash).outcome === "won")).toEqual([]);
    expect(SEEDS.filter((s) => play(s, beat).outcome === "won")).toEqual([]);
    expect(SEEDS.filter((s) => play(s, random(s)).outcome === "won")).toEqual([]);
  });

  it("keeps the player busy: first wave soon, no long gaps, no impossible pairs", () => {
    for (const seed of SEEDS) {
      const shapes = stageShapes(seed);
      expect(shapes).toHaveLength(CATCH_STAGE_COUNT);
      shapes.forEach((shape, stage) => {
        const r = makeCatchRound(seed, stage);
        expect(r.events).toHaveLength(shape.cups * shape.quakes);
        expect(r.events[0].sSec).toBeGreaterThan(1.6);
        expect(r.events[0].sSec).toBeLessThan(6.6);
        r.events.slice(1).forEach((e, i) => {
          expect(e.sSec - r.events[i].sSec).toBeGreaterThan(0.4);
          expect(e.sSec - r.events[i].sSec).toBeLessThan(7);
        });
        r.cups.forEach((_c, cup) => {
          const own = r.events.filter((e) => e.cup === cup);
          own.slice(1).forEach((e, i) => expect(e.sSec - own[i].sSec).toBeGreaterThan(r.holdSec));
        });
      });
    }
  });

  it("is the same for a shared seed and different for another", () => {
    expect(makeCatchRound(42, 5)).toEqual(makeCatchRound(42, 5));
    expect(makeCatchRound(42, 5).quakes).not.toEqual(makeCatchRound(43, 5).quakes);
  });

  it("lets a lid pop when it is closed too early, then allows another try", () => {
    const round = makeCatchRound(3, 0);
    const shift = startShift(round);
    const s = round.events[0].sSec;
    expect(closeLid(shift, 0, 0.1)).toBe(true);
    expect(closeLid(shift, 0, 0.2)).toBe(false);
    expect(advanceShift(shift, 0.1 + round.holdSec + 0.01).map((h) => h.kind)).toEqual(["soggy"]);
    expect(closeLid(shift, 0, 0.1 + round.holdSec + 0.1)).toBe(false);
    const again = startShift(round);
    closeLid(again, 0, s - 0.1);
    expect(advanceShift(again, s).find((h) => h.kind === "hit")).toMatchObject({ grade: "perfect" });
    const open = startShift(round);
    expect(advanceShift(open, s).find((h) => h.kind === "hit")).toMatchObject({ grade: "spill" });
  });

  it("gets steadily tighter, and the S ring fades before it arrives", () => {
    for (let s = 1; s < CATCH_STAGE_COUNT; s += 1) expect(catchHoldSec(s, "rings")).toBeLessThan(catchHoldSec(s - 1, "rings"));
    const stage = stageShapes(3).findIndex((x) => x.view === "fade");
    const round = makeCatchRound(3, stage);
    expect(sRingAlpha(round, 0, 0)).toBe(1);
    expect(sRingAlpha(round, 0, round.events[0].sSec - 0.1)).toBe(0);
  });

  it("scores streaks, and keeps the top rank for sharp runs", () => {
    expect(gradePoints("perfect", 0)).toBe(100);
    expect(gradePoints("perfect", 99)).toBe(300);
    const score = (early: number) => SEEDS.map((s) => play(s, listener(s, early, 0)));
    expect(score(0.1).every((r) => catchRank(r) === "S")).toBe(true);
    expect(score(0.6).every((r) => catchRank(r) !== "S")).toBe(true);
  });

  it("forgives spills in the first stage only", () => {
    const event = makeCatchRound(3, 0).events[0];
    const spill = { kind: "hit", at: 1, cup: 0, event, grade: "spill", leadSec: 0 } as const;
    expect(applyHappening(startRun(0), spill).run.lives).toBe(3);
    expect(applyHappening(startRun(1), spill).run.lives).toBe(2);
  });

  it("reads back a saved run and refuses a broken one", () => {
    const run = { ...startRun(), stage: 4, score: 900 };
    expect(parseSavedRun(JSON.stringify({ seed: 9, run }))).toEqual({ seed: 9, run });
    for (const bad of [null, "", "{", "{}", JSON.stringify({ seed: 9, run: { ...run, lives: 9 } }), JSON.stringify({ seed: 9, run: { ...run, stage: 0 } })]) expect(parseSavedRun(bad)).toBeNull();
  });
});
