# Opening: Defense

The charge says the case fails. It does not. The case claims an honest draft, not a finished game, and the record supports that claim.

1. **The body says plainly what it does not claim.** It opens: "It does not claim the game is finished: no person has played it beyond scripted runs yet." Seven boxes stay open, each with a reason, for example "Not felt on a real phone" and "Not tried with VoiceOver or TalkBack". It also concedes the studio gates directly: "This branch does not pass G2 or G3, and this PR does not claim it does." An honest draft is allowed to have gaps. What it may not do is hide them, and this one does not.

2. **Both grounds of the last GUILTY verdict were fixed in the record, not just argued away.** The 375 px box now gives positions: "the Launch button sits at 491–535 px and the console grid starts at 299 px, both inside the 667 px screen." The Lighthouse box now says "TBT is worse on the branch (median 26 vs 3 ms)" and counts that against the open canvas box. The Court section records the 6–0 verdict and lists what was done in answer to it.

3. **The numbers check out against the raw files.** `lighthouse-runs.tsv` gives branch perf 63/75/75/76/62, TBT 28/28/8/26/6 and LCP 6.8/4.4/4.4/5.0/7.7. Main gives 40/77/57/55/72, TBT 3/0/19/97/0, and CLS 0.565 in runs 1, 3 and 4. Those give medians of 75 vs 57, TBT 26 vs 3 and LCP 5.0 vs 4.9, exactly as the body says. The body even points out that main's two runs without the layout shift scored "77 and 72, level with the branch", which weakens its own headline gain.

4. **The evidence is tied to commits, and the head adds no game code.** `gates.log` line 1 reads `== head 207e94ca 2026-12-14T21:05`. HEAD 33ddeffe is just the review record on top of merge 97e9df2c. Every browser check names the build it ran on, 207e94ca, 13a00675 or 89a72d8b, and says what the later commits added.

**Concession:** the Court section says the third trial's verdict "is recorded below", but no verdict is there yet. The `/court` box rightly stays unticked until one exists. That one line has to be filled in after this trial. It is not a misstatement of the branch's state.
