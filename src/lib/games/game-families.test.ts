import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GAME_FAMILIES, getFamilySiblingSlugs, getFamilyView, getGameFamily } from "./game-families";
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
      // GameGuide links siblings as /${locale}/${slug}/, so the page must build for all locales,
      // and the page must render GameGuide, which is where the family block appears.
      const source = readFileSync(page, "utf8");
      expect(source, page).toMatch(/return\s+locales\.map\(/);
      expect(source, page).toMatch(/<GameGuide\b/);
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

  it("writes each locale in its own script", () => {
    const kana = /[\u3040-\u30ff]/;
    const han = /[\u4e00-\u9fff]/;
    for (const family of GAME_FAMILIES) {
      const texts = [family.name, family.blurb, ...family.members.map((m) => m.angle)];
      for (const text of texts) {
        expect(/[가-힣]/.test(text.ko), `${family.id} ko: ${text.ko}`).toBe(true);
        expect(han.test(text.zh) && !kana.test(text.zh), `${family.id} zh: ${text.zh}`).toBe(true);
        expect(kana.test(text.ja) || han.test(text.ja), `${family.id} ja: ${text.ja}`).toBe(true);
      }
      // fr/es blurbs are full sentences, so they must not be a copy of English or of each other.
      expect(family.blurb.fr, family.id).not.toBe(family.blurb.en);
      expect(family.blurb.es, family.id).not.toBe(family.blurb.en);
      expect(family.blurb.fr, family.id).not.toBe(family.blurb.es);
    }
  });

  it("returns the other members in family order", () => {
    expect(getFamilySiblingSlugs("water-sort")).toEqual(["water-sort-3d"]);
    expect(getFamilySiblingSlugs("chess")).toEqual([]);
    for (const family of GAME_FAMILIES) {
      const order = family.members.map((m) => m.slug);
      for (const slug of order) {
        expect(getGameFamily(slug)?.id, slug).toBe(family.id);
        expect(getFamilySiblingSlugs(slug), slug).toEqual(order.filter((s) => s !== slug));
      }
    }
  });
});

describe("getFamilyView (the family block in GameGuide)", () => {
  it("lists every member once, marks only the current game, and links the rest", () => {
    for (const family of GAME_FAMILIES) {
      for (const { slug } of family.members) {
        for (const locale of locales) {
          const view = getFamilyView(slug, locale);
          expect(view, `${slug} ${locale}`).not.toBeNull();
          if (!view) continue;
          expect(view.family.id).toBe(family.id);
          expect(view.members.map((m) => m.slug)).toEqual(family.members.map((m) => m.slug));
          expect(view.members.filter((m) => m.current).map((m) => m.slug)).toEqual([slug]);
          for (const m of view.members) {
            expect(m.href).toBe(`/${locale}/${m.slug}/`);
            expect(m.name.trim(), `${m.slug} name ${locale}`).toBeTruthy();
            expect(m.angle).toBe(family.members.find((x) => x.slug === m.slug)?.angle[locale]);
          }
          expect(view.siblingSlugs).toEqual(getFamilySiblingSlugs(slug));
        }
      }
    }
  });

  it("is null for a game outside every family", () => {
    expect(getGameFamily("chess")).toBeUndefined();
    expect(getFamilyView("chess", "ko")).toBeNull();
    expect(getFamilyView("no-such-game", "en")).toBeNull();
  });
});

describe("getGameRecommendations next to the family block", () => {
  it("never repeats a sibling the family block already links, and still fills six slots", () => {
    for (const family of GAME_FAMILIES) {
      for (const { slug } of family.members) {
        const view = getFamilyView(slug, "ko");
        const recs = getGameRecommendations(slug, "ko", 6, view?.siblingSlugs ?? []).map((r) => r.slug);
        expect(recs, slug).toHaveLength(6);
        expect(recs, slug).not.toContain(slug);
        for (const s of view?.siblingSlugs ?? []) expect(recs, `${slug} repeats ${s}`).not.toContain(s);
        expect(new Set(recs).size, slug).toBe(recs.length);
      }
    }
  });

  it("skips excluded games inside the curated cluster and keeps its order", () => {
    // ice-climb's curated cluster starts with trap-stairs; excluding it moves the next pick up.
    const plain = getGameRecommendations("ice-climb", "en", 3).map((r) => r.slug);
    const skipped = getGameRecommendations("ice-climb", "en", 3, [plain[0]]).map((r) => r.slug);
    expect(skipped).not.toContain(plain[0]);
    expect(skipped.slice(0, 2)).toEqual(plain.slice(1, 3));
  });

  it("leaves games outside any family exactly as before", () => {
    expect(getGameFamily("dot-fishing")).toBeUndefined();
    const before = getGameRecommendations("dot-fishing", "ko", 6).map((r) => r.slug);
    const after = getGameRecommendations("dot-fishing", "ko", 6, getFamilyView("dot-fishing", "ko")?.siblingSlugs ?? []).map((r) => r.slug);
    expect(after).toEqual(before);
    expect(before[0]).toBe("cat-fishing");
  });
});
