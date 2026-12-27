// The proofs in trap-stairs.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so they must hold for those too.
import { vi } from "vitest";

vi.mock("./trap-stairs", async (importOriginal) => {
  const m = await importOriginal<typeof import("./trap-stairs")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.TRAP_STAGES + 2, 11);
  return { ...m, buildLevel: (stage: number) => m.buildLevel(stage, vs[Math.max(0, Math.floor(stage))] ?? 1) };
});

await import("./trap-stairs.test");
