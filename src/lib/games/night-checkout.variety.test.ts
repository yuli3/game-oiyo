// The proofs in night-checkout.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./night-checkout", async (importOriginal) => {
  const m = await importOriginal<typeof import("./night-checkout")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.CHECKOUT_STAGES.length, 11);
  return { ...m, CHECKOUT_STAGES: m.CHECKOUT_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./night-checkout.test");
