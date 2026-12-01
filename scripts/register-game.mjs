// Registers a new game everywhere the catalog lists one, from a spec JSON:
//   node scripts/register-game.mjs path/to/spec.json
// spec: { slug, emoji, cat, name{ko,en,ja,zh,fr,es}, tag{…}, desc{…}, related[4], after }
//   after = an existing slug; the new entries go right after it in each list.
// It patches index.astro (count, GAMES, NEW_RELEASES_CONFIG), game-recommendations.ts (+ its test count)
// and config/game-art-v1.json. Guides are written by hand (src/data/game-guides-market.ts or game-guides.ts).
// Every anchor must match exactly once, otherwise nothing is written.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const spec = JSON.parse(readFileSync(process.argv[2], "utf8"));
const L = ["ko", "en", "ja", "zh", "fr", "es"];
for (const key of ["name", "tag", "desc"]) for (const l of L) if (!spec[key]?.[l]) throw new Error(`spec.${key}.${l} missing`);
if (!Array.isArray(spec.related) || spec.related.length !== 4) throw new Error("spec.related needs 4 slugs");

const files = {};
const read = (rel) => (files[rel] ??= readFileSync(join(root, rel), "utf8"));
const once = (rel, anchor, make) => {
  const text = read(rel);
  const parts = text.split(anchor);
  if (parts.length !== 2) throw new Error(`${rel}: anchor matched ${parts.length - 1} times: ${anchor.slice(0, 60)}`);
  files[rel] = parts[0] + make(anchor) + parts[1];
};
const lineOf = (rel, test) => {
  const lines = read(rel).split("\n").filter(test);
  if (lines.length !== 1) throw new Error(`${rel}: expected one line, found ${lines.length}`);
  return lines[0] + "\n";
};

const INDEX = "src/pages/[...lang]/index.astro";
const RECS = "src/lib/games/game-recommendations.ts";
const RECS_TEST = "src/lib/games/game-recommendations.test.ts";
const ART = "config/game-art-v1.json";
if (read(INDEX).includes(`slug: "${spec.slug}"`)) throw new Error("already registered");

// count: N -> N+1 wherever the catalog size is quoted
const count = Number(read(RECS_TEST).match(/contains all (\d+) catalog games/)[1]);
const bump = (rel) => (files[rel] = read(rel).replace(new RegExp(`(?<!\\d)${count}(?!\\d)`, "g"), String(count + 1)));
const before = (read(INDEX).match(new RegExp(`(?<!\\d)${count}(?!\\d)`, "g")) ?? []).length;
if (before < 6) throw new Error(`index.astro quotes ${count} only ${before} times`);
bump(INDEX);
bump(RECS_TEST);

const nameObj = (sp) => L.map((l) => `${l}: ${JSON.stringify(spec.name[l])}`).join(sp);
once(INDEX, lineOf(INDEX, (l) => l.startsWith(`  { slug: "${spec.after}",`)), (a) => `${a}  { slug: "${spec.slug}", emoji: "${spec.emoji}", cat: "${spec.cat}", name: { ${nameObj(", ")} } },\n`);
once(INDEX, "const NEW_RELEASES_CONFIG: Array<{ slug: string; tag: Record<Locale, string>; desc: Record<Locale, string> }> = [\n", (a) => `${a}  {\n    slug: "${spec.slug}",\n    tag: { ${L.map((l) => `${l}: ${JSON.stringify(spec.tag[l])}`).join(", ")} },\n    desc: {\n${L.map((l) => `      ${l}: ${JSON.stringify(spec.desc[l])},`).join("\n")}\n    },\n  },\n`);
once(RECS, lineOf(RECS, (l) => l.startsWith(`  "${spec.after}": { emoji:`)), (a) => `${a}  "${spec.slug}": { emoji: "${spec.emoji}", cat: "${spec.cat}", name: {${L.map((l) => `"${l}": ${JSON.stringify(spec.name[l])}`).join(", ")}} },\n`);
once(RECS, lineOf(RECS, (l) => l.startsWith(`  "${spec.after}": [`)), (a) => `${a}  "${spec.slug}": ${JSON.stringify(spec.related).replace(/,/g, ", ")},\n`);
once(ART, lineOf(ART, (l) => l.startsWith(`    "${spec.after}": "/games/`)), (a) => `${a}    "${spec.slug}": "/games/${spec.slug}-keyart.webp",\n`);

for (const [rel, text] of Object.entries(files)) writeFileSync(join(root, rel), text);
console.log(`registered ${spec.slug}: ${count} -> ${count + 1}`);
