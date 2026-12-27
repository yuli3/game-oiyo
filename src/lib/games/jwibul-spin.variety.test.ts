// The proofs in jwibul-spin.test.ts, run again on freshly rolled levels (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./jwibul-spin", async (importOriginal) => {
  const m = await importOriginal<typeof import("./jwibul-spin")>();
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

await import("./jwibul-spin.test");
