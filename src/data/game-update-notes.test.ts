import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { GAME_UPDATE_NOTES, getGameUpdateNote } from "./game-update-notes";
import { ORIGINAL_GAME_RELEASES } from "./original-game-releases";

const LOCALES = ["ko", "en", "ja", "zh", "fr", "es"] as const;
const PAGES = resolve(__dirname, "../pages/[...lang]");
const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/;
// Doubled or clashing sentence punctuation: "..", "!.", ".!", "?.", ",,", "。。", "，，" and the like.
const DOUBLED = /([.!?,;:。！？，、；：])\1|[!?！？][.。]|[.。][!?！？]|[.,;:][.,;:]/;

describe("game update notes", () => {
  const entries = Object.entries(GAME_UPDATE_NOTES);

  it("covers the 13 reworked games", () => {
    expect(entries.length).toBe(13);
  });

  it.each(entries)("%s has a game page that passes this slug to GameGuide", (slug) => {
    const page = resolve(PAGES, `${slug}.astro`);
    expect(existsSync(page)).toBe(true);
    const src = readFileSync(page, "utf8");
    expect(src).toMatch(/getStaticPaths[\s\S]*locales/);
    const literal = new RegExp(`<GameGuide[^>]*\\bslug="${slug}"`).test(src);
    // Original games pass `game.slug`, read from ORIGINAL_GAME_RELEASES["<slug>"].
    const viaRelease = /<GameGuide[^>]*\bslug=\{game\.slug\}/.test(src) && src.includes(`ORIGINAL_GAME_RELEASES["${slug}"]`);
    expect(literal || viaRelease).toBe(true);
    if (viaRelease) expect(ORIGINAL_GAME_RELEASES[slug as keyof typeof ORIGINAL_GAME_RELEASES].slug).toBe(slug);
  });

  it.each(entries)("%s has a valid ISO merge date and PR number", (_slug, note) => {
    expect(note.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const d = new Date(`${note.date}T00:00:00Z`);
    expect(Number.isNaN(d.getTime())).toBe(false);
    expect(d.toISOString().slice(0, 10)).toBe(note.date);
    expect(Number.isInteger(note.pr) && note.pr > 0).toBe(true);
  });

  it.each(entries)("%s has exactly 3 clean lines in every locale", (_slug, note) => {
    for (const locale of LOCALES) {
      const lines = note.lines[locale];
      expect(lines, locale).toHaveLength(3);
      for (const line of lines) {
        expect(line.trim().length, `${locale}: ${line}`).toBeGreaterThan(0);
        expect(line, `${locale}: ${line}`).toBe(line.trim());
        expect(DOUBLED.test(line), `${locale} doubled punctuation: ${line}`).toBe(false);
        if (locale !== "ko") expect(HANGUL.test(line), `${locale} has Hangul: ${line}`).toBe(false);
        if (locale === "en") expect(line.length, line).toBeLessThanOrEqual(75);
      }
    }
  });

  it.each(entries)("%s Korean lines use polite 해요체 endings", (_slug, note) => {
    for (const line of note.lines.ko) expect(line, line).toMatch(/요\.$/);
  });

  it("returns undefined for games without a note", () => {
    expect(getGameUpdateNote("chess")?.pr).toBe(236);
    expect(getGameUpdateNote("not-a-game")).toBeUndefined();
    expect(getGameUpdateNote("toString")).toBeUndefined();
  });
});
