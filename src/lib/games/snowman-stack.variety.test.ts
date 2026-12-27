// The checks in snowman-stack.test.ts (autopilot included), run again on one checked replay variant per stage
// (SNOWMAN_VARIANTS, cycling through them), so the bots must hold on those too (stage-variety).
import { vi } from "vitest";

vi.mock("./snowman-stack", async (importOriginal) => {
  const m = await importOriginal<typeof import("./snowman-stack")>();
  const pick = (i: number) => { const ok = m.SNOWMAN_VARIANTS[Math.max(0, Math.min(m.SNOWMAN_VARIANTS.length - 1, Math.floor(i)))]; return ok[i % ok.length]; };
  return { ...m, buildStage: (i: number, v = 0) => m.buildStage(i, v || pick(i)), createGame: (i: number, v = 0) => m.createGame(i, v || pick(i)) };
});

await import("./snowman-stack.test");
