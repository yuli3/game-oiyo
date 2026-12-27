// The checks in omission-detective.test.ts, run again on a different random board per stage (stage-variety).
import { vi } from "vitest";

const V = 7919;
vi.mock("./omission-detective", async (importOriginal) => {
  const m = await importOriginal<typeof import("./omission-detective")>();
  return { ...m, makeCase: (i: number, v = 0) => m.makeCase(i, v || V) };
});

await import("./omission-detective.test");
