// The proofs in jelly-gates.test.ts, run again on the turned boards a replay can get (stage-variety):
// each stage uses one of its checked variants (cycling through them), so the bots must hold on those too.
import { vi } from "vitest";

vi.mock("./jelly-gates", async (importOriginal) => {
  const m = await importOriginal<typeof import("./jelly-gates")>();
  return { ...m, JELLY_STAGES: m.JELLY_STAGES.map((st, i) => { const ok = m.JELLY_VARIANTS[i]; return ok.length ? m.stageVariant(st, ok[i % ok.length]) : st; }) };
});

await import("./jelly-gates.test");
