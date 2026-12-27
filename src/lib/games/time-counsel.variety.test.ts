// The checks in time-counsel.test.ts, run again on a different random board per stage (stage-variety).
import { vi } from "vitest";

const V = 7919;
vi.mock("./time-counsel", async (importOriginal) => {
  const m = await importOriginal<typeof import("./time-counsel")>();
  return { ...m, makeTrial: (i: number, v = 0) => m.makeTrial(i, v || V), newRun: (i: number, v = 0) => m.newRun(i, v || V) };
});

await import("./time-counsel.test");
