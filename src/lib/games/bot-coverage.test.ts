import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BOT_PROOF_FILES, NO_STAGES } from "./bot-coverage";

const ROOT = process.cwd();
const GAMES_DIR = path.join(ROOT, "src/lib/games");
const AUDIT_SUFFIX = "-sfx.audit.test.ts";

function listFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? listFiles(full) : [full];
  });
}

const barGames = readdirSync(GAMES_DIR)
  .filter((name) => name.endsWith(AUDIT_SUFFIX))
  .map((name) => name.slice(0, -AUDIT_SUFFIX.length))
  .sort();

const botFiles = new Set(
  listFiles(path.join(ROOT, "src"))
    .map((file) => path.basename(file))
    .filter((name) => name.endsWith("-bot.test.ts")),
);

describe("bot clear coverage for indie-bar games", () => {
  it("finds the bar games by their sfx audit files", () => {
    expect(barGames.length).toBeGreaterThan(0);
  });

  it.each(barGames)("%s has a bot proof, a mapped proof file, or a no-stages reason", (slug) => {
    const named = botFiles.has(`${slug}-bot.test.ts`);
    const mapped = slug in BOT_PROOF_FILES;
    const noStages = slug in NO_STAGES;
    expect(
      named || mapped || noStages,
      `Indie-bar game "${slug}" has ${slug}${AUDIT_SUFFIX} but no bot proof. Add src/**/${slug}-bot.test.ts ` +
        `that clears every stage through the game's rule functions and shows random play fails, or map an ` +
        `existing proof in BOT_PROOF_FILES, or give the no-stages reason in NO_STAGES (src/lib/games/bot-coverage.ts).`,
    ).toBe(true);
  });

  it.each(Object.entries(BOT_PROOF_FILES))("mapped proof for %s exists and holds its clear test", (slug, proof) => {
    const file = path.join(ROOT, proof.file);
    expect(existsSync(file), `BOT_PROOF_FILES["${slug}"].file does not exist: ${proof.file}`).toBe(true);
    expect(proof.file.endsWith(".test.ts"), `BOT_PROOF_FILES["${slug}"].file is not a test file`).toBe(true);
    expect(readFileSync(file, "utf8"), `${proof.file} has no test titled "${proof.test}"`).toContain(proof.test);
    expect(proof.reason.trim(), `BOT_PROOF_FILES["${slug}"] needs a reason`).not.toBe("");
  });

  it("lists only bar games, each in one place, with a reason for every no-stages entry", () => {
    const known = new Set(barGames);
    for (const slug of [...Object.keys(BOT_PROOF_FILES), ...Object.keys(NO_STAGES)]) {
      expect(known.has(slug), `"${slug}" is mapped in bot-coverage.ts but has no ${slug}${AUDIT_SUFFIX}`).toBe(true);
    }
    for (const [slug, reason] of Object.entries(NO_STAGES)) {
      expect(slug in BOT_PROOF_FILES || botFiles.has(`${slug}-bot.test.ts`), `"${slug}" has a bot proof, so drop it from NO_STAGES`).toBe(false);
      expect(reason.trim(), `NO_STAGES["${slug}"] needs a reason`).not.toBe("");
    }
  });
});
