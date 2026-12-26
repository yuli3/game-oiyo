// The proofs in bokjori-run.test.ts, run again on freshly rolled levels (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./bokjori-run", async (importOriginal) => {
  const m = await importOriginal<typeof import("./bokjori-run")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.STAGE_COUNT, 11);
  const cache = new Map<number, ReturnType<typeof m.buildLevel>>();
  const levelFor = (stage: number) => {
    let l = cache.get(stage);
    if (!l) {
      l = m.buildLevel(stage, vs[stage] ?? 1);
      cache.set(stage, l);
    }
    return l;
  };
  return { ...m, levelFor };
});

await import("./bokjori-run.test");
