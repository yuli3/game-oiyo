// The proofs in boba-pins.test.ts, run again on the turned boards a replay can get (stage-variety):
// each stage uses one of its checked variants (cycling through them), so the bots must hold on those too.
import { vi } from "vitest";

vi.mock("./boba-pins", async (importOriginal) => {
  const m = await importOriginal<typeof import("./boba-pins")>();
  return { ...m, BOBA_STAGES: m.BOBA_STAGES.map((st, i) => { const ok = m.BOBA_VARIANTS[i]; return ok.length ? m.stageVariant(st, ok[i % ok.length]) : st; }) };
});

await import("./boba-pins.test");
