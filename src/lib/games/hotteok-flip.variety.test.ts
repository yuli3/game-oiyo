// The checks in hotteok-flip.test.ts, run again on freshly rolled stages a replay can get (stage-variety).
import { vi } from "vitest";

vi.mock("./hotteok-flip", async (importOriginal) => {
  const m = await importOriginal<typeof import("./hotteok-flip")>();
  const levels = m.LEVELS.map((_, i) => m.buildLevel(i, 7919 + i));
  return { ...m, LEVELS: levels, newGriddle: (s: number, l = levels[s]) => m.newGriddle(s, l) };
});

await import("./hotteok-flip.test");
