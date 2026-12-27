// The checks in mirror-lanterns.test.ts, run again on the turned levels a replay can get (stage-variety).
import { vi } from "vitest";

vi.mock("./mirror-lanterns", async (importOriginal) => {
  const m = await importOriginal<typeof import("./mirror-lanterns")>();
  return { ...m, LEVELS: m.LEVELS.map((_, i) => m.levelVariant(i, 1 + (i % 3))) };
});

await import("./mirror-lanterns.test");
