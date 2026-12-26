// The checks in monster-interview.test.ts, run again on a different random board per stage (stage-variety).
import { vi } from "vitest";

const V = 7919;
vi.mock("./monster-interview", async (importOriginal) => {
  const m = await importOriginal<typeof import("./monster-interview")>();
  return { ...m, makeStage: (i: number, v = 0) => m.makeStage(i, v || V), newDesk: (i: number, v = 0) => m.newDesk(i, v || V) };
});

await import("./monster-interview.test");
