// The checks in snowflake-cut.test.ts, run again on the fresh papers a replay can get (stage-variety).
import { vi } from "vitest";

vi.mock("./snowflake-cut", async (importOriginal) => {
  const m = await importOriginal<typeof import("./snowflake-cut")>();
  const puzzles = m.PUZZLES.map((_, i) => m.puzzleVariant(i, 7919));
  return { ...m, PUZZLES: puzzles, newFlake: (s: number) => m.newFlake(s, puzzles[s]) };
});

await import("./snowflake-cut.test");
