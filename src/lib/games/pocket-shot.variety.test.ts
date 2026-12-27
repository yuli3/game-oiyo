// The proofs in pocket-shot.test.ts, run again on the turned boards a replay can get (stage-variety):
// each stage uses one of its checked variants (cycling through them), so the bots must hold on those too.
import { vi } from "vitest";

vi.mock("./pocket-shot", async (importOriginal) => {
  const m = await importOriginal<typeof import("./pocket-shot")>();
  return { ...m, POOL_STAGES: m.POOL_STAGES.map((st, i) => { const ok = m.POOL_VARIANTS[i]; return ok.length ? m.stageVariant(st, ok[i % ok.length]) : st; }) };
});

await import("./pocket-shot.test");
