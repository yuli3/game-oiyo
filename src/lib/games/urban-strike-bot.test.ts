import { describe, expect, it } from "vitest";
import { makeUrbanCore } from "./urban-strike-wasm-test-helper";
import { readUrbanHud } from "../../components/games/urban-strike/core";

// The bot gets the same read-only positions as the renderer and sends ordinary controls.
// It never edits memory, health, scores, ammo or the clock.
async function play(stage: number, seed: number, aimed: boolean) {
  const core = await makeUrbanCore(); core.stage_open(stage, seed);
  let rng = seed;
  const random = () => { rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0; return rng / 2 ** 32; };
  for (let frame = 0; frame < 60 * 121; frame++) {
    const h = readUrbanHud(core); if (h[12]) break;
    if (aimed) {
      const bots = new Float32Array(core.memory.buffer, core.bots_ptr(), 30);
      const candidates = Array.from({ length: 6 }, (_, i) => i).filter((i) => bots[i * 5 + 3] > 0 && bots[i * 5 + 4] <= h[0] && core.visible(i));
      candidates.sort((a, b) => Math.hypot(bots[a * 5] - h[14], bots[a * 5 + 2] - h[16]) - Math.hypot(bots[b * 5] - h[14], bots[b * 5 + 2] - h[16]));
      const i = candidates[0];
      let yaw = h[17], pitch = h[18];
      if (i !== undefined) {
        const dx = bots[i * 5] - h[14], dz = bots[i * 5 + 2] - h[16], distance = Math.hypot(dx, dz);
        yaw = Math.atan2(dx, dz) * 180 / Math.PI; pitch = Math.atan2(1.2 - h[15], distance) * 180 / Math.PI;
        const turn = ((yaw - h[17] + 540) % 360) - 180; core.look(turn, pitch - h[18]);
      }
      const yr = yaw * Math.PI / 180, length = Math.max(1, Math.hypot(h[14], h[16]));
      const dx = -h[14] / length, dz = -h[16] / length;
      core.controls(dx * Math.cos(yr) - dz * Math.sin(yr), dx * Math.sin(yr) + dz * Math.cos(yr), 1, 1, 0, 0, 0);
      if (h[3] < 1 && h[4] < 1) core.swap((h[20] + 1) % 3);
    } else {
      if (frame % 60 === 0) { core.look(random() * 150 - 75, random() * 50 - 25); core.controls(random() * 2 - 1, random() * 2 - 1, +(random() > .2), +(random() > .5), 0, 0, 0); }
    }
    core.tick(1 / 60);
  }
  return Array.from(readUrbanHud(core));
}

describe("Urban Strike bot play on the shipped WASM", () => {
  it("clears all twenty operations with ordinary movement, aiming, firing and reloading", async () => {
    for (let stage = 0; stage < 20; stage++) {
      const h = await play(stage, 100 + stage, true);
      expect(h[12], `operation ${stage + 1}: ${h[5]}:${h[6]}, kills ${h[8]}, deaths ${h[9]}`).toBe(1);
      expect(h[8], `operation ${stage + 1}`).toBeGreaterThan(0);
      expect(h[13]).toBeGreaterThanOrEqual(1);
    }
  });
  it("random movement and shooting can lose", async () => {
    const runs = await Promise.all([2, 17, 91, 505].map((seed) => play(19, seed, false)));
    expect(runs.some((h) => h[12] === 2)).toBe(true);
  });
});
