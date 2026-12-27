// The proofs in wish-lanterns.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./wish-lanterns", async (importOriginal) => {
  const m = await importOriginal<typeof import("./wish-lanterns")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.LEVELS.length, 11);
  return { ...m, LEVELS: m.LEVELS.map((_, i) => m.buildLevel(i, vs[i])) };
});

await import("./wish-lanterns.test");
