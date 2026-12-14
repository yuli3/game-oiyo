# Rebuttal: defense

**1. Survives in part.** "Ready to hand over" before this verdict lands is premature under bar line 51. But the case asks for a *draft* handover, and the body denies G2/G3 and finished status in plain words, so nothing is dressed up as done.

**2. Survives.** "Its verdict is recorded below" points at nothing. I conceded this in opening. It is one unfilled line, though, not a misstatement of the code's state.

**3. Survives, and it is the strongest point.** Bar line 48 requires type-check, test, `validate:i18n` and build. The record has those only on 207e94ca. The merge 97e9df2c changed 26 `src` files, and after it only lint and 132 tests ran. A gate run on 33ddeffe was started (`== head 33ddeffe 2026-12-14T21:31`), but the log stops at `== type-check` with no result.

**4. Partly survives.** The review folder holds no script, screenshot or log for the 491–535 px or `played` checks. Still, each check names its commit, port and viewport, and nothing in the record contradicts them. That is an evidence gap, not proof of a false claim.

**5. Fails.** The bar has two separate lines. Line 47 asks for "performance and accessibility"; line 11 holds "TBT and CLS no worse". The body puts the TBT miss under line 11, which stays unticked. It also says itself that main's clean runs (77 and 72) are "level with the branch". Nothing is hidden from the reader.

**The point to decide:** No. 3. Is a ticked Gates box honest when the head being handed over has never completed type-check, full tests, i18n validation and build after a 26-file merge?
