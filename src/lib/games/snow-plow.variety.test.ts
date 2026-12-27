// The proofs in snow-plow.test.ts, run again on the turned yards a replay can get (stage-variety).
import { vi } from "vitest";

vi.mock("./snow-plow", async (importOriginal) => {
  const m = await importOriginal<typeof import("./snow-plow")>();
  const v = (i: number) => 1 + (i % 3);
  return { ...m, PUZZLES: m.PUZZLES.map((_, i) => m.puzzleVariant(i, v(i))), ANSWERS: m.ANSWERS.map((_, i) => m.answerVariant(i, v(i))) };
});

await import("./snow-plow.test");
