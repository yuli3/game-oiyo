import { describe, expect, it } from "vitest";
import {
  BB_PERKS,
  bbStyle,
  bbPerkOffer,
  bbSurprise,
  bbStageBudget,
  BB_STAGES,
  bbJourneyProgress,
  bbJourneyUnlocked,
  bbStageMedal,
  bbStagePlace,
  bbStageReplay,
  bbStageWon,
  createBBStage,
  solveBBStage,
} from "./blocky-blasty-journey";
import { BBJ_COPY, BBJ_EXTRAS } from "./blocky-blasty-journey-copy";
import {
  bbLegal,
  bbReplay,
  bbPeekNext,
  createBB,
  bbPlace,
} from "./blocky-blasty";

describe("Blocky Blasty authored journey", () => {
  for (const def of BB_STAGES)
    it(`bot clears stage ${def.id + 1} within its real budget and replay agrees`, () => {
      const run = solveBBStage(def.id);
      expect(bbStageWon(def.id, run)).toBe(true);
      expect(run.over).toBe(true);
      expect(run.moves.length).toBeLessThanOrEqual(def.limit);
      expect(bbStageReplay(def.id, run.moves)).toEqual(run);
      expect(bbStageMedal(def.id, run)).toBeGreaterThan(0);
      expect(bbStagePlace(def.id, run, { slot: 0, x: 0, y: 0 })).toBeNull();
    });
  it("optional office profiles preserve legal solutions and deterministic replay in all ten stages", () => {
    for (const perk of BB_PERKS)
      for (const def of BB_STAGES) {
        const style = { perk: perk.id, surprise: true },
          run = solveBBStage(def.id, style);
        expect(bbStageWon(def.id, run), `${perk.id}/${def.id}`).toBe(true);
        expect(run.moves.length).toBeLessThanOrEqual(
          bbStageBudget(def.id, run.moves.length, style),
        );
        expect(bbStageReplay(def.id, run.moves, style)).toEqual(run);
      }
  });
  it("forecast is the actual next deal and never mutates the current competitive state", () => {
    let state = createBB(32);
    const before = JSON.stringify(state),
      peek = bbPeekNext(state);
    expect(JSON.stringify(state)).toBe(before);
    expect(peek).toHaveLength(3);
    for (let slot = 0; slot < 3; slot++) {
      const move = bbLegal(state).find((m) => m.slot === slot)!;
      state = bbPlace(state, move)!.state;
    }
    expect(state.hand).toEqual(peek);
  });
  it("drafts three distinct real perks and rejects malformed saved styles", () => {
    for (const def of BB_STAGES) {
      const offer = bbPerkOffer(def.id);
      expect(offer).toHaveLength(3);
      expect(new Set(offer).size).toBe(3);
      expect(offer.every((id) => BB_PERKS.some((p) => p.id === id))).toBe(true);
    }
    expect(bbStyle({ perk: "unknown", surprise: true })).toBeNull();
    expect(bbStyle({ perk: "steady", surprise: "yes" })).toBeNull();
    expect(bbStyle(undefined)).toEqual({ perk: null, surprise: false });
  });
  it("three real surprises use the deterministic18% roll only when enabled", () => {
    const kinds = new Set<number>();
    let events = 0,
      total = 0;
    for (const def of BB_STAGES)
      for (let n = 1; n <= 128; n++) {
        total++;
        const event = bbSurprise(def.id, n, {
          perk: "forecast",
          surprise: true,
        });
        if (event !== null) {
          events++;
          kinds.add(event);
        }
        expect(bbSurprise(def.id, n)).toBeNull();
      }
    expect(kinds.size).toBe(3);
    expect(events / total).toBeGreaterThan(0.14);
    expect(events / total).toBeLessThan(0.22);
  });
  it("legal but careless first-fit play can fail the authored challenges", () => {
    let failed = 0;
    for (const def of BB_STAGES) {
      let state = createBBStage(def.id);
      while (!state.over) {
        const move = bbLegal(state)[0];
        if (!move) break;
        state = bbStagePlace(def.id, state, move)!.state;
      }
      if (!bbStageWon(def.id, state)) failed++;
    }
    expect(failed).toBeGreaterThan(0);
  });
  it("authored board cannot become a ranked seed replay", () => {
    const run = solveBBStage(0);
    expect(bbReplay(run.seed, "daily", run.moves)?.score).not.toBe(run.score);
  });
  it("invalid or overlong resume is rejected and initial state is fresh", () => {
    expect(bbStageReplay(-1, [])).toBeNull();
    expect(bbStageReplay(0, [{ slot: 0, x: 99, y: 0 }])).toBeNull();
    expect(bbStageReplay(0, Array(5).fill({ slot: 0, x: 5, y: 7 }))).toBeNull();
    const a = createBBStage(0);
    a.board[0] = 5;
    expect(createBBStage(0).board[0]).toBe(0);
  });
  it("all six locales have ten authored names and instructions", () => {
    const keys = Object.keys(BBJ_COPY.en).sort();
    for (const [locale, copy] of Object.entries(BBJ_COPY)) {
      expect(Object.keys(copy).sort()).toEqual(keys);
      expect(copy.names).toHaveLength(10);
      expect(copy.tips).toHaveLength(10);
      expect(
        Object.values(copy)
          .flat()
          .every((x) => typeof x === "string" && x.trim().length > 0),
      ).toBe(true);
      if (locale !== "ko") expect(JSON.stringify(copy)).not.toMatch(/[가-힣]/);
      const extra = BBJ_EXTRAS[locale as keyof typeof BBJ_EXTRAS];
      expect(extra.perkNames).toHaveLength(8);
      expect(extra.perkDescriptions).toHaveLength(8);
      expect(extra.events).toHaveLength(3);
      expect(extra.titles).toHaveLength(3);
      if (locale !== "ko") expect(JSON.stringify(extra)).not.toMatch(/[가-힣]/);
    }
  });
  it("medals unlock sequentially and corrupt progress is bounded", () => {
    expect(bbJourneyUnlocked(bbJourneyProgress(null))).toBe(0);
    expect(bbJourneyUnlocked([3, 1, 0, 0, 0, 0, 0, 0, 0, 0])).toBe(2);
    expect(bbJourneyProgress([999, 3, 0, 0, 0, 0, 0, 0, 0, 0])[0]).toBe(0);
    expect(bbJourneyUnlocked(Array(10).fill(3))).toBe(9);
  });
});
