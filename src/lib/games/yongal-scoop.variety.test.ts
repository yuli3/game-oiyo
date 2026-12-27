// The checks in yongal-scoop.test.ts, run again on one checked replay variant per stage (YONGAL_VARIANTS, cycling through
// them), so the pilots must hold on those too (stage-variety).
import { vi } from "vitest";

vi.mock("./yongal-scoop", async (importOriginal) => {
  const m = await importOriginal<typeof import("./yongal-scoop")>();
  return { ...m, YONGAL_STAGES: m.YONGAL_STAGES.map((_, i) => { const ok = m.YONGAL_VARIANTS[i]; return m.buildStage(i, ok[i % ok.length]); }) };
});

await import("./yongal-scoop.test");
