import { configDefaults, defineConfig } from "vitest/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "node",
    // workers/* are separate Wrangler/Workers-runtime projects with their own
    // vitest.config.ts (@cloudflare/vitest-pool-workers) — run via
    // `npm test --prefix workers/<name>`, not swept up here.
    // contests/** holds standalone contest entries with their own runners
    // (e.g. node:test .cjs files) — not Vitest suites.
    exclude: [...configDefaults.exclude, "workers/**", "contests/**"],
    // Game logic tests replay whole stages with bot players. On a shared CI
    // runner those take 5–70 s, so Vitest's 5 s default failed main 5× on
    // 11-23~24 and new PRs kept repeating it (agents forgot per-test
    // timeouts). 120 s still catches a real hang.
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});
