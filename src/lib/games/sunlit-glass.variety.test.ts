// The checks in sunlit-glass.test.ts, run again on a different random board per stage (stage-variety).
import { vi } from "vitest";

const V = 7919;
vi.mock("./sunlit-glass", async (importOriginal) => {
  const m = await importOriginal<typeof import("./sunlit-glass")>();
  return { ...m, makeWindow: (i: number, v = 0) => m.makeWindow(i, v || V) };
});

await import("./sunlit-glass.test");
