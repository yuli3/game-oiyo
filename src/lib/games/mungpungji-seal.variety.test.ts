// The proofs in mungpungji-seal.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./mungpungji-seal", async (importOriginal) => {
  const m = await importOriginal<typeof import("./mungpungji-seal")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.MUNG_STAGES.length, 11);
  return { ...m, MUNG_STAGES: m.MUNG_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./mungpungji-seal.test");
