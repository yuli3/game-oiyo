// The proofs in kimjang-salt.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./kimjang-salt", async (importOriginal) => {
  const m = await importOriginal<typeof import("./kimjang-salt")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.KIMJANG_STAGES.length, 11);
  return { ...m, KIMJANG_STAGES: m.KIMJANG_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./kimjang-salt.test");
