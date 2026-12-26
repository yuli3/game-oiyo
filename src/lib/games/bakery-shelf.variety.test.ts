// The proofs in bakery-shelf.test.ts, run again on the turned boards a replay can get (stage-variety):
// each stage uses one of its checked variants (cycling through them), so the bots must hold on those too.
import { vi } from "vitest";

vi.mock("./bakery-shelf", async (importOriginal) => {
  const m = await importOriginal<typeof import("./bakery-shelf")>();
  return { ...m, SHELF_STAGES: m.SHELF_STAGES.map((st, i) => { const ok = m.SHELF_VARIANTS[i]; return ok.length ? m.stageVariant(st, ok[i % ok.length]) : st; }) };
});

await import("./bakery-shelf.test");
