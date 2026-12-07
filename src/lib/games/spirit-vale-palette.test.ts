import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SPIRIT_VALE_PALETTE, SPIRIT_VALE_TOKENS, valeTokenName } from "./spirit-vale-palette";

/* One art direction: the 3D scene reads SPIRIT_VALE_PALETTE, the HUD and result
 * panels read --color-vale-* tokens. They must be the same colours. */
describe("spirit vale palette", () => {
  const css = readFileSync(new URL("../../styles/global.css", import.meta.url), "utf8");
  it("every DOM token equals the palette entry the scene uses", () => {
    for (const key of SPIRIT_VALE_TOKENS) {
      const name = valeTokenName(key);
      const match = css.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6});`));
      expect(match, name).not.toBeNull();
      expect(match![1].toLowerCase()).toBe(SPIRIT_VALE_PALETTE[key]);
    }
  });
  it("declares no vale token the palette does not own", () => {
    const declared = [...css.matchAll(/--color-vale-([a-z-]+):/g)].map((m) => `--color-vale-${m[1]}`);
    expect(declared.sort()).toEqual(SPIRIT_VALE_TOKENS.map(valeTokenName).sort());
  });
});
