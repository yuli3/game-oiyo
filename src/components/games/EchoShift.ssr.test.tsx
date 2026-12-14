import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import EchoShift from "./EchoShift";
import { locales } from "../../lib/i18n";

describe("EchoShift server render", () => {
  it("renders the board, its controls and its keyboard grid in every locale, with no Korean outside ko", () => {
    for (const locale of locales) {
      const html = renderToString(<EchoShift locale={locale} />);
      expect(html, locale).toContain('role="grid"');
      expect(html.match(/role="gridcell"/g)?.length, locale).toBeGreaterThan(40);
      expect(html, locale).toContain("aspect-square");
      expect(html, locale).toContain('aria-live="polite"');
      if (locale !== "ko") expect(/[가-힣]/.test(html), locale).toBe(false);
      if (locale !== "ja" && locale !== "zh") expect(/[぀-ヿ]/.test(html), locale).toBe(false);
    }
  });

  it("renders the same markup twice (no randomness before hydration)", () => {
    expect(renderToString(<EchoShift locale="en" />)).toBe(renderToString(<EchoShift locale="en" />));
  });
});
