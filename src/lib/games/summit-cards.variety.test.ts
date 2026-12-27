// The proofs in summit-cards.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./summit-cards", async (importOriginal) => {
  const m = await importOriginal<typeof import("./summit-cards")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.SUMMIT_STAGES.length, 11);
  return { ...m, SUMMIT_STAGES: m.SUMMIT_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./summit-cards.test");
