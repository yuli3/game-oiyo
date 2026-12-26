// The proofs in bead-parade.test.ts, run again on the turned boards a replay can get (stage-variety):
// each stage uses one of its checked variants (cycling through them), so the bots must hold on those too.
import { vi } from "vitest";

vi.mock("./bead-parade", async (importOriginal) => {
  const m = await importOriginal<typeof import("./bead-parade")>();
  return { ...m, BEAD_STAGES: m.BEAD_STAGES.map((st, i) => { const ok = m.BEAD_VARIANTS[i]; return ok.length ? m.stageVariant(st, ok[i % ok.length]) : st; }) };
});

await import("./bead-parade.test");
