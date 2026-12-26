// The proofs in bubble-garden.test.ts, run again on freshly rolled gardens (stage-variety):
// every play rolls a new garden per level, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./bubble-garden", async (importOriginal) => {
  const m = await importOriginal<typeof import("./bubble-garden")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.LEVEL_COUNT, 11);
  return {
    ...m,
    buildLevel: (index: number) => m.buildLevel(index, vs[index] ?? 1),
    newGame: (index: number, seed?: number) => m.newGame(index, seed, vs[index] ?? 1),
  };
});

await import("./bubble-garden.test");
