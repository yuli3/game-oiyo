// The checks in snowball-fight.test.ts, run again on reshaped hills and forts a replay can get (stage-variety).
import { vi } from "vitest";

vi.mock("./snowball-fight", async (importOriginal) => {
  const m = await importOriginal<typeof import("./snowball-fight")>();
  return { ...m, newField: (s: number, seed: number, two = false, layout = 0) => m.newField(s, seed, two, layout || 7919 + s * 13 + (seed % 5)) };
});

await import("./snowball-fight.test");
