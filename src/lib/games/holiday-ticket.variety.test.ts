// The proofs in holiday-ticket.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./holiday-ticket", async (importOriginal) => {
  const m = await importOriginal<typeof import("./holiday-ticket")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.TICKET_STAGES.length, 11);
  return { ...m, TICKET_STAGES: m.TICKET_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./holiday-ticket.test");
