// The proofs in summon-guard.test.ts, run again on freshly rolled defenses (stage-variety):
// every play rolls new waves per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./summon-guard", async (importOriginal) => {
  const m = await importOriginal<typeof import("./summon-guard")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.GUARD_STAGES.length, 11);
  return { ...m, GUARD_STAGES: m.GUARD_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./summon-guard.test");
