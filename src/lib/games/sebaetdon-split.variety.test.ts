// The proofs in sebaetdon-split.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./sebaetdon-split", async (importOriginal) => {
  const m = await importOriginal<typeof import("./sebaetdon-split")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.PUZZLES.length, 11);
  return { ...m, PUZZLES: m.PUZZLES.map((_, i) => m.buildPuzzle(i, vs[i])) };
});

await import("./sebaetdon-split.test");
