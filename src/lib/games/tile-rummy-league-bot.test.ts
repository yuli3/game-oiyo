import { describe, expect, it } from "vitest";

import { chooseRummyAction } from "./ai/rummy";
import { applyRummy, createTileRummy, humanOutcome, type RummyAction, type RummyState } from "./tile-rummy";
import { TILE_RUMMY_DEALS_PER_STAGE, TILE_RUMMY_LEAGUE, leagueCleared, leagueDeal, type LeagueStage } from "./tile-rummy-league";

type Player = (state: RummyState) => RummyAction;

/** Plays a league stage out with the player in seat 0 and the stage's rivals in the other seats. */
function playStage(stage: LeagueStage, player: Player): boolean {
  let state = createTileRummy({ seed: stage.seed, opponents: stage.opponents, variant: stage.variant });
  for (let step = 0; step < 2000 && state.status === "playing"; step += 1) {
    const action = state.turn === 0 ? player(state) : chooseRummyAction(state, stage.level);
    const next = applyRummy(state, action) ?? applyRummy(state, { type: "draw" });
    if (!next) break;
    state = next;
  }
  return leagueCleared(stage, humanOutcome(state), state.turnCount, state.seats);
}

describe("tile rummy league is beatable, and asks something of the player", () => {
  it("a master-level bot clears all 30 stages, inside each turn limit", () => {
    const cleared = TILE_RUMMY_LEAGUE.filter((stage) => playStage(stage, (state) => chooseRummyAction(state, 3)));
    expect(cleared).toHaveLength(30);
  }, 60_000);

  it("a careless player who skips half their plays loses most stages", () => {
    let seed = 3;
    const random = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const careless: Player = (state) => (random() < 0.5 ? chooseRummyAction(state, 1) : { type: "draw" });
    const cleared = TILE_RUMMY_LEAGUE.filter((stage) => playStage(stage, careless)).length;
    expect(cleared).toBeLessThan(TILE_RUMMY_LEAGUE.length / 2);
  }, 60_000);
});

describe("tile rummy league alternate deals", () => {
  it("every alternate deal passes the same check: master clears it, and from stage 6 a careless player mostly loses", () => {
    let seed = 7;
    const random = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const careless: Player = (state) => (random() < 0.5 ? chooseRummyAction(state, 1) : { type: "draw" });
    let carelessWins = 0;
    let deals = 0;
    for (let index = 0; index < TILE_RUMMY_LEAGUE.length; index += 1) {
      const seeds = new Set<number>();
      for (let v = 1; v < TILE_RUMMY_DEALS_PER_STAGE; v += 1) {
        const stage = leagueDeal(index, v);
        expect(stage).not.toBeNull();
        if (!stage) continue;
        seeds.add(stage.seed);
        expect(stage.seed).not.toBe(TILE_RUMMY_LEAGUE[index].seed);
        expect(playStage(stage, (state) => chooseRummyAction(state, 3)), `stage ${index + 1} deal ${v}`).toBe(true);
        if (playStage(stage, careless)) carelessWins += 1;
        deals += 1;
      }
      expect(seeds.size).toBe(TILE_RUMMY_DEALS_PER_STAGE - 1);
    }
    expect(carelessWins).toBeLessThan(deals / 2);
  }, 300_000);
});
