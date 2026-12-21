import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
it.each(["rocket-rush", "faultline", "new-york-breaker", "orbit-fleet"])("ships a standalone %s lab build", slug => {
  const html = readFileSync(`public/prototypes/${slug}.html`, "utf8");
  expect(html).toContain("MIT License");
  expect(html).toContain("viewport");
  expect(html).not.toMatch(/<script[^>]+src=|\/Users\//i);
  expect(readFileSync("src/components/games/FlightShowcase.astro","utf8")).toContain(`"${slug}"`);
});
