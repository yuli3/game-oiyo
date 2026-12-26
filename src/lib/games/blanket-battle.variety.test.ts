// The proofs in blanket-battle.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./blanket-battle", async (importOriginal) => {
  const m = await importOriginal<typeof import("./blanket-battle")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.BLANKET_STAGES.length, 11);
  return { ...m, BLANKET_STAGES: m.BLANKET_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./blanket-battle.test");
