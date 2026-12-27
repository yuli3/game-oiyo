// The checks in first-sunrise.test.ts, run again on the turned levels a replay can get (stage-variety).
import { vi } from "vitest";

vi.mock("./first-sunrise", async (importOriginal) => {
  const m = await importOriginal<typeof import("./first-sunrise")>();
  return { ...m, LEVELS: m.LEVELS.map((_, i) => m.levelVariant(i, 1 + (i % 3))) };
});

await import("./first-sunrise.test");
