import { defineConfig, mergeConfig } from "vitest/config";
import baseConfig from "./vitest.config.ts";
import { BOT_PROOF_FILES } from "./src/lib/games/bot-coverage.ts";

// `npm run test:bots` (CI job "Bot clear"): the stage-clear bot proofs only.
// See the convention at the top of src/lib/games/bot-coverage.ts.
export default mergeConfig(
  baseConfig,
  defineConfig({
    test: {
      include: [
        "src/**/*-bot.test.ts",
        ...Object.values(BOT_PROOF_FILES).map((proof) => proof.file),
        "src/lib/games/bot-coverage.test.ts",
      ],
    },
  }),
);
