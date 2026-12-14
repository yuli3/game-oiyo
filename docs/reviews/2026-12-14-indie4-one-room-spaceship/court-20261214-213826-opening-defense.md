# Opening: Defense

The charge says the case should not go ahead. The case is narrow: the body describes the branch honestly, and the branch is ready to hand over as a **draft** PR. On the record, both hold.

1. **The ticked gates run on the actual head.** The body says "Gates on 33ddeffe (the head...)... full vitest 4651 pass, `test:bots` 113 pass, build; every step rc=0." `gates.txt` opens with `== head 33ddeffe 2026-12-14T21:31` and shows 4651 and 113 passing. `git diff 33ddeffe HEAD` changes only four files under `docs/reviews/`, so the game code on 290bc623 is the code that was gated. This was the third trial's main agreed gap, and it is now closed.

2. **Browser claims now have scripts and returned values behind them.** The third trial's defense conceded that the Launch position and `played` checks had "no script or log." `browser-checks.md` now gives the JS and its output, for example `{"innerH":667,"scrollY":0,"launchTop":491,"launchBottom":535,"gridTop":299}` and `{"one-room-spaceship":{...,"played":1,...}}`. The 375 px tick, which convicted 6–0 in the second trial, rests on this.

3. **Open boxes state their reasons and nothing is overclaimed.** The body says outright that "no person has played it beyond scripted runs yet," that it "does not pass G2 or G3," and that G0 "is not met as written." It concedes "TBT is worse on the branch (median 26 vs 3 ms)" and counts that against the open canvas box. A draft that leaves seven boxes open, each with its reason, is the honest state the case describes. It is not a claim that the game is finished.

4. **Lighthouse comparison is fair and its weakness is disclosed.** The runs were interleaved, 5 each, with provenance timestamps. The body notes that main's median "rests on its three runs with CLS 0.565" and that without them main is "level with the branch." That is the opposite of spin.

Concessions:
- The Court section still reads "The fourth trial has not returned yet." The body says it fills this in afterwards, and the box stays unticked, so the section is incomplete but not false.
- Lighthouse and browser evidence ran on 207e94ca, not on the merged head. The record shows no game file changing since then, but no browser re-run on 290bc623 is recorded.
