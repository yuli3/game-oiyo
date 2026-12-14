# Rebuttal: Prosecution

**1. Honest about gaps. Partly survives.** The open boxes are candid. But the case claims the branch is "ready to hand over". `docs/indie-bar.md` says the court judges "before its PR is handed over" and "A game the court rejects is fixed first". The last verdict on record is GUILTY 6–0. Being candid about gaps does not make the branch ready.

**2. Trial-two grounds fixed. Does not survive as evidence.** The fix is a sentence. The review folder holds `gates.log`, the Lighthouse files, two court files and `pr-body.md`. It holds no screenshot, script or log of the 491–535 px measurement or of the `played` checks. The tick that sank trial two still rests on assertion.

**3. Numbers check out. Survives.** `lighthouse-runs.tsv` matches the body. That same file shows main's two runs without the layout shift at 77 and 72, a tie. The bar's "TBT … no worse" is missed (26 vs 3 ms).

**4. Tied to commits, no game code at head. Fails.** It is true that no One-Room Spaceship code changed. But `git diff --stat 207e94ca HEAD` shows 31 files and 6,943 insertions, including `whale-city.ts` and a hand-resolved `global.css` (+33). The gate line requires type-check, `test`, `validate:i18n` and build. On that tree only lint and 132 tests ran, yet "[x] Gates" is ticked.

**Concession.** The missing third verdict is the same defect two jurors convicted on in trial two.

**Decide on point 4.** The tree that would be handed over has not passed the bar's gates, and the body ticks them as passed.
