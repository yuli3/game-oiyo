// The proofs in sheep-herd.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./sheep-herd", async (importOriginal) => {
  const m = await importOriginal<typeof import("./sheep-herd")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.LAYOUTS.length, 11);
  return { ...m, LAYOUTS: m.LAYOUTS.map((_, i) => m.buildLayout(i, vs[i])) };
});

await import("./sheep-herd.test");
