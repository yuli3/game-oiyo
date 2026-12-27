// The proofs in gondola-queue.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./gondola-queue", async (importOriginal) => {
  const m = await importOriginal<typeof import("./gondola-queue")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.GONDOLA_STAGES.length, 11);
  return { ...m, GONDOLA_STAGES: m.GONDOLA_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./gondola-queue.test");
