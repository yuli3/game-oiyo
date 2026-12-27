// The proofs in scarf-knit.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./scarf-knit", async (importOriginal) => {
  const m = await importOriginal<typeof import("./scarf-knit")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.SCARF_STAGES.length, 11);
  return { ...m, SCARF_STAGES: m.SCARF_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./scarf-knit.test");
