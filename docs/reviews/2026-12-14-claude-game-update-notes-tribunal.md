# Tribunal — claude/game-update-notes — 2026-12-14

> Hater → judge → verdict. Files: 4 (data, test, GameUpdateNotes.astro, GameGuide.astro) + integration pass. Accusations: 13. Confirmed weak: 6 (all fixed in this branch).

## ⚖️ Verdict — genuinely weak spots

The code was sound; the weak spots were note lines that claimed more than the games do, one loose test, and the block's position. All six are fixed.

- **[major] src/data/game-update-notes.ts: spatial-memory line 1** — "each beacon its own bell" is false from level 4 (pitch is `marker % 10`, levels reach 20 markers).
  _Fix (done):_ "Beacons ring glass bells pitched by position…" in all 6 locales.
- **[major] src/data/game-update-notes.ts: sudoku line 1** — "every puzzle" is false: challenge-link seeds reopen as an ungraded medium board.
  _Fix (done):_ "New and daily puzzles need logic only" in all 6 locales. The challenge-link path itself is a game bug, left for a separate fix.
- **[minor] src/data/game-update-notes.ts: minesweeper line 3** — named a "Retry" button that does not exist and implied three buttons at once.
  _Fix (done):_ uses the UI's own words: New Game or Next stage, and Share (ko 단계).
- **[minor] src/data/game-update-notes.ts: gomoku en line 1** — left out "same point" for the second tap.
  _Fix (done):_ "tap the same point again to place".
- **[minor] src/data/game-update-notes.test.ts: page check** — only checked the page file exists, not that it passes this slug to GameGuide.
  _Fix (done):_ the test reads the page, requires `getStaticPaths` over `locales` and `<GameGuide slug="<slug>"`, or `slug={game.slug}` with `ORIGINAL_GAME_RELEASES["<slug>"].slug === slug`.
- **[minor] src/components/GameGuide.astro: placement** — the dated block was the first h2, ahead of How to play.
  _Fix (done):_ moved to right after How to play.

## 📜 Defended (not changed)
- Hard-coded count of 13 (deliberate pin, slugs listed by it.each); chess pr===236 as positive control; punctuation check scope; en-only length cap; no expiry date (date shown, one-line removal); rumor-network "full canvas game" (structurally true vs the prototype).
