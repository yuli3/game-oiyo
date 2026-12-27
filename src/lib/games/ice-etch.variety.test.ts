// The checks in ice-etch.test.ts, run again on the turned levels a replay can get (stage-variety).
import { vi } from "vitest";

vi.mock("./ice-etch", async (importOriginal) => {
  const m = await importOriginal<typeof import("./ice-etch")>();
  return { ...m, LEVELS: m.LEVELS.map((_, i) => m.levelVariant(i, 1 + (i % 3))) };
});

await import("./ice-etch.test");
