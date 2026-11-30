/**
 * Checks every tile rummy league deal (npx tsx scripts/check-tile-rummy-league.ts):
 * the strongest AI (level 3) playing your seat must clear it, inside the turn limit when there is one,
 * and from stage 6 the weakest AI (level 1) playing your seat must not. Prints one line per stage.
 */
import { applyRummy, createTileRummy, humanOutcome } from "../src/lib/games/tile-rummy";
import { chooseRummyAction } from "../src/lib/games/ai/rummy";
import type { AiLevel } from "../src/lib/games/ai/types";
import { TILE_RUMMY_LEAGUE, leagueCleared } from "../src/lib/games/tile-rummy-league";

let bad = 0;
TILE_RUMMY_LEAGUE.forEach((stage, index) => {
  const play = (me: AiLevel) => {
    let state = createTileRummy({ seed: stage.seed, opponents: stage.opponents, mode: "match", variant: stage.variant });
    for (let guard = 0; state.status === "playing" && guard < 3000; guard++) {
      const next = applyRummy(state, chooseRummyAction(state, state.turn === 0 ? me : stage.level));
      if (!next) break;
      state = next;
    }
    return { cleared: leagueCleared(stage, humanOutcome(state), state.turnCount, state.seats), turns: Math.ceil(state.turnCount / state.seats) };
  };
  const strong = play(3);
  const weak = play(1);
  const ok = strong.cleared && (index < 5 || !weak.cleared);
  if (!ok) bad++;
  console.log(`${ok ? "ok " : "BAD"} ${String(index + 1).padStart(2)} ${stage.name.padEnd(14)} strong ${strong.cleared ? "clears" : "fails"} in ${strong.turns}${stage.turnLimit ? `/${stage.turnLimit}` : ""} · weak ${weak.cleared ? "clears" : "fails"}`);
});
if (bad) { console.error(`${bad} stage(s) failed the check`); process.exitCode = 1; }
