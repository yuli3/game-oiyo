// The proofs in daljip-fire.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./daljip-fire", async (importOriginal) => {
  const m = await importOriginal<typeof import("./daljip-fire")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.DALJIP_STAGES.length, 11);
  return { ...m, DALJIP_STAGES: m.DALJIP_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./daljip-fire.test");
