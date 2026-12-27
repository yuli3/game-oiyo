// The proofs in sunny-pots.test.ts, run again on the turned boards a replay can get (stage-variety):
// each stage uses one of its checked variants (cycling through them), so the bots must hold on those too.
import { vi } from "vitest";

vi.mock("./sunny-pots", async (importOriginal) => {
  const m = await importOriginal<typeof import("./sunny-pots")>();
  return { ...m, POTS_STAGES: m.POTS_STAGES.map((st, i) => { const ok = m.POTS_VARIANTS[i]; return ok.length ? m.stageVariant(st, ok[i % ok.length]) : st; }) };
});

await import("./sunny-pots.test");
