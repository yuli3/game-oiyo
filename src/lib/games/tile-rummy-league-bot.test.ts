import { describe, expect, it } from "vitest";

import { chooseRummyAction } from "./ai/rummy";
import { applyRummy, createTileRummy, humanOutcome, type RummyAction, type RummyState } from "./tile-rummy";
import { TILE_RUMMY_LEAGUE, leagueCleared, type LeagueStage } from "./tile-rummy-league";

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
