// The proofs in gumball-volley.test.ts, run again on the turned boards a replay can get (stage-variety):
// each stage uses one of its checked variants (cycling through them), so the bots must hold on those too.
import { vi } from "vitest";

vi.mock("./gumball-volley", async (importOriginal) => {
  const m = await importOriginal<typeof import("./gumball-volley")>();
  return { ...m, VOLLEY_STAGES: m.VOLLEY_STAGES.map((st, i) => { const ok = m.VOLLEY_VARIANTS[i]; return ok.length ? m.stageVariant(st, ok[i % ok.length]) : st; }) };
});

await import("./gumball-volley.test");
