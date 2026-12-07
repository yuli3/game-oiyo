# Tribunal — claude/gomoku-g3 — 2026-12-07

> Hater → judge → verdict. Scope: the shared-layer changes on this branch (not Gomoku's own files, which went to /court --quick).
> Files: 4, plus one integration pass. Every confirmed weak spot is fixed on this branch.

Judge note: the judge stage was done by the coordinating session rather than separate judge agents. Every accusation it could not defend was fixed, so nothing confirmed is left open.

## ⚖️ Verdict — genuinely weak spots (all fixed)

The shared changes did what they set out to do, but the first version cut corners in two places. The streak fix was tested only in one time zone, and the board-height cap used a scroll-dependent unit with no fallback and no lower limit.

- **[major] src/lib/games/daily-calendar.ts:getDailyStreak** — The walk back through days used UTC `toISOString` while clears are stored by local date. Players east of UTC saw "0-day streak" right after solving.
  _Fix:_ one local `y-m-d` formatter for both the "today" check and the walk back. Invalid dates return 0.
- **[major] daily-calendar.test.ts** — The regression test passed in UTC CI even against the old code.
  _Fix:_ a child-process test runs under TZ Asia/Seoul, Pacific/Kiritimati, UTC and America/Los_Angeles. Each expects streak 2.
- **[major] src/styles/global.css .game-board-fit** — `100dvh` changes as the mobile toolbar collapses, which resizes the board and rebuilds the canvas engine mid-scroll.
  _Fix:_ `100svh`.
- **[minor] global.css** — No lower limit, so short landscape viewports could shrink the board to nothing.
  _Fix:_ `max(18rem, …)`. Measured at 844×390: the board is 288 px.
- **[minor] global.css** — Browsers without svh/dvh would drop the declaration and get an uncapped board.
  _Fix:_ a `100vh` declaration first, as a fallback.
- **[minor] mobile-contract.test.ts** (3 complaints) — The Gomoku assertions checked class names but not behaviour: the pointer mapping, the reduced-motion wiring and the CSS rules.
  _Fix:_ they now assert the touch/pen two-tap mapping, the `gomokuTapAction` call, the reduced-motion guards in the frame loop and drop, and the svh/vh/floor rule (with no dvh).
- **[minor] config/game-session-envelope-v1.fixtures.json** (integration) — Gomoku now also keeps a daily streak and stage progress, but the inventory listed only `game-record`.
  _Fix:_ added `daily-streak` and `puzzle-progress`. The envelope audit passes (26/26).

## 📜 Defended

- **[minor] global.css: the 9rem constant does not fit immersive mode's chrome** — Defended. Immersive mode is a scrolling container, and the controls under the board are meant to be reached by scrolling. 9rem fits the normal page, where the board must fit. Measured board widths: 1280×900 → 756, 1920×1080 → 936, 768×1024 → 670, 375×740 → 373, and none overflow horizontally. Sizing by container query is a reasonable later step for both boards, not a fault in this change.
- **Integration: other `getDailyStreak` callers** — Checked, nothing breaks. Sudoku, Minesweeper, Solitaire, Tents, Kurodoko and Advent use the separate `records.ts` version. Only Gomoku and DailyPuzzleCalendarModal call the changed one, and both pass the local date.
- **Integration: the deleted `gomoku-tsumego` module and OWN_TUTORIAL** — Checked. Nothing still references the module, and nothing expects the first-play coach on Gomoku.
