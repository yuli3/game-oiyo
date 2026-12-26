// The checks in rampart-keeper.test.ts (autopilot included), run again on one checked replay variant per stage
// (RAMPART_VARIANTS, cycling through them), so the bots must hold on those too (stage-variety).
import { vi } from "vitest";

vi.mock("./rampart-keeper", async (importOriginal) => {
  const m = await importOriginal<typeof import("./rampart-keeper")>();
  const pick = (i: number) => { const ok = m.RAMPART_VARIANTS[Math.max(0, Math.min(m.RAMPART_VARIANTS.length - 1, Math.floor(i)))]; return ok[i % ok.length]; };
  return { ...m, buildWave: (i: number, v = 0) => m.buildWave(i, v || pick(i)), createSiege: (i: number, v = 0) => m.createSiege(i, v || pick(i)) };
});

await import("./rampart-keeper.test");
