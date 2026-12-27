// The proofs in toy-box-brawl.test.ts, run again on freshly rolled shelves (stage-variety):
// every play rolls a new shop and rival line per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./toy-box-brawl", async (importOriginal) => {
  const m = await importOriginal<typeof import("./toy-box-brawl")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.TOY_STAGES.length, 11);
  return { ...m, TOY_STAGES: m.TOY_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./toy-box-brawl.test");
