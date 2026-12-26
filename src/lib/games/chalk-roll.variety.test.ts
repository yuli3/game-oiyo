// The proofs in chalk-roll.test.ts, run again on the turned boards a replay can get (stage-variety):
// each stage uses one of its checked variants (cycling through them), so the bots must hold on those too.
import { vi } from "vitest";

vi.mock("./chalk-roll", async (importOriginal) => {
  const m = await importOriginal<typeof import("./chalk-roll")>();
  return { ...m, CHALK_STAGES: m.CHALK_STAGES.map((st, i) => { const ok = m.CHALK_VARIANTS[i]; return ok.length ? m.stageVariant(st, ok[i % ok.length]) : st; }) };
});

await import("./chalk-roll.test");
