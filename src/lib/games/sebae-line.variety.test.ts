// The proofs in sebae-line.test.ts, run again on freshly rolled puzzles (stage-variety):
// every play rolls a new line-up per stage, so it must still have one answer and fit the curve.
import { vi } from "vitest";

vi.mock("./sebae-line", async (importOriginal) => {
  const m = await importOriginal<typeof import("./sebae-line")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.STAGE_COUNT, 11);
  const cache = new Map<number, ReturnType<typeof m.buildPuzzle>>();
  const puzzle = (index: number) => {
    let p = cache.get(index);
    if (!p) {
      p = m.buildPuzzle(index, vs[index] ?? 1);
      cache.set(index, p);
    }
    return p;
  };
  return { ...m, puzzle };
});

await import("./sebae-line.test");
