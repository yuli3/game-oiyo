/// <reference lib="webworker" />

import { drawn, freshSeed, kindOf, prove, type Wish } from "../lib/games/swell-rescue/calls";
import type { ScoutReply } from "../lib/games/swell-rescue/scout";
import { loadSim, type SwellSim } from "../lib/games/swell-rescue/sim";

// Looks for the next call of Swell Rescue: draws one, sends the autopilot through it on a copy of the sea of its own,
// and answers with the first that can be done. Half the time it rests, so the game in front keeps its frames and the phone stays cool.
const WORK = 24;
let sim: Promise<SwellSim> | null = null;
let line: Promise<void> = Promise.resolve();
const rest = (ms: number) => new Promise<void>((go) => setTimeout(go, ms));

async function look(key: string, wish: Wish) {
  const sea = await (sim ??= loadSim());
  for (;;) {
    const seed = freshSeed();
    if ("level" in wish && wish.not.includes(kindOf(seed))) continue;
    const trial = prove(sea, drawn(wish, seed));
    let since = performance.now();
    let step = trial.next();
    while (!step.done) {
      const spent = performance.now() - since;
      if (spent > WORK) { await rest(spent); since = performance.now(); }
      step = trial.next();
    }
    if (step.value === null) continue;
    self.postMessage({ key, found: [seed, step.value] } satisfies ScoutReply);
    return;
  }
}

self.onmessage = ({ data }: MessageEvent<{ key: string; wish: Wish }>) => {
  // Failing to load the sea surfaces as an error in the page, which then lives off the reserve.
  line = line.then(() => look(data.key, data.wish)).catch((e: unknown) => { setTimeout(() => { throw e; }); });
};
