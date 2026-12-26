// The checks in jachigi.test.ts, run again on freshly rolled stages a replay can get (stage-variety).
import { vi } from "vitest";

vi.mock("./jachigi", async (importOriginal) => {
  const m = await importOriginal<typeof import("./jachigi")>();
  const levels = m.LEVELS.map((_, i) => m.buildLevel(i, 7919 + i));
  return { ...m, LEVELS: levels, newJachigi: (s: number, l = levels[s]) => m.newJachigi(s, l) };
});

await import("./jachigi.test");
