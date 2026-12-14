import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import WhaleCity from "./WhaleCity";
import { locales } from "../../lib/i18n";

describe("WhaleCity server render", () => {
  it("renders the board, its 3x3 keyboard grid and the action row in every locale, with no Korean outside ko", () => {
    for (const locale of locales) {
      const html = renderToString(<WhaleCity locale={locale} />);
      expect(html, locale).toContain('role="grid"');
      expect(html.match(/role="row"/g)?.length, locale).toBe(3);
      expect(html.match(/role="gridcell"/g)?.length, locale).toBe(9);
      expect(html, locale).toContain('aria-live="polite"');
      expect(html, locale).toContain("whale-board");
      expect(html.match(/aria-keyshortcuts/g)?.length, locale).toBe(4);
      if (locale !== "ko") expect(/[가-힣]/.test(html), locale).toBe(false);
    }
  });

  it("gives every button a press state and a 44 px floor", () => {
    const html = renderToString(<WhaleCity locale="en" />);
    const buttons = html.match(/<button[^>]*>/g) ?? [];
    expect(buttons.length).toBeGreaterThan(10);
    for (const b of buttons) {
      expect(b, b).toMatch(/min-h-11/);
      expect(b, b).toMatch(/min-w-11/);
      // Grid cells show their press on the canvas (pressedSlot), every other button scales down.
      if (!b.includes('role="gridcell"')) expect(b, b).toMatch(/active:scale-9\d/);
    }
  });

  it("renders the same markup twice (no randomness before hydration)", () => {
    expect(renderToString(<WhaleCity locale="en" />)).toBe(renderToString(<WhaleCity locale="en" />));
  });
});
