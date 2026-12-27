// The proofs in spider-cards.test.ts, run again on the reversed deals a replay can get (stage-variety).
import { vi } from "vitest";

vi.mock("./spider-cards", async (importOriginal) => {
  const m = await importOriginal<typeof import("./spider-cards")>();
  return { ...m, dealFor: (index: number) => (m.REVERSIBLE_DEALS.includes(index) ? m.dealVariant(m.dealFor(index), 1) : m.dealFor(index)) };
});

await import("./spider-cards.test");
