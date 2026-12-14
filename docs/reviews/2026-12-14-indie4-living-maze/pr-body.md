<!-- claude-projects-attribution: {"github_login":"yuli3"} -->
_Requested by **CHOSEUN** · [project thread](https://claude.ai/code/project/chan_01CcwSx2tCLPL11B9nxbWcW6?thread=cmsg_01CcwSx2tCLPL11B9nxbWcW6LdYYw1ywYfdczGLjXnY1Wx)_

## Living Maze: rebuild from the prototype (indie round 4)

This is a draft for review. Every box is ticked only where the record below proves it, and each open box says why it is open. It does not claim the game is finished: no person has played it beyond scripted runs yet.

**Hook:** the walls are alive and you cannot break them; listen to what each one wants, then bargain with light, patience or a shout, and every shout slams the others shut.
**Anchors:** negotiation puzzles (each obstacle has a want you must learn first) and turn-limited maze escapes.

Art direction: **moss-lit catacomb: wet slate and glow-moss**.

### What changed
- The page mounts `LivingMaze.tsx` (Canvas 2D board, `LivingMazeCanvas.tsx`) instead of the prototype iframe. The prototype's rules moved to `living-maze-prototype.ts` and are re-exported, so `public/prototypes/living-maze.html` still builds and plays.
- **Rules** keep the prototype's idea: you bargain with living walls instead of breaking them. Listening is free and tells you what a wall wants; an offering costs 2 light; waiting calms you; a refused offering and a shout raise tension; at 6 tension or at the turn limit the run ends. Added: four temperaments (Moth wants light, Sleeper wants two quiet waits in a row, Echo opens only to a shout, Tide breathes two turns open and two shut on its own), a shout slams every other open wall (never the one you stand in), glow-moss gives 2 light back, walls you have listened to stay known on a retry, 12 hand-built stages in three chapters, a daily maze, and 1–3 stars (a star off for going over par, one off for any refused offering).
- **Look:** 10 `--color-maze-*` tokens in `global.css`, kept equal to the canvas palette by a test, used on the board, HUD and both result cards.
- **Keyboard and screen reader:** a `role="grid"` of 7×7 transparent buttons sits over the canvas (it is also the tap layer, so it is not `sr-only`; see the first box). Arrows step, 1 listen, 2 offer light, 3 wait, 4 shout, M mute; every turn is read out on an aria-live line.
- **Sound** (`living-maze-sfx.ts`): 12 cues (step, observe, offer, open, refuse, hush, shout, moss, deny, unfurl, fail, clear) plus cave ambience while a maze is in play, and a remembered mute that also silences the ambience. The offline audit passes.
- **Feel:** press scale on every button, a pressed tile on the canvas, hit-stop and shake from `juice.ts` (harder when walls slam), haptics.
- **Screens:** a title card on the board ("Stage 1 · Chapter 1", the goal) until the first move. Clear and fail cards look different (fail: coral title and edge, the reason and a tip) and show turns, light or refusals, score and best, with Next stage / Try again / Share result.
- **Progress and save:** 12 stages plus a daily (`?day=YYYY-MM-DD`); `?stage=N` is capped at the highest unlocked. `oiyo:living-maze:v1` keeps stars, best, the run in progress as replayable actions, dailies, the walls you have listened to, and mute, validated on load.
- **The prototype's six layouts:** on main the page ran the prototype, a single 5×5 maze that drew one of six layouts at random each run. The rebuild replaces that with twelve designed stages in three chapters plus a daily maze; the six random layouts are not carried over as a mode. The prototype page itself still builds and is served at `/prototypes/living-maze.html` (with its own six layouts), but nothing on the site links to it any more: the iframe on this page was its only way in. The guide's "It has six layouts" line is rewritten to match. If the six layouts should stay reachable, a link from the guide to that page is the follow-up.
- **Play beacon:** on main, `PrototypeGameShell` mounts `GamePlayBeacon` (with its `prototype` flag), which is why the page passed `beacon={false}` to `GameGuide`. The first commit kept `beacon={false}` while dropping the shell, which would have left the page with no beacon; 3bb75831 drops it so `GameGuide` mounts the same beacon by default: one beacon before, one after, without the `prototype` flag. No new tracking code is added. Main's prototype beacon also called `recordAchievementEvent(slug, "played")` on the first tap or key inside the iframe, which the default beacon does not. 889ab6e0 keeps that: the game root records `played` once, on the first `pointerdown` or `keydown` it captures (checked in the browser below), so a visit that never finishes a run still counts as played on the Achievements page ("Games Played", "Recently Played"), as it did on main. Otherwise both paths do the same local work: the same `GamePlayBeacon` records the page open, the recent-open list and Arcade Pass XP, all in this browser's localStorage, and neither sends anything over the network. The same first-input fix for Echo Shift, Rumor Network and Orbit Gardener on main is a separate PR.
- **Shared files:** `src/styles/global.css` (+12 lines: the 10 tokens and a comment, inside `@theme`) and this game's own entry in `game-guides-releases.ts`. Also this game's own prototype build: `scripts/build-living-maze.mjs` now bundles `living-maze-prototype.ts` into `public/prototypes/living-maze-engine.js` (one comment line changes there). The other round-4 rebuild PRs add their own token blocks at the same spot, so whichever merges after another needs a merge that keeps both blocks (this branch already merged main with the Echo Shift block).

### Indie bar checklist (`docs/indie-bar.md`)
- [ ] "No bare DOM button grid"; canvas board with a visually hidden `role="grid"`. Not met. The board is drawn on a canvas and TBT and CLS are no worse than main (below), but the taps still land on a DOM grid: 49 transparent buttons laid over the canvas, which are also the keyboard and screen-reader grid. That is a DOM button grid, which the item rules out; moving taps to the canvas (hit-testing pointer positions) and making the grid `sr-only` is the fix, and it is not in this PR.
- [ ] Real art: drawn slate, moss, living walls with their temperament marks, the lantern and the daylight arch, with light and shade; no emoji or flat boxes, which meets this page's wording ("sprites or drawn shapes"). Left open because the stricter studio gate G2 wants image assets in `public/assets/sprites/living-maze/`, and there are none.
- [x] One art direction on board, HUD and result cards (10 tokens, test keeps them equal to the canvas palette).
- [x] 6+ distinct cues (12).
- [x] Ambience, quiet by default.
- [x] Remembered mute that also silences the ambience (audit tests: a muted board stays silent, ambience included; unmuting brings the ambience back).
- [x] Offline sound audit passes.
- [ ] Press state and animation on every action: every button has an `active:scale` press state (6 in `LivingMaze.tsx`) and a tapped tile is drawn pressed. Left open because the bar asks for "within one frame", which was not measured.
- [x] Hit-stop and shake from `juice.ts` numbers.
- [ ] Haptics: wired through `haptics.ts`. Not felt on a real phone.
- [ ] Reduced motion: shake, hit-stop, particles and the step slide are off under reduced motion, but the opening rings and wall flashes still play, and no test checks reduced motion on its own.
- [x] Title state on the board, gone at the first move.
- [x] Clear and fail screens that look different, show the run's numbers and offer the next step (browser check below).
- [x] Progress: 12 stages in three chapters and a daily.
- [x] Saved: stars, best and the run in progress survive a refresh (browser check below).
- [x] 375 px phone: the board (y=187–526) and the action row (bottom y=579) fit the first screen of 667.
- [x] Touch targets at least 44 px: tiles 48×48, header buttons 44×44, action buttons 82×44.
- [x] HUD text at least 12 px: the smallest text in the game measured 12 px. The canvas draws no words, only the Sleeper's "z z" mark as part of the wall art.
- [x] Named hook and anchors (above).
- [x] Shareable: `?day=` / `?stage=` link and a result line.
- [x] Logic tests for the rules.
- [x] Bots: a bot clears every stage with 3 stars; every stage needs its living walls (each is crossed on the way out); random play fails on every stage (under 2% escapes overall); a bot clears a month of dailies, each with at least three temperaments.
- [x] Lighthouse not worse than main on performance and accessibility (below): 5-run medians 70 vs 57, accessibility 100 vs 96, on 889ab6e0. LCP median 5.3 vs 7.4 s. Main's three runs with a layout shift (CLS 0.672) scored 56/57/47; its two runs without one scored 63/63, against the branch's 67–75, so most of the gain is the removed shift.
- [x] Gates (below).
- [x] `/court --quick`: the second trial, on 889ab6e0, returned NOT GUILTY, 6–0 (Court section); the judge's three conditions are done.
- [ ] Screen reader: the grid has labels and a live line. It has not been tried with VoiceOver or TalkBack.
- [x] Shared layer: the shared site files changed are `global.css` (10 new tokens) and `game-guides-releases.ts` (only this game's own entry); the game's own `scripts/build-living-maze.mjs` now bundles `living-maze-prototype.ts` (the old prototype's rules, kept so its file still builds) instead of `living-maze.ts`, which changes one comment line in `public/prototypes/living-maze-engine.js`. No `src/lib/games/*` module used by other games changed, so no `/tribunal` was needed.

### Studio gates G0–G4 (`company-brain/projects/game/studio-standard/01-quality-bar.md`)
The bar says the stricter rule wins where the two differ, so here is where this branch stands. It does not pass G2 or G3, and this PR does not claim it does:
- **G0 (concept PRD signed by the owner):** no new PRD. This is a rebuild of an existing original under the owner's 2026-12-03 ask to bring every game to indie quality (the date `docs/indie-bar.md` records). That ask is not a signed PRD, so G0 is not met as written; whether it stands in for one is the owner's call.
- **G1 (graybox):** met. Pure seeded rule functions with tests, a full run playable, no overflow at 375 px.
- **G2 (vertical slice):** partly. Engine render, juice, entry flow and 6+ sounds are there, but the art is drawn in code, and there are no image assets in `public/assets/sprites/living-maze/`, which G2 requires.
- **G3 (release candidate):** not met. There are no three modes and no augments (8+).
- **G4 (live):** applies after release.

### Evidence (each item names the commit it ran on)
- After 889ab6e0 the branch adds only `docs/reviews/2026-12-14-indie4-living-maze/` (this record: gate log, Lighthouse figures and provenance, court verdicts, this body); the game code is as of 889ab6e0. b7dabff1 then merges main (the Orbit Gardener and City on a Whale rebuilds): the only conflict was the token block in `global.css`, kept with all three palettes; `npm run lint` and the three games' tests (128) pass on b7dabff1.
- **Gates on 889ab6e0** (head; the log's first line names the commit): log `docs/reviews/2026-12-14-indie4-living-maze/gates.txt`, first line `== head 889ab6e0 2026-12-14T21:05`: type-check, `npm run lint` (with `eslint-suppressions.json` unchanged), `validate:i18n`, full vitest 4577 pass, `test:bots` 103 pass, build; every step rc=0.
- **Browser on 889ab6e0** (port 8994, the build from the gate run), Chromium, 375×667, played with the keyboard on the console grid:
  - First input: with localStorage cleared, a tap on the player's tile wrote `{"living-maze":{"played":1,…}}` to `oiyo:game-achievement-events:v1`.
  - Resume: `?stage=1`, the first 11 of the solver's 13 actions (right, right, down, down, offer light, right, right, up, up, right, right), then reload: tile "7, 3: you", "Turns 11/20", "Picked up where you left off."
  - Clear: the last two steps (down, down) after that reload: "You found the daylight!" 3 stars, turns 13/20, light left 0, score 135, "New best!", Next stage / Try again / Share result; the save then held stars [3,…], best [135,…] and `run: null`.
  - Fail: `?stage=2`, two shouts: "The maze closed in — Tension reached 6.", turns 2/19, a tip ("Listening costs no turn. Listen before you offer."), Try again / Share result.
- **Browser on 3bb75831** (port 8994, the build from that gate run; 889ab6e0 adds only the first-input `played` call), Chromium, 375×667: `?stage=1`, the same 11 actions as below, then reload: tile "7, 3: you", "Turns 11/20", "Picked up where you left off."
- **Browser on 2eca04d2** (3bb75831 changes only the page's `beacon` prop), Chromium, 375×667:
  - `?stage=1`, the solver's route (right, right, down, down, offer light, then right, right, up, up, right, right, down, down): "You found the daylight!" 3 stars, 13/20 turns, score 135, "New best!", Next stage / Try again / Share result; the save recorded 3 stars and cleared the run.
  - Reload after 11 of those 13 actions: the player came back on the same tile with "Turns 11/20" and "Picked up where you left off."; the last two steps then cleared the stage.
  - Stage 2, two shouts: "The maze closed in — Tension reached 6." at 2/19 turns, a coral card with a tip, Try again / Share result.
- **Lighthouse on 889ab6e0,** mobile `/en/living-maze/`, local static builds, 5 runs each, main and branch interleaved in one session (main = a build of b520943c, where the page is the prototype iframe; current main adds only the Echo Shift and Orbit Gardener rebuilds, which do not touch this page). `docs/reviews/2026-12-14-indie4-living-maze/lighthouse-provenance.txt` has a line written during these runs (21:15): 8990 served the b520943c checkout's build from 11:07, 8994 this branch's build from 21:13, written by the 889ab6e0 gate run. Per-run figures from the raw JSON are in `docs/reviews/2026-12-14-indie4-living-maze/lighthouse-runs.tsv`; the gate log and the court records are in the same folder.

  | | perf (5 runs) | median | TBT | CLS | LCP | a11y |
  |---|---|---|---|---|---|---|
  | main (prototype iframe) | 56/57/47/63/63 | 57 | 0–41 ms (median 0) | 0.672 in 3 of 5 | 4.2–7.7 s (median 7.4) | 96 |
  | branch | 75/71/69/67/70 | 70 | 0–6 ms (median 0) | 0 | 5.0–6.9 s (median 5.3) | 100 |

  The earlier run on 3bb75831 gave 63 vs 40 and LCP 6.9 vs 7.6 s; local Lighthouse moves between sessions, so only the interleaved pairs are compared.
  LCP of 5–7 s is still slow for a phone; it is no worse than main here, and a follow-up.

### Court (`/court --quick`, 6 jurors)
**Second trial on 889ab6e0: NOT GUILTY, 6–0.** No objection changed a vote. Jurors raised an out-of-date bullet in this section (now rewritten), that clear, fail and resume had last run on earlier commits (now rerun on 889ab6e0, above), and that the body did not say what happened to the prototype's six layouts (now in What changed). The judge's conditions were those three edits; all are done.

**First trial on 3bb75831: hung jury, 3–3** (not counted as a pass).
- Charges that stuck: the "Play beacon" line presented the beacon swap as like-for-like and did not say that the first-tap "played" event no longer fires; the browser evidence ended at a colon and did not say which checks ran on which commit.
- What the defense got right: the gate log and `docs/reviews/2026-12-14-indie4-living-maze/lighthouse-provenance.txt` match the body; seven boxes are open with true reasons; G2 and G3 are stated as not passed.
- What was done after it (on 3bb75831): the "Play beacon" line was rewritten to say plainly that the first-tap `played` event was lost and that the Achievements page showed it; the browser evidence was split into a 3bb75831 item and a 2eca04d2 item; the shared-files box named both shared files and the game's own prototype build. That disclosure is now replaced by the fix below.
- After the first trial, 889ab6e0 also restores the first-input `played` event in code (so nothing is lost on the Achievements page), and the first box now quotes the bar's "No bare DOM button grid" and says plainly that the tap layer is one. Gates, Lighthouse and the browser checks were rerun on 889ab6e0.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
