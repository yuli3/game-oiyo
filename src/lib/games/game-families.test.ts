import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GAME_FAMILIES, getFamilySiblingSlugs, getGameFamily } from "./game-families";
import { CATALOG_GAMES, getGameRecommendations } from "./game-recommendations";
import { locales } from "../i18n";

// The 37 look-alike games from the 2026-12-02 critique. Every one must sit in a family.
const CRITIQUE_SLUGS = [
  "number-guessing", "memory-card-game", "maze", "reverse-dungeon", "link-duel", "quiet-hunt",
  "spider-cards", "word-stack", "dot-tower", "four-in-a-row", "late-press", "truss-bridge",
  "beat-slice-3d", "five-letter-guess", "picture-logic", "typing-defense", "belt-factory",
  "blade-drop-3d", "five-dice", "crown-regions", "sentence-dungeon", "sunny-pots", "word-warmth",
  "ice-climb", "ice-road", "speed-skate", "veggie-lanes", "water-sort-3d", "candle-sacrifice",
  "cheese-factory", "ice-sledge", "kite-tangle", "screen-kingdom", "sebaetdon-split", "arrow-walk",
  "hop-across-3d", "trio-tray",
];

const allMembers = GAME_FAMILIES.flatMap((f) => f.members.map((m) => m.slug));

describe("game-families", () => {
  it("covers all 37 critique slugs", () => {
    expect(new Set(CRITIQUE_SLUGS).size).toBe(37);
    for (const slug of CRITIQUE_SLUGS) expect(getGameFamily(slug), slug).toBeDefined();
  });

  it("puts every member in exactly one family", () => {
    const seen = new Map<string, string>();
    for (const family of GAME_FAMILIES) {
      for (const { slug } of family.members) {
        expect(seen.get(slug), `${slug} in ${seen.get(slug)} and ${family.id}`).toBeUndefined();
        seen.set(slug, family.id);
      }
    }
    expect(seen.size).toBe(allMembers.length);
  });

  it("has unique family ids and no family smaller than two", () => {
    expect(new Set(GAME_FAMILIES.map((f) => f.id)).size).toBe(GAME_FAMILIES.length);
    for (const family of GAME_FAMILIES) expect(family.members.length, family.id).toBeGreaterThanOrEqual(2);
  });

  it("only uses catalog games that have a page in every locale", () => {
    for (const slug of allMembers) {
      expect(CATALOG_GAMES[slug], slug).toBeDefined();
      const page = `src/pages/[...lang]/${slug}.astro`;
      expect(existsSync(page), page).toBe(true);
      // GameGuide links siblings as /${locale}/${slug}/, so the page must build for all locales.
      expect(readFileSync(page, "utf8"), page).toMatch(/locales\.map\(/);
    }
  });

  it("has a non-empty name, blurb and angle in all six locales", () => {
    for (const family of GAME_FAMILIES) {
      for (const locale of locales) {
        expect(family.name[locale]?.trim(), `${family.id} name ${locale}`).toBeTruthy();
        expect(family.blurb[locale]?.trim(), `${family.id} blurb ${locale}`).toBeTruthy();
        for (const m of family.members) {
          expect(m.angle[locale]?.trim(), `${m.slug} angle ${locale}`).toBeTruthy();
        }
      }
    }
  });

  it("does not leak Hangul into non-Korean strings", () => {
    const hangul = /[가-힣]/;
    for (const family of GAME_FAMILIES) {
      const texts = [family.name, family.blurb, ...family.members.map((m) => m.angle)];
      for (const text of texts) {
        for (const locale of locales) {
          if (locale === "ko") continue;
          expect(hangul.test(text[locale]), `${family.id} ${locale}: ${text[locale]}`).toBe(false);
        }
      }
    }
  });

  it("returns siblings without the game itself", () => {
    expect(getFamilySiblingSlugs("water-sort")).toEqual(["water-sort-3d"]);
    expect(getFamilySiblingSlugs("chess")).toEqual([]);
    for (const slug of allMembers) expect(getFamilySiblingSlugs(slug)).not.toContain(slug);
  });
});

describe("getGameRecommendations with families", () => {
  it("puts every family's siblings first", () => {
    for (const family of GAME_FAMILIES) {
      for (const { slug } of family.members) {
        const siblings = getFamilySiblingSlugs(slug);
        const recs = getGameRecommendations(slug, "ko", 6).map((r) => r.slug);
        expect(recs.slice(0, Math.min(siblings.length, 6)), slug).toEqual(siblings.slice(0, 6));
        expect(recs, slug).not.toContain(slug);
        expect(new Set(recs).size, slug).toBe(recs.length);
      }
    }
  });

  it("places a sibling ahead of the curated cluster", () => {
    // ice-climb's curated cluster starts with trap-stairs; its sibling icicle-knock now leads.
    const recs = getGameRecommendations("ice-climb", "en", 4).map((r) => r.slug);
    expect(recs[0]).toBe("icicle-knock");
    expect(recs).toContain("trap-stairs");
  });

  it("leaves games outside any family unchanged at the head", () => {
    const recs = getGameRecommendations("dot-fishing", "ko", 4);
    expect(recs[0].slug).toBe("cat-fishing");
  });
});
