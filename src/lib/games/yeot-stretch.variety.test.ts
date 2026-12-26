// The checks in yeot-stretch.test.ts, run again on one checked replay variant per stage (YEOT_VARIANTS, cycling through
// them), so the pilots must hold on those too (stage-variety).
import { vi } from "vitest";

vi.mock("./yeot-stretch", async (importOriginal) => {
  const m = await importOriginal<typeof import("./yeot-stretch")>();
  return { ...m, YEOT_STAGES: m.YEOT_STAGES.map((_, i) => { const ok = m.YEOT_VARIANTS[i]; return m.buildStage(i, ok[i % ok.length]); }) };
});

await import("./yeot-stretch.test");
