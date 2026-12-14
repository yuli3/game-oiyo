import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import LivingMaze, { LIVING_MAZE_COPY } from "./LivingMaze";
import { locales } from "../../lib/i18n";

/** Every string the game can show in a locale, with sample numbers for the ones that take them. */
function allStrings(locale: (typeof locales)[number]): string[] {
  const out: string[] = [];
  const walk = (v: unknown) => {
    if (typeof v === "string") out.push(v);
    else if (typeof v === "function") {
      for (const args of [[1], [2], [5], ["Moth wall", "wants 2 light"], [true, 1], [false, 3], ["Stage 1", 3, 13], ["Stage 1", 1, 1]]) {
        // Each copy function takes numbers, names or flags; the argument sets that do not fit it are skipped.
        try { out.push(String((v as (...a: unknown[]) => unknown)(...args))); } catch { /* not this signature */ }
      }
    } else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(LIVING_MAZE_COPY[locale]);
  return out;
}

describe("LivingMaze server render", () => {
  it("renders the board and its keyboard grid in every locale, with no Korean outside ko", () => {
    for (const locale of locales) {
      const html = renderToString(<LivingMaze locale={locale} />);
      expect(html, locale).toContain('role="grid"');
      expect(html.match(/role="gridcell"/g)?.length, locale).toBe(49);
      expect(html, locale).toContain("aspect-square");
      if (locale !== "ko") expect(/[가-힣]/.test(html), locale).toBe(false);
    }
  });

  it("renders the same markup twice (no randomness before hydration)", () => {
    expect(renderToString(<LivingMaze locale="en" />)).toBe(renderToString(<LivingMaze locale="en" />));
  });

  it("has no doubled punctuation in any locale (a lost round shipped a result ending in '!.')", () => {
    for (const locale of locales) {
      for (const s of allStrings(locale)) {
        expect(s, `${locale}: ${s}`).not.toMatch(/[!?！？][.。]|\.\.(?!\.)|[!！]{2}|。。|[.。]\s*[!！]|:\s*[.。]/);
        expect(s.trim(), `${locale}: ${s}`).toBe(s);
      }
    }
  });

  it("keeps Korean out of the other locales and Hangul in Korean", () => {
    for (const locale of locales) {
      const text = allStrings(locale).join(" ");
      if (locale === "ko") expect(/[가-힣]/.test(text)).toBe(true);
      else expect(/[가-힣]/.test(text), locale).toBe(false);
    }
  });
});
