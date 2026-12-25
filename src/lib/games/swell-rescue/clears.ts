// Test helper: the autopilot must finish every call of one sea, inside the cold and the clock. One test file per sea,
// so they run side by side.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { instantiateSim, S } from './sim';
import { setUp, stages, starsFor, type SeaId } from './stages';

export function clears(sea: SeaId) {
  describe(`${sea}: the autopilot brings everyone home`, () => {
    for (const stage of stages().filter((s) => s.sea === sea)) {
      it(stage.id, async () => {
        const sim = await instantiateSim(readFileSync('public/games/swell-rescue/sim.wasm'));
        setUp(sim, stage);
        let r = 0;
        for (let t = 0; t < stage.limit + 1 && !r; t += 1) r = sim.auto(60);
        expect(r).toBe(1);
        expect(starsFor(stage, sim.state[S.seconds], sim.state[S.health], sim.state[S.ran])).toBe(3);
      }, 120_000);
    }
  });
}
