// The checks in ice-penguin.test.ts, run again on the turned levels a replay can get (stage-variety).
import { vi } from "vitest";

vi.mock("./ice-penguin", async (importOriginal) => {
  const m = await importOriginal<typeof import("./ice-penguin")>();
  return { ...m, LEVELS: m.LEVELS.map((_, i) => m.levelVariant(i, 1 + (i % 3))) };
});

await import("./ice-penguin.test");
