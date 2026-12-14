import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import OrbitGardener, { ORBIT_GARDENER_COPY } from "./OrbitGardener";
import { locales } from "../../lib/i18n";

describe("OrbitGardener server render", () => {
  it("renders the board frame and its keyboard grid in every locale, with no Korean outside ko", () => {
    for (const locale of locales) {
      const html = renderToString(<OrbitGardener locale={locale} />);
      expect(html, locale).toContain('role="grid"');
      expect(html.match(/role="gridcell"/g)?.length, locale).toBe(3);
      expect(html, locale).toContain("aspect-10/9");
      expect(html, locale).toContain('aria-live="polite"');
      if (locale !== "ko") expect(/[가-힣]/.test(html), locale).toBe(false);
    }
  });

  it("renders the same markup twice (no randomness before hydration)", () => {
    expect(renderToString(<OrbitGardener locale="en" />)).toBe(renderToString(<OrbitGardener locale="en" />));
  });

  it("uses correct plurals in English, French and Spanish", () => {
    const { en, fr, es } = ORBIT_GARDENER_COPY;
    expect([en.flowers(0), en.flowers(1), en.flowers(2)]).toEqual(["0 flowers", "1 flower", "2 flowers"]);
    expect([fr.flowers(0), fr.flowers(1), fr.flowers(2)]).toEqual(["0 fleur", "1 fleur", "2 fleurs"]);
    expect([es.flowers(0), es.flowers(1), es.flowers(2)]).toEqual(["0 flores", "1 flor", "2 flores"]);
    expect(en.goal(1, 30)).toBe("Plant your seed, then launch. Harvest on day 30.");
    expect(en.goal(6, 30)).toBe("Plant all 6 seeds, then launch. Harvest on day 30.");
    expect(fr.goal(6, 30)).toContain("vos 6 graines");
    expect(es.goal(1, 30)).toContain("tu semilla");
    expect(es.goal(7, 30)).toContain("tus 7 semillas");
    expect([en.stars(1), fr.stars(1), es.stars(1), es.stars(3)]).toEqual(["1 star", "1 étoile", "1 estrella", "3 estrellas"]);
  });

  it("keeps Korean copy in the polite 해요 style and Chinese copy free of Korean and Japanese kana", () => {
    const ko = ORBIT_GARDENER_COPY.ko;
    for (const line of [...ko.rules, ...Object.values(ko.tips), ko.denyNoSeeds, ko.restored, ko.goal(6, 30)]) expect(line, line).toMatch(/요[.!]?$|요\. /);
    const zh = JSON.stringify({ ...ORBIT_GARDENER_COPY.zh, w: ORBIT_GARDENER_COPY.zh.rules });
    expect(/[가-힣぀-ヿ]/.test(zh)).toBe(false);
  });
});
