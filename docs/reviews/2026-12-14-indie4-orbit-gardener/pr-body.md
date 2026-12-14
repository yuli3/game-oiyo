<!-- claude-projects-attribution: {"github_login":"yuli3"} -->
_Requested by **CHOSEUN** · [project thread](https://claude.ai/code/project/chan_01CcwSx2tCLPL11B9nxbWcW6?thread=cmsg_01CcwSx2tCLPL11B9nxbWcW6LdYYw1ywYfdczGLjXnY1Wx)_

## Orbit Gardener: rebuild from the prototype (indie round 4)

This is a draft for review. It ticks only the boxes the record proves and gives a reason beside each open one. It does not claim the game is finished: no person has played it beyond scripted runs yet. It is a rebuild of the 2026-12-08 design whose branch was lost before it was pushed.

**Hook:** every flower you plant drags its planet closer to the sun, so you garden three worlds without letting their orbits collide.
**Anchors:** resource-allocation puzzles (a three-pot garden planner) and orbital-timing planning games (Mini Metro-style planning).

Art direction: **midnight greenhouse**: night glass, iron ribs, a grow-lamp sun, lit planet spheres with five-petal flowers, a scorch ring, shaded asteroid rocks.

### What changed
- The page mounts `OrbitGardener.tsx` (Canvas 2D board) instead of the static prototype iframe. `public/prototypes/orbit-gardener.html` and the old rule functions stay so the prototype still builds.
- **Rules** keep the prototype: each flower pulls its planet's orbit closer to the sun and grows it, too few flowers wither it, and touching planets collide. Added: every seed must be planted, a need and a cap per planet, the sun's scorch line, an asteroid belt, and overlapping orbits that pass if they never line up before harvest.
- **Look:** 8 `--color-greenhouse-*` tokens in `global.css`, used on the board, HUD and both result cards (a test checks they match the canvas code). Lowest measured text contrast is 5.8:1 (scorch on night).
- **Keyboard and screen reader:** the planets are a `role="grid"` row (Left/Right, Enter) with an aria-live line; each cell's accessible name is its visible text plus a screen-reader-only part (flower count, whether it is picked, health %). Keys 1–3, Up/+ plant, Down/- prune, L launch, F fast, M mute.
- **Sound** (`orbit-gardener-sfx.ts`): 10 cues plus ambience, and a remembered mute that also silences the ambience. The audit passes 3 runs in a row; the most alike pair scores 0.861 (limit 0.95).
- **Feel:** press scale on every button, hit-stop and shake from `juice.ts`, haptics on place, fail and win. Reduced motion stops the canvas loop and the shake.
- **Screens:** a title on the board until the first planting. Clear: light frost with gold stars. Fail: night with a scorch edge and a tip per failure type. Both show day, closest pass, score and best, with Next / Replant / Share.
- **Progress and save:** 16 stages in 4 chapters plus a daily garden (`?daily=YYYY-MM-DD`); `?stage=N` is capped at the highest unlocked. The save key is `oiyo:orbit-gardener:v1`: stars, best, 30 dailies, and the garden being planted, validated on load. Since 66112270 it also keeps the whole day a launched orbit reached, so a refresh resumes the turning orbit from that day (the outcome is deterministic, and near misses already passed are not replayed). 046e9ed2 moves the resume into a pure rule function, `resumeGarden`, tested on every full planting of all 16 stages at several saved days.
- **Shared files:** `src/styles/global.css` (+10 lines inside `@theme`: 8 tokens and a two-line comment) and this game's own entry in `game-guides-releases.ts`. The Whale City, Living Maze and One-Room Spaceship rebuild PRs add their own token blocks at the same spot, so whichever merges after another has a conflict there and must keep both blocks. This branch already merged main (e01bbb50), keeping the Echo Shift block next to this one.
- **Play beacon:** on main, `PrototypeGameShell` mounts `GamePlayBeacon` (with its `prototype` flag), which is why the page passed `beacon={false}` to `GameGuide`. The shell is gone, so the page drops `beacon={false}` and `GameGuide` mounts the same beacon by default, as most game pages and the merged Rumor Network rebuild do: one beacon before, one after, without the `prototype` flag. No new tracking code is added. One thing is lost with the prototype path: main's beacon also called `recordAchievementEvent(slug, "played")` on the first tap or key inside the iframe. The rebuilt game records nothing until a run ends, when `savePrototypeResult` saves the win or loss (which `achievements.ts` already counts as played). So a visit that never finishes a run no longer counts as played. Players can see this: the Achievements page (`/achievements`) builds its "Games Played" count and its "Recently Played" list from these events, so such a visit no longer shows up there until a run ends. Nothing else changes: on both paths the same `GamePlayBeacon` records the page open, the recent-open list and Arcade Pass XP, all in this browser's localStorage. Neither path sends anything over the network, and the default beacon sends nothing the prototype one did not. Echo Shift and Rumor Network on main have the same gap; a shared fix in `GamePlayBeacon` for all of them is a follow-up.

### Indie bar checklist (`docs/indie-bar.md`)
- [ ] Canvas board; TBT and CLS no worse than main (below). Left open: the bar says "No bare DOM button grid" and asks for a visually hidden `role="grid"`. The orbits, planets and sun are drawn on the canvas, but what the player taps is a visible row of three DOM buttons (the planet cards, `role="grid"`, Left/Right, Enter) under the canvas, so this box is not met as written.
- [ ] Real art: drawn planets, flowers, sun, rocks and glass with light and shade; no emoji or flat boxes, which meets this page's wording ("sprites or drawn shapes"). Left open because the stricter studio gate G2 wants image assets in `public/assets/sprites/orbit-gardener/`, and there are none (see G0–G4 below).
- [x] One art direction on board, HUD and result screens.
- [x] 6+ distinct cues (10).
- [x] Ambience, quiet by default.
- [x] Remembered mute that also silences the ambience.
- [x] Offline sound audit passes.
- [ ] Press state and animation on every action (left open: the bar asks for "within one frame", which was not measured): every button has an `active:scale` press state (11 in `OrbitGardener.tsx`), and planting, pruning and launching each fire a board animation. The bar's "within one frame" was not measured.
- [x] Hit-stop and shake from `juice.ts` numbers.
- [ ] Haptics: wired for place, fail and win through `haptics.ts`. Not felt on a real phone.
- [x] Reduced motion.
- [x] Title state on the board, gone at the first planting.
- [x] Clear and fail screens that look different, show the run's numbers and offer the next step (browser check below).
- [x] Progress: 16 stages and a daily.
- [x] Saved: best, stage progress and the run in progress survive a refresh, both while planting and while the orbit turns (browser check below).
- [x] 375 px phone: every control is in the first screen (lowest button bottom y=593 of 667).
- [x] Touch targets at least 44 px: header icons 44×44, planet cards 111×48, Prune/Plant/Launch 111×44.
- [x] HUD text at least 12 px: the smallest text class in the game is `text-xs` (12 px).
- [x] Named hook and anchors (above).
- [x] Shareable: daily `?daily=` link and a result line.
- [x] Logic tests for the rules.
- [x] Bot clears every stage with 3 stars and 30 dailies; random planting harvests about 15% (asserted under 25% overall, under 40% per stage).
- [x] Lighthouse not worse than main on performance and accessibility, the bar's own words (below): 5-run medians 66 vs 47, accessibility 100 vs 96. Main's median is pulled down by its three runs with CLS 0.454 (scores 43, 46, 47); in its two runs without that shift main scored 74 and 65, against the branch's 63–70, so the gain comes from removing the prototype's layout shift, not from a faster page. The page is slower to its largest paint, though: LCP 7.0–7.1 s on every branch run against main's 5.4–7.6 s (median 6.8 s).
- [x] Gates (below).
- [x] `/court --quick`: the fifth trial on e01bbb50 returned NOT GUILTY, 6–0 (Court section).
- [ ] Screen reader: the grid has labels and a live line, and Lighthouse accessibility scores 100. It has not been tried with VoiceOver or TalkBack.
- [x] Shared layer: the only shared change is 8 CSS tokens in `global.css`. No `src/lib/games/*` module used by other games changed, so no `/tribunal` was needed.

### Studio gates G0–G4 (`company-brain/projects/game/studio-standard/01-quality-bar.md`)
The bar says the stricter rule wins where the two differ, so here is where this branch stands against them. It does not pass G2 or G3, and this PR does not claim it does:
- **G0 (concept PRD signed by the owner):** no new PRD. This is a rebuild of an existing original under the owner's 2026-12-03 ask to bring every game to indie quality (the date `docs/indie-bar.md` records). That ask is not a signed PRD, so G0 is not met as written; whether it stands in for one is the owner's call. The hook and anchors above cover what PRD sections 1–4 ask for.
- **G1 (graybox):** met. Pure rule functions with tests, deterministic stages and dailies, a full run playable, no overflow at 375 px.
- **G2 (vertical slice):** partly. The engine render, juice, entry flow and 6+ sounds are there, but the art is drawn in code on the canvas, and there are no image assets in `public/assets/sprites/orbit-gardener/`, which G2 requires.
- **G3 (release candidate):** not met. There are no three modes and no augments (8+); that is beyond this round's indie bar.
- **G4 (live):** applies after release.

### Evidence (head e01bbb50; every item names the commit it ran on)
e01bbb50 is 046e9ed2 merged with main. Of the files this PR touches, the merge changed only `global.css` (the Echo Shift token block, kept beside this one) and `game-guides-releases.ts` (main's Echo Shift entry, merged automatically); no Orbit Gardener file changed.
- **Browser on e01bbb50** (the build from the gate run below), Chromium 375×667: plant 2-2-2 on `?stage=1`, launch, save read `orbitDay 0`; reload; sampled each second: "Picked up the orbit where it was turning." from the first second, HUD Day 1 → Day 26 of 30 over 40 s at normal speed, then "Harvest! All three worlds lasted 30 days.", 3 stars saved, saved run cleared.
- **Browser on 046e9ed2** (built 11:33 from that head): plant 2-2-2 on `?stage=1`, launch, save read `orbitDay 1`; reload; sampled each second: "Picked up the orbit where it was turning." from the first second, HUD Day 4 → Day 26 of 30, then "Harvest! All three worlds lasted 30 days.", 3 stars saved, saved run cleared.
- **Gates on e01bbb50** (log `gates-game-indie4-orbit-gardener.log`, first line `== head e01bbb50 2026-12-14T16:09`): type-check, `npm run lint` (with `eslint-suppressions.json` unchanged), `validate:i18n`, full vitest 4579 pass (main's tests now included), `test:bots` 102 pass, build 2192 pages; every step rc=0.
- **Browser on 8e57b72d,** built site, Chromium, 375×667, no console errors:
  - Stage 1, plant 2-2-2, Launch, Fast: "Harvest! All three worlds lasted 30 days." 3 stars, Day 30/30, closest pass 50/50, score 400, Next stage / Replant / Share result.
  - Replant to 4-2-0, Launch: fail card "A planet withered — Dune withered on day 20" with a tip and Replant / Share result, a dark card with a scorch-red edge.
  - Reload while planting: the garden (3-2-1) came back identical.
  - Reload while the orbit turned (66112270): the save held `orbitDay: 1` at the moment of the reload; the orbit resumed from that day and kept turning (a few seconds later the HUD read "Day 5 of 30"), the line read "Picked up the orbit where it was turning.", and the run went on to "Harvest!" with 3 stars, after which the saved run was cleared.
- **Lighthouse on e01bbb50,** mobile `/en/orbit-gardener/`, local static builds served on localhost (`lh/PROVENANCE.txt` records, for each port, the serving process, its worktree's HEAD and the build time: 8990 served the b520943c checkout's build from 11:07, 8991 the e01bbb50 build from 16:15, written by the gate run that began 16:09; the runs were at 16:21), 5 runs each, main and branch interleaved in one session (main = a build of b520943c, where the page is the prototype iframe):

  | | perf (5 runs) | median | TBT | CLS | LCP | a11y |
  |---|---|---|---|---|---|---|
  | main (prototype iframe) | 74/43/46/65/47 | 47 | 0 ms | 0.454 in 3 of 5, else 0.004 | 5.4–7.6 s | 96 |
  | branch | 64/70/63/66/70 | 66 | 0 ms | 0 | 7.0–7.1 s | 100 |

  LCP, all five runs: branch 7.0, 7.1, 7.1, 7.1, 7.1 s (median 7.1); main 5.4, 7.6, 7.2, 6.6, 6.8 s (median 6.8). The branch is slower than main's median, not only its best run. The Lighthouse line of the bar asks for performance and accessibility no worse than main, which the medians meet; it does not name LCP, so the box is ticked with the regression written beside it, and LCP is a follow-up. (An earlier 5-run pair on 8e57b72d gave the same picture: branch median 64, main 46.)

### Court (`/court --quick`, 6 jurors)
**First trial on 8e57b72d: HUNG JURY, 3–3.**
- Charges that stuck: the case said "meets the indie bar" while a reload during a running orbit went back to planting (box 5); the stricter G0–G4 gates were never checked; the reload test covered only the planting state.
- Conditions: leave box 5 open with the reason or fix it; report on G0–G4; list the known gaps (LCP about 7 s; no real-phone haptics, screen-reader or human play check).
- What was done: box 5 is fixed in 66112270 and checked in the browser while the orbit turned; G0–G4 are reported above, including the two gates this branch does not pass; the known gaps are in the boxes and Evidence above.

**Retrial on the first draft of this body at 66112270: HUNG JURY, 3–3.**
- Charges that stuck: the box-5 browser line read as a contradiction (save at day 1, HUD at day 5) with no explanation; no automated test resumed a turning orbit; the "HUD text is at least 12 px" box was missing.
- What the defense got right: the body says plainly it fails G2 and G3, every open box has a reason, and the bad numbers (LCP about 7 s) are left in.
- What was done: the line now says the save was read at the moment of the reload and the orbit kept turning from there; 046e9ed2 adds `resumeGarden` with tests over every full planting of all 16 stages, and the gates were rerun on it; the 12 px box is in. Also: "Real art" is now left open because the stricter G2 wants image assets; G0 now says plainly it is not met, with the bar's date for the owner's ask (2026-12-03).

**Third trial on 046e9ed2: GUILTY, 6–0.**
- Charges that stuck: the feel box was ticked though "within one frame" was never measured; the Evidence heading named 046e9ed2 over checks run on older commits, and the refactored resume path had not been run in a browser; the gate log did not name a commit.
- What the defense got right: the bad news is stated plainly (G0 not met as written, G2 partly, G3 not met, LCP about 7 s), every open box has a reason, and the counts match the record.
- What was done: the feel box and the canvas box (the grid is visible, not visually hidden) are unticked with reasons; the reload-while-turning check was run on 046e9ed2 and again on e01bbb50; the gate script now writes the commit as the log's first line and the gates were rerun on e01bbb50; Lighthouse was rerun on e01bbb50; every Evidence item names its commit.

**Fourth trial on e01bbb50: GUILTY, 6–0.**
- Charges that stuck: LCP was compared only with main's best run, though the branch is slower than main's median too; the Lighthouse box borrowed the TBT/CLS limit from the canvas line; the canvas box did not quote the bar's "No bare DOM button grid".
- What the defense got right: no box is falsely ticked, each open box has a reason, the gate log names e01bbb50 and its counts match, and the resume change has a pure-function test.
- What was done: the Lighthouse box now gives its reason from the Lighthouse line (medians 66 vs 47, accessibility 100 vs 96) with the LCP regression beside it, and the table note lists all ten LCP values; the canvas box quotes "No bare DOM button grid" and says the controls are a visible DOM button grid; `lh/PROVENANCE.txt` records which build each Lighthouse port served.

**Fifth trial on e01bbb50: NOT GUILTY, 6–0.**
- Charges that stuck: the "Keyboard and screen reader" line said the visible text is each cell's accessible name, though a screen-reader-only part adds the flower count, whether it is picked and health; jurors also weighed that main's Lighthouse median rests on its three runs with CLS 0.454, and the gaps the body already lists (visible DOM grid, "within one frame" unmeasured, no haptics or screen reader on a device, G0/G2/G3).
- What the defense got right: every number matches the gate log and all ten Lighthouse runs; the PR is plainly a draft and each open box gives its reason.
- What was done: the accessible-name line now says the name is the visible text plus the screen-reader-only part; the Lighthouse box says main's two runs without the shift scored 74 and 65 against the branch's 63–70, so the gain comes from removing the layout shift; the table keeps all five main runs. The PR stays a draft. Next work is on the game itself: sprite art, a visually hidden grid, the one-frame measurement and a person playing it.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
