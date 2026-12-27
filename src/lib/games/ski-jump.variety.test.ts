// The proofs in ski-jump.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./ski-jump", async (importOriginal) => {
  const m = await importOriginal<typeof import("./ski-jump")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.HILLS.length, 11);
  return { ...m, HILLS: m.HILLS.map((_, i) => m.buildHill(i, vs[i])) };
});

await import("./ski-jump.test");
