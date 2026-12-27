// The proofs in stage-campaigns.test.ts, run again on freshly rolled arrow-walk and number-trail boards
// (stage-variety): every stage opens with a new board, so each must still solve.
import { vi } from "vitest";

vi.mock("./arrow-walk", async (importOriginal) => {
  const m = await importOriginal<typeof import("./arrow-walk")>();
  return { ...m, walkStage: (i: number) => m.walkStage(i, 7919) };
});
vi.mock("./number-trail", async (importOriginal) => {
  const m = await importOriginal<typeof import("./number-trail")>();
  return { ...m, trailStage: (i: number) => m.trailStage(i, 7919) };
});

await import("./stage-campaigns.test");
