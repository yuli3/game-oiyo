// Shared by the bot tests: the autopilot flies a dive to the end and reports how it went.
import { readFileSync } from 'node:fs';
import { instantiateSim, S, type DeepSim } from './sim';

let sim: DeepSim | null = null;
export async function getSim() { return (sim ??= await instantiateSim(readFileSync('public/games/deep-probe/sim.wasm'))); }

/** Seeds the bot tries, in order. */
export const SEEDS = [1, 2, 3, 4, 5, 6].map((s) => s * 7777 + 13);

export async function fly(index: number, seed: number) {
  const s = await getSim();
  s.start(index, seed);
  let phase = 0, n = 0;
  while (phase === 0 && n < 60 * 600) { phase = s.auto(60); n += 60; }
  return { won: phase === 1, phase, seconds: s.state[S.time], hull: s.state[S.hull], battery: s.state[S.battery] };
}

/** How many of the seeds the autopilot clears, stopping once `enough` have been cleared. */
export async function clears(index: number, enough = SEEDS.length) {
  let won = 0;
  for (const seed of SEEDS) { if ((await fly(index, seed)).won) won += 1; if (won >= enough) break; }
  return won;
}
