// The proofs in parry-duel.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./parry-duel", async (importOriginal) => {
  const m = await importOriginal<typeof import("./parry-duel")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.PARRY_STAGES.length, 11);
  return { ...m, PARRY_STAGES: m.PARRY_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./parry-duel.test");
