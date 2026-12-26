// The checks in typing-defense.test.ts, run again on a different word drop per wave (stage-variety).
import { vi } from "vitest";
import { mixSeed } from "./stage-variety";

vi.mock("./typing-defense", async (importOriginal) => {
  const m = await importOriginal<typeof import("./typing-defense")>();
  return { ...m, createWave: (w: number, l: Parameters<typeof m.createWave>[1], seed?: number) => m.createWave(w, l, seed ?? mixSeed(w * 7919 + 17, 7919)) };
});

await import("./typing-defense.test");
