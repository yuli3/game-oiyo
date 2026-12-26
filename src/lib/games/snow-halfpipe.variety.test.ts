// The checks in snow-halfpipe.test.ts, run again on one checked replay variant per stage (PIPE_VARIANTS, cycling through
// them), so the pilots must hold on those too (stage-variety).
import { vi } from "vitest";

vi.mock("./snow-halfpipe", async (importOriginal) => {
  const m = await importOriginal<typeof import("./snow-halfpipe")>();
  return { ...m, PIPES: m.PIPES.map((_, i) => { const ok = m.PIPE_VARIANTS[i]; return m.buildPipe(i, ok[i % ok.length]); }) };
});

await import("./snow-halfpipe.test");
