// The proofs in snow-tracks.test.ts, run again on the turned woods a replay can get (stage-variety).
import { vi } from "vitest";

vi.mock("./snow-tracks", async (importOriginal) => {
  const m = await importOriginal<typeof import("./snow-tracks")>();
  const puzzles = m.PUZZLES.map((_, i) => m.puzzleVariant(i, 1 + (i % 3)));
  return { ...m, PUZZLES: puzzles, newBoard: (stage: number) => m.newBoard(stage, puzzles[stage]) };
});

await import("./snow-tracks.test");
