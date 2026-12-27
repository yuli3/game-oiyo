// The proofs in ondol-flue.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./ondol-flue", async (importOriginal) => {
  const m = await importOriginal<typeof import("./ondol-flue")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.PUZZLES.length, 11);
  return { ...m, PUZZLES: m.PUZZLES.map((_, i) => m.buildPuzzle(i, vs[i])) };
});

await import("./ondol-flue.test");
