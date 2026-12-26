// The stage checks in long-short.test.ts, run again on one checked chart variant per stage (LS_VARIANTS, cycling
// through them), so each stage's lesson must still clear it there too (stage-variety).
import { vi } from "vitest";

vi.mock("./long-short", async (importOriginal) => {
  const m = await importOriginal<typeof import("./long-short")>();
  return { ...m, LS_STAGES: m.LS_STAGES.map((s, i) => { const ok = m.LS_VARIANTS[i]; return { ...s, scenario: m.stageScenario(i, ok[i % ok.length]) }; }) };
});

await import("./long-short.test");
