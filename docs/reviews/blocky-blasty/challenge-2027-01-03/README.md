# Shared-challenge navigation and terminal animation — 2027-01-03

A real same-document link update reproduced a missing challenge transition: the mounted title kept its previous mode. The title now observes hash changes, validates the same existing replay format, and preserves the incoming challenge when opening the dedicated player. Active runs remain isolated from title-only link parsing. No rule, replay format, storage key, score formula or server API changed.

`challenge-routing.json` records a same-document update (unchanged performance.timeOrigin), canonical guide→player navigation with the same challenge, and starting seed4/duel. `synthetic-replay-fixture.json` is a deterministic bot-generated shared-link fixture, not another human or a production ranking record.

`terminal-clear.json` records60 native mouse placements,5080points/23lines, exactly matching the pure replay model. The last move clears one line. At107.5ms and407.3ms after terminal celebration began the phase remainscelebrate; result starts602.4ms later. The two actual canvas captures show chips continuing and fading before the result appears. This closes the previously source-only terminal-animation observation. Screenshots were targeted near100/330ms; actual sampling times are preserved, not rounded into fabricated timings.

The latest local Astro+shadcn lint,2294-page build and74 focused tests pass. Latest-head CI is recorded in PR378. Evidence uses Ego lite/actual gzip build/isolated local API; no production scores were submitted. Previous79.25 whole-game verdict remains historical; this fix is not a self-issued release pass.
