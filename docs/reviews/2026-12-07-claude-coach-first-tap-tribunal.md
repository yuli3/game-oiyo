# Tribunal — claude/coach-first-tap — 2026-12-07

> Hater (with the integration remit) → author response. Files: 2. Accusations: 7. Accepted: 7, all fixed.
> No judge stage: the author contested none of the accusations, so there was nothing to defend.

## Verdict

The first fix (show the card a tick after pointerup) treated the symptom. The real fault was that the card took
taps over game controls, on both the first-press path and the play-start path. The card is now hit-testable only
on its OK button, and the press watcher is one-shot, waits for the click, and follows one pointer.

- **[major] watchFirstPress defer** — a tick after pointerup does not guarantee the click has been delivered (late
  taps on phones). _Fixed:_ waits for the click in the capture phase, with a 500 ms fallback for presses that send
  none; tested with a manual clock.
- **[major] pointercancel** — a scroll or pan showed the card. _Fixed:_ a cancelled press does not count and the
  watcher stays armed.
- **[major] PLAY_START path** — the card covered controls in the immersive view too. _Fixed:_ the card body is
  `pointer-events-none`; only the OK button takes taps, so a tap anywhere else reaches the game. Verified on a
  phone viewport: `elementFromPoint` over the card text returns the game, not the card.
- **[major] pointer tracking** — any pointer's pointerup ended the press, and a lost pointerup left it stuck.
  _Fixed:_ follows only the primary pointer's id and left button. A lost release simply leaves the watcher
  waiting for the next press.
- **[major] not one-shot** — the watcher re-armed after every press, and blocked storage made the card show on
  every tap. _Fixed:_ the watcher detaches after it fires; an in-memory ref stops repeat shows.
- **[minor] cleanup** — a queued callback survived unmount. _Fixed:_ the defer hook returns a cancel handle and
  cleanup cancels it.
- **[minor] tests** — covered only plumbing. _Fixed:_ 8 tests: click ordering, late click, no click, cancel,
  second pointer, ignored targets and buttons, one-shot, cleanup.

Trade-off kept: the card text no longer scrolls (it cannot take touches), so it is clamped to four lines. The
longest guide line is 1,151 characters (pip-merge, French); the full text stays in the guide below the board.
