// The checks in saealsim-roll.test.ts, run again on one checked replay variant per stage (SAEALSIM_VARIANTS, cycling through
// them), so the pilots must hold on those too (stage-variety).
import { vi } from "vitest";

vi.mock("./saealsim-roll", async (importOriginal) => {
  const m = await importOriginal<typeof import("./saealsim-roll")>();
  return { ...m, SAEALSIM_STAGES: m.SAEALSIM_STAGES.map((_, i) => { const ok = m.SAEALSIM_VARIANTS[i]; return m.buildStage(i, ok[i % ok.length]); }) };
});

await import("./saealsim-roll.test");
