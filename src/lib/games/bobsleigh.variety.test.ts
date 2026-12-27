// The proofs in bobsleigh.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./bobsleigh", async (importOriginal) => {
  const m = await importOriginal<typeof import("./bobsleigh")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.BOB_TRACKS.length, 11);
  return { ...m, BOB_TRACKS: m.BOB_TRACKS.map((_, i) => m.buildTrack(i, vs[i])) };
});

await import("./bobsleigh.test");
