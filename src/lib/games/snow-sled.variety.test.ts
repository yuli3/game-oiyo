// The proofs in snow-sled.test.ts, run again on freshly rolled courses (stage-variety):
// every run rolls a new course, so the autopilot must clear those too.
import { vi } from "vitest";

vi.mock("./snow-sled", async (importOriginal) => {
  const m = await importOriginal<typeof import("./snow-sled")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.COURSES.length, 11);
  return { ...m, COURSES: m.COURSES.map((_, i) => m.buildCourse(i, vs[i])) };
});

await import("./snow-sled.test");
