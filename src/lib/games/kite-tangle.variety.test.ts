// The proofs in kite-tangle.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./kite-tangle", async (importOriginal) => {
  const m = await importOriginal<typeof import("./kite-tangle")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.SKIES.length, 11);
  return { ...m, SKIES: m.SKIES.map((_, i) => m.buildSky(i, vs[i])) };
});

await import("./kite-tangle.test");
