// The checks in tidy-nook.test.ts, run again on a different random board per stage (stage-variety).
import { vi } from "vitest";

const V = 7919;
vi.mock("./tidy-nook", async (importOriginal) => {
  const m = await importOriginal<typeof import("./tidy-nook")>();
  return { ...m, buildRoom: (i: number, v = 0) => m.buildRoom(i, v || V) };
});

await import("./tidy-nook.test");
