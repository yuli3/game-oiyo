import { describe, expect, it } from "vitest";
import { GAME_SEARCH_ALIASES, searchAliasesForSlug } from "./game-search-aliases";

describe("GAME_SEARCH_ALIASES", () => {
  it("maps famous game names like Othello and Rummikub to OIYO canonical slugs", () => {
    expect(searchAliasesForSlug("reversi")).toContain("오델로");
    expect(searchAliasesForSlug("reversi")).toContain("othello");
    expect(searchAliasesForSlug("tile-rummy")).toContain("루미큐브");
    expect(searchAliasesForSlug("tile-rummy")).toContain("rummikub");
    expect(searchAliasesForSlug("block-burst")).toContain("테트리스");
    expect(searchAliasesForSlug("five-letter-guess")).toContain("워들");
    expect(searchAliasesForSlug("word-groups")).toContain("커넥션스");
    expect(searchAliasesForSlug("unknown-slug")).toEqual([]);
  });

  it("keeps all aliases non-empty", () => {
    for (const [slug, aliases] of Object.entries(GAME_SEARCH_ALIASES)) {
      expect(aliases.length, slug).toBeGreaterThan(0);
      for (const a of aliases) {
        expect(a.trim().length, `${slug}:${a}`).toBeGreaterThan(0);
      }
    }
  });
});
