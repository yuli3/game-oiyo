import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { locales } from "../../lib/i18n";
import { ISOMETRIC_CITY_COPY } from "../../lib/games/isometric-city-copy";
import IsometricCity from "./IsometricCity";

describe("IsometricCity v2 server render & contracts", () => {
  it("renders cleanly in all 6 locales with no Korean leaking outside ko", () => {
    for (const locale of locales) {
      const html = renderToString(<IsometricCity locale={locale} />);
      expect(html, locale).toContain("<canvas");
      expect(html, locale).toContain("data-game-surface");
      expect(html, locale).toContain("data-three-star-hud");
      expect(html, locale).toContain("/75");
      expect(html, locale).toContain("/35%");
      expect(html, locale).toContain("/99%");
      if (locale !== "ko") {
        expect(/[가-힣]/.test(html), locale).toBe(false);
        const copy = ISOMETRIC_CITY_COPY[locale];
        expect(/[가-힣]/.test(JSON.stringify(copy.terrainTags)), locale).toBe(false);
        expect(/[가-힣]/.test(copy.terrainBlocked), locale).toBe(false);
        expect(/[가-힣]/.test(copy.threeStarMet), locale).toBe(false);
        expect(/[가-힣]/.test(copy.threeStarNeed("X +8")), locale).toBe(false);
      }
    }
  });

  it("enforces a 44px touch floor and press feedback on every rendered button", () => {
    const html = renderToString(<IsometricCity locale="ko" />);
    const buttons = html.match(/<button[^>]*>/g) ?? [];
    expect(buttons.length).toBeGreaterThanOrEqual(12);
    for (const btn of buttons) {
      expect(btn, btn).toMatch(/min-h-1[1-4]/);
      expect(btn, btn).toMatch(/active:scale-95/);
    }
  });

  it("renders deterministically across repeated SSR passes", () => {
    expect(renderToString(<IsometricCity locale="ko" />)).toBe(renderToString(<IsometricCity locale="ko" />));
  });

  it("uses zero Three.js or React Three Fiber imports", () => {
    const root = process.cwd();
    const files = [
      "src/components/games/IsometricCity.tsx",
      "src/components/games/IsometricCityScene.tsx",
      "src/lib/games/isometric-city-renderer.ts",
    ];
    for (const rel of files) {
      const src = readFileSync(path.join(root, rel), "utf8");
      expect(src, rel).not.toMatch(/from\s+["']three["']/);
      expect(src, rel).not.toMatch(/from\s+["']@react-three\//);
    }
  });
});
