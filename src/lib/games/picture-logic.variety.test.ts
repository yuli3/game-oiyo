// The proofs in picture-logic.test.ts, run again on the mirrored pictures a replay can get (stage-variety).
import { vi } from "vitest";

vi.mock("./picture-logic", async (importOriginal) => {
  const m = await importOriginal<typeof import("./picture-logic")>();
  return { ...m, PICTURES: m.PICTURES.map((p) => m.pictureVariant(p, 1)) };
});

await import("./picture-logic.test");
