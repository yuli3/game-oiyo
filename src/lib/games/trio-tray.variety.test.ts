// The proofs in trio-tray.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./trio-tray", async (importOriginal) => {
  const m = await importOriginal<typeof import("./trio-tray")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.TRAY_STAGES.length, 11);
  return { ...m, TRAY_STAGES: m.TRAY_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./trio-tray.test");
