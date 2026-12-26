// The proofs in pin-roll.test.ts, run again on the turned boards a replay can get (stage-variety):
// each stage uses one of its checked variants (cycling through them), so the bots must hold on those too.
import { vi } from "vitest";

vi.mock("./pin-roll", async (importOriginal) => {
  const m = await importOriginal<typeof import("./pin-roll")>();
  return { ...m, PIN_STAGES: m.PIN_STAGES.map((st, i) => { const ok = m.PIN_VARIANTS[i]; return ok.length ? m.stageVariant(st, ok[i % ok.length]) : st; }) };
});

await import("./pin-roll.test");
