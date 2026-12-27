// The proofs in charye-table.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./charye-table", async (importOriginal) => {
  const m = await importOriginal<typeof import("./charye-table")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.CHARYE_STAGES.length, 11);
  return { ...m, CHARYE_STAGES: m.CHARYE_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./charye-table.test");
