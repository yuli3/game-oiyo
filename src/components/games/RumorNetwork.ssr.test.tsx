import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import RumorNetwork from "./RumorNetwork";
import { locales } from "../../lib/i18n";

describe("RumorNetwork server render", () => {
  it("renders the board and its keyboard grid in every locale, with no Korean outside ko", () => {
    for (const locale of locales) {
      const html = renderToString(<RumorNetwork locale={locale} />);
      expect(html, locale).toContain('role="grid"');
      expect(html.match(/role="gridcell"/g)?.length, locale).toBeGreaterThan(4);
      if (locale !== "ko") expect(/[가-힣]/.test(html), locale).toBe(false);
    }
  });

  it("renders the same markup twice (no randomness before hydration)", () => {
    expect(renderToString(<RumorNetwork locale="en" />)).toBe(renderToString(<RumorNetwork locale="en" />));
  });
});
