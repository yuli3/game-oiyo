// The checks in ipchun-brush.test.ts, run again with each stage's stroke round started elsewhere (stage-variety).
import { vi } from "vitest";

vi.mock("./ipchun-brush", async (importOriginal) => {
  const m = await importOriginal<typeof import("./ipchun-brush")>();
  return { ...m, IPCHUN_STAGES: m.IPCHUN_STAGES.map((_, i) => m.buildStage(i, 1 + (i % 6))) };
});

await import("./ipchun-brush.test");
