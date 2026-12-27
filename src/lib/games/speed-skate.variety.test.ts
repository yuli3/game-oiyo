// The checks in speed-skate.test.ts, run again on one checked replay variant per stage (SKATE_VARIANTS, cycling through
// them), so the pilots must hold on those too (stage-variety).
import { vi } from "vitest";

vi.mock("./speed-skate", async (importOriginal) => {
  const m = await importOriginal<typeof import("./speed-skate")>();
  return { ...m, RACES: m.RACES.map((_, i) => { const ok = m.SKATE_VARIANTS[i]; return m.buildRace(i, ok[i % ok.length]); }) };
});

await import("./speed-skate.test");
