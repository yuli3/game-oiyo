# Opening: Prosecution

The charge holds. The body claims to state "the branch's state honestly", and it does not.

1. **The hand-over gate is unmet.** `docs/indie-bar.md`: "`/court --quick` judges the game … before its PR is handed over. Its verdict goes in the PR body. A game the court rejects is fixed first, not shipped." The only verdict in the body is "GUILTY, 6–0", and the fourth verdict slot is empty. "Ready to hand over" contradicts the bar the body cites.

2. **`browser-checks.md` is overstated.** The body says it "gives each browser check's script and the exact values". The file has one script, for the Launch position. The Split view, `played` and 13a00675 blocks are prose. The four "89a72d8b build" checks (stage 1, stage 2 idle, stage 5, reload after 8 beats) are absent. The third trial's conceded gap, "no script or log behind them", is only partly closed. Cost: the ticked Saved and Clear/fail boxes rest on checks that no one can re-run.

3. **"33ddeffe, the head" is false.** `git log` shows the head is 290bc623, two docs commits later. The gates still apply, but the body misstates the state in exactly the place where it claims precision.

4. **A saved feature is dropped.** The bar says: "Keep every game page, every save key and every existing mode." The body admits that the game "no longer adds to" `oiyo:game-condition-bests:v1`, which held "a best per crew mode and view setting". The key survives, but nothing writes to it. Cost: every player's per-mode best is frozen on the Achievements page. The change is disclosed but not justified against the bar.

5. **The browser runs have no provenance.** `lighthouse-provenance.txt` covers only the Lighthouse windows. Nothing records when the "207e94ca" browser checks ran, or which build port 8995 was serving. The gate run on 33ddeffe rebuilt `dist/`. Cost: the commit labels on those checks cannot be verified.
