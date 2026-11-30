import { describe, expect, it } from "vitest";
import { createTileRummy } from "./tile-rummy";
import { TILE_RUMMY_LEAGUE, TILE_RUMMY_LEAGUE_COUNT, leagueCleared, leagueStage, ownTurns } from "./tile-rummy-league";
import { LEAGUE_CHAPTERS, LEAGUE_STAGE_NAMES } from "./text/tile-rummy-league";

describe("tile rummy league", () => {
  it("ships thirty stages in six chapters of five", () => {
    expect(TILE_RUMMY_LEAGUE_COUNT).toBe(30);
    const chapters = TILE_RUMMY_LEAGUE.map((stage) => stage.chapter);
    for (let c = 0; c < 6; c++) expect(new Set(chapters.slice(c * 5, c * 5 + 5)).size).toBe(1);
    expect(new Set(chapters).size).toBe(6);
  });

  it("brings a rule you have not seen at every chapter", () => {
    const rule = (i: number) => {
      const s = TILE_RUMMY_LEAGUE[i];
      return [s.variant.poolLimit !== undefined, !!s.variant.startJoker || !!s.variant.jokersNearTop, s.turnLimit !== undefined, (s.variant.firstMeld ?? 30) > 30];
    };
    expect(rule(0)).toEqual([false, false, false, false]);
    expect(rule(5)[0]).toBe(true);
    expect(rule(10)[1]).toBe(true);
    expect(rule(15)[2]).toBe(true);
    expect(rule(20)[3]).toBe(true);
    expect(TILE_RUMMY_LEAGUE.slice(25).every((s) => s.opponents === 3 && s.level === 3)).toBe(true);
  });

  it("names every stage and chapter in six languages", () => {
    for (const stage of TILE_RUMMY_LEAGUE) {
      expect(Object.keys(LEAGUE_STAGE_NAMES[stage.name]).sort()).toEqual(["en", "es", "fr", "ja", "ko", "zh"]);
      expect(Object.keys(LEAGUE_CHAPTERS[stage.chapter].rule).length).toBe(6);
    }
    expect(new Set(TILE_RUMMY_LEAGUE.map((s) => s.name)).size).toBe(30);
  });

  it("pins a distinct, repeatable deal per stage", () => {
    const seeds = new Set(TILE_RUMMY_LEAGUE.map((stage) => stage.seed));
    expect(seeds.size).toBe(TILE_RUMMY_LEAGUE_COUNT);
    for (const stage of TILE_RUMMY_LEAGUE) {
      const a = createTileRummy({ seed: stage.seed, opponents: stage.opponents, variant: stage.variant });
      const b = createTileRummy({ seed: stage.seed, opponents: stage.opponents, variant: stage.variant });
      expect(a.hands).toEqual(b.hands);
      expect(a.hands.length).toBe(stage.opponents + 1);
      if (stage.variant.poolLimit !== undefined) expect(a.pool.length).toBeLessThanOrEqual(stage.variant.poolLimit);
    }
  });

  it("clears a race stage only inside its turn limit", () => {
    const race = TILE_RUMMY_LEAGUE[15];
    const limit = race.turnLimit ?? 0;
    const seats = race.opponents + 1;
    expect(leagueCleared(race, "w", limit * seats, seats)).toBe(true);
    expect(leagueCleared(race, "w", limit * seats + 1, seats)).toBe(false);
    expect(leagueCleared(race, "l", 2, seats)).toBe(false);
    expect(leagueCleared(TILE_RUMMY_LEAGUE[0], "w", 999, 2)).toBe(true);
    expect(ownTurns(5, 2)).toBe(3);
  });

  it("rejects an index outside the league", () => {
    expect(leagueStage(-1)).toBeNull();
    expect(leagueStage(30)).toBeNull();
    expect(leagueStage(1.5)).toBeNull();
    expect(leagueStage(0)).toBe(TILE_RUMMY_LEAGUE[0]);
  });
});
