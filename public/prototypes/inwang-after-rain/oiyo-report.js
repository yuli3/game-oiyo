// Tells the game.oiyo.net page around this iframe how a run ended (records, XP).
// Reads the same window.__game.state() hook the play-check bots use, so game code stays untouched.
import { phaseReporter } from "../oiyo-result-bridge.js";

const report = phaseReporter("inwang-after-rain", { complete: "w", over: "l" });
setInterval(() => {
  const state = window.__game?.state?.();
  if (state) report(state.status, state.score);
}, 500);
