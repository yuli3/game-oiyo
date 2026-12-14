<!-- claude-projects-attribution: {"github_login":"yuli3"} -->
_Requested by **CHOSEUN** · [project thread](https://claude.ai/code/project/chan_01CcwSx2tCLPL11B9nxbWcW6?thread=cmsg_01CcwSx2tCLPL11B9nxbWcW6LdYYw1ywYfdczGLjXnY1Wx)_

## City on a Whale: rebuild from the prototype (indie round 4)

This is a draft for review. It ticks only the boxes the record proves and gives a reason beside each open one. It does not claim the game is finished: no person has played it beyond scripted runs yet.

**Hook:** your whole town lives on a whale's back; read the sea chart three waves ahead and shuffle, brace or calm before each wave lands.
**Anchors:** forecast-and-arrange tactics puzzles (you see the enemy's next move and reposition, as in small-grid tactics games) and city-on-a-creature survival.

Art direction: **sea-glass and whale-hide at dusk**.

### What changed
- The page mounts `WhaleCity.tsx` (Canvas 2D board, `WhaleCityCanvas.tsx`) instead of the prototype iframe. The prototype's three missions stay in `whale-city.ts` untouched, so `public/prototypes/whale-city.html` still builds and plays; stages 2, 3 and 5 are those missions with their exact numbers, and a test replays them move for move against the old functions.
- **Rules** keep the prototype: a 3×3 deck of plots, two actions a turn (move, brace, soothe), flooded unbraced buildings lose a point, a house at 0 ends the voyage, every wave tires the whale by 3 + strain + 2 × tilt, a breath gives 8 back, 100 fatigue loses. Added: a chart that shows the next three waves, the spout (middle column) and the deep dive (all but the centre), barnacle reefs, the town hall (6 residents, moving it takes both actions), cracked buildings, Undo within a turn, 15 hand-tuned stages in three chapters, a 13-wave daily voyage, and stars for harbour, no damage, and fatigue 40 or less.
- **Look:** 11 `--color-whale-*` tokens in `global.css`, kept equal to the canvas palette by a test, used on the board, HUD and both result cards.
- **Keyboard and screen reader:** a `role="grid"` of nine transparent buttons sits over the canvas deck (it is also the tap layer, so it is not `sr-only`; see the first box). Arrows move, Enter/Space picks or moves, B brace, S soothe, U undo, W meet the wave, M mute; every action is read out on an aria-live line.
- **Sound** (`whale-city-sfx.ts`): 12 cues (select, move, brace, soothe, undo, deny, wave, crash, breath, start, fail, clear) plus surf ambience while a voyage is under way, and a remembered mute that also silences the ambience. The offline audit passes.
- **Feel:** press scale on every button, a pressed deck plate on the canvas, hit-stop and shake from `juice.ts` (harder when a building goes under), haptics; reduced motion keeps every mark but drops shake, freeze, particles and sliding.
- **Screens:** a title card ("Set sail") on the board. Clear and fail cards look different (fail: coral title, "The village was lost" with the reason) and show wave, residents and fatigue, or score and best, with Next voyage / Try again / Share.
- **Progress and save:** 15 stages plus a daily (`?voyage=YYYY-MM-DD`); `?stage=N` opens any stage so a shared challenge link works. `oiyo:whale-city:v1` keeps stars, best, the voyage in progress as replayable actions, dailies and mute, validated on load.
- **Fixed during the browser check (85de51f5, 2a46576f):** a refresh with `?stage=1` still in the address bar started the voyage over, because the link won over the save. Now the saved voyage comes back when the page opens on its own stage or day, link or not. The rule is a pure `whaleOpenVoyage` in `whale-city-save.ts` with five tests (no link, own link, another link, a voyage the rules refuse, a real stage-1 replay).
- **Shared files:** `src/styles/global.css` (+23 lines: 11 tokens and a `whale-board` utility that caps the board's height on short screens, with a 15rem floor so each deck row stays at least 50 px) and this game's own entry in `game-guides-releases.ts`. The other round-4 rebuild PRs add their own token blocks at the same spot inside `@theme` in `global.css`, so whichever merges second has a conflict there and must keep both token blocks; the `whale-board` utility sits in a second place further down the file (after the other `@utility` blocks) and no other PR touches it, but it must be kept too.
- **Play beacon:** on main, `PrototypeGameShell` mounts `GamePlayBeacon` (with its `prototype` flag), which is why the page passed `beacon={false}` to `GameGuide`. The shell is gone, so the page drops `beacon={false}` and `GameGuide` mounts the same beacon by default, as most game pages and the merged Rumor Network rebuild do: one beacon before, one after, without the `prototype` flag. No new tracking code is added. One thing is lost with the prototype path: main's beacon also called `recordAchievementEvent(slug, "played")` on the first tap or key inside the iframe. The rebuilt game records nothing until a run ends, when `savePrototypeResult` saves the win or loss (which `achievements.ts` already counts as played). So a visit that never finishes a run no longer counts as played. Players can see this: the Achievements page (`/achievements`) builds its "Games Played" count and its "Recently Played" list from these events, so such a visit no longer shows up there until a run ends. Nothing else changes: on both paths the same `GamePlayBeacon` records the page open, the recent-open list and Arcade Pass XP, all in this browser's localStorage. Neither path sends anything over the network, and the default beacon sends nothing the prototype one did not. Echo Shift and Rumor Network on main have the same gap; a shared fix in `GamePlayBeacon` for all of them is a follow-up.

### Indie bar checklist (`docs/indie-bar.md`)
- [ ] Canvas board with a visually hidden `role="grid"`: the board is a canvas and TBT and CLS are no worse than main (below). Left open because the grid is not visually hidden: it is nine transparent buttons laid over the deck, used for taps as well as keyboard and screen readers. Nothing of it is seen, but it is not `sr-only` as the box words it.
- [ ] Real art: drawn sea, whale hide, deck plates, houses, garden, town hall, reefs and waves with light and shade; no emoji or flat boxes, which meets this page's wording ("sprites or drawn shapes"). Left open because the stricter studio gate G2 wants image assets in `public/assets/sprites/whale-city/`, and there are none (see G0–G4 below).
- [x] One art direction on board, HUD and result cards (11 tokens, test keeps them equal to the canvas palette).
- [x] 6+ distinct cues (12).
- [x] Ambience, quiet by default.
- [x] Remembered mute that also silences the ambience (audit test: a muted board stays silent, ambience included).
- [x] Offline sound audit passes.
- [ ] Press state and animation on every action (left open: the bar asks for "within one frame", which was not measured): every button has an `active:scale` press state (7 in `WhaleCity.tsx`), and a tapped plot is drawn pressed (`pressedSlot` in `WhaleCityCanvas.tsx`). The bar's "within one frame" was not measured.
- [x] Hit-stop and shake from `juice.ts` numbers.
- [ ] Haptics: wired through `haptics.ts`. Not felt on a real phone.
- [x] Reduced motion (canvas test: events leave nothing to animate and the board never shakes).
- [x] Title state on the board.
- [x] Clear and fail screens that look different, show the run's numbers and offer the next step (browser check below).
- [x] Progress: 15 stages in three chapters and a daily.
- [x] Saved: stars, best and the voyage in progress survive a refresh (browser check below, after the fix above).
- [x] 375 px phone (rechecked on the 9c96805d build): the board and every control fit the first screen; the lowest button (Meet the wave) ends at y=623 of 667.
- [x] Touch targets at least 44 px (rechecked on the 9c96805d build): header buttons 44×44, plots 85×71, Set sail 91×44, Brace/Soothe/Undo/Meet the wave 44 px high.
- [x] HUD text at least 12 px: the smallest text class in the game is `text-xs` (12 px); the one canvas text (chart card labels) is drawn at 12 px.
- [x] Named hook and anchors (above).
- [x] Shareable: `?stage=` / `?voyage=` challenge link and a result line.
- [x] Logic tests for the rules.
- [x] Bots: a solver clears every stage and 28 dailies; a planner that sees only the charted waves clears every stage; greedy play (only the wave in front) clears chapter 1 but loses every chapter 2 and 3 voyage; random play clears under 10% from stage 6.
- [x] Lighthouse not worse than main on performance and accessibility (below): 5-run medians 65 vs 55 on 9c96805d, accessibility 100 vs 96. LCP is slower than main's median (7.2 vs 6.2 s); see the note under the table.
- [x] Gates (below).
- [x] `/court --quick`: the third trial on 9c96805d returned NOT GUILTY, 5–1 (Court section).
- [ ] Screen reader: the grid has labels and a live line, and Lighthouse accessibility scores 100. It has not been tried with VoiceOver or TalkBack.
- [x] Shared layer: the only shared file changed is `global.css` (11 tokens and the `whale-board` utility, both new names). No `src/lib/games/*` module used by other games changed, so no `/tribunal` was needed.

### Studio gates G0–G4 (`company-brain/projects/game/studio-standard/01-quality-bar.md`)
The bar says the stricter rule wins where the two differ, so here is where this branch stands. It does not pass G2 or G3, and this PR does not claim it does:
- **G0 (concept PRD signed by the owner):** no new PRD. This is a rebuild of an existing original under the owner's 2026-12-03 ask to bring every game to indie quality (the date `docs/indie-bar.md` records). That ask is not a signed PRD, so G0 is not met as written; whether it stands in for one is the owner's call.
- **G1 (graybox):** met. Pure seeded rule functions with tests, a full run playable, no overflow at 375 px.
- **G2 (vertical slice):** partly. Engine render, juice, entry flow and 6+ sounds are there, but the art is drawn in code, and there are no image assets in `public/assets/sprites/whale-city/`, which G2 requires.
- **G3 (release candidate):** not met. There are no three modes and no augments (8+); that is beyond this round's indie bar.
- **G4 (live):** applies after release.

### Evidence (head 9c96805d; every item names the commit it ran on)
9c96805d is 2a46576f merged with main. Of the files this PR touches, the merge changed only `global.css` (main's Echo Shift token block, kept beside this one) and `game-guides-releases.ts` (main's Echo Shift entry, merged automatically). Outside those files the merge also brought main's `GameUpdateNotes` block into `GameGuide.astro`, which renders below the game on this page; the 9c96805d Lighthouse runs loaded it; no City on a Whale file changed.
- **Gates on 9c96805d** (log `gates-game-indie4-whale-city.log`, first line `== head 9c96805d 2026-12-14T16:09`): type-check, `npm run lint` (with `eslint-suppressions.json` unchanged), `validate:i18n`, full vitest 4580 pass (main's tests now included), `test:bots` 104 pass, build; every step rc=0. (Earlier on 2a46576f: vitest 4494, bots 98, all rc=0.)
- **Browser on 9c96805d** (port 8993, the build from the gate run), Chromium, 375×667:
  - Resume: a saved stage-1 voyage of 7 actions (the solver's plan up to the last wave) put in storage, then reload: "Wave 6/6", "Picked up your voyage where you left it."; Meet the wave: "Harbour reached!" 3 stars (arrive, no damage, fatigue 40 or less), score 940, residents 12/12, New best!, Next voyage / Try again / Share result; the save then held 3 stars, best 940 and no voyage.
  - Clear without bracing: Try again, Meet the wave six times: "Harbour reached!" 2 stars ("no damage" missed), score 900.
  - Fail: `?stage=6` (Open Sea), Meet the wave with no other action: "The village was lost — A building went under" at wave 2/12, residents 4/12, fatigue 25, Try again / Share challenge.
- **Browser,** built site, Chromium, 375×667 (the earlier clear and fail runs on the 85de51f5 build; the earlier resume recheck on the 2a46576f build):
  - `?stage=1`, the solver's plan (brace the left house before the left roll, the right house before the right roll, meet the rest): "Harbour reached!" 3 stars, score 940, residents 12/12, "New best!", Next voyage / Try again / Share result; the save recorded 3 stars for stage 1.
  - `?stage=2`, meeting every wave without bracing: "The village was lost — A building went under" at wave 6 of 12, residents 4/12, fatigue 16, a coral title, Try again / Share challenge; every action button disabled.
  - Reload mid-voyage on `?stage=1` after 4 actions: before the fix the voyage started over (wave 1 of 6); after it, the page came back on "Wave 4/6" with "Picked up your voyage where you left it." Rechecked on the 2a46576f build with the same saved voyage: "Wave 4/6" and the same line.
- **Lighthouse on 9c96805d,** mobile `/en/whale-city/`, local static builds served on localhost (`lh/PROVENANCE.txt` records, for each port, the serving process, its worktree's HEAD and the build time: 8990 served the b520943c checkout's build from 11:07, 8993 the 9c96805d build from 16:15, written by the gate run that began 16:09; the runs were at 16:23), 5 runs each, main and branch interleaved in one session (main = a build of b520943c, where the page is the prototype iframe):

  | | perf (5 runs) | median | TBT | CLS | LCP | a11y |
  |---|---|---|---|---|---|---|
  | main (prototype iframe) | 47/61/47/55/60 | 55 | 10–24 ms | 0.249 in 5 of 5 | 5.6–10.1 s | 96 |
  | branch | 63/65/63/70/65 | 65 | 0 ms | 0 | 7.2 s | 100 |

  LCP, all five runs: branch 7.2 s every run; main 10.1, 5.6, 10.0, 5.9, 6.2 s (median 6.2). The branch is slower than main's median and than three of its five runs; main is slower in the other two. The bar's Lighthouse line asks for performance and accessibility no worse than main, which the medians meet (65 vs 55, 100 vs 96); it does not name LCP, so the box is ticked with this regression stated here, and LCP is a follow-up. (An earlier 5-run pair on the 85de51f5 build gave the same picture: branch median 63, main 50.)

### Court (`/court --quick`, 6 jurors)
**First trial on this body at 2a46576f: GUILTY.**
- Charges that stuck: the "Shared layer" box and the "Shared files" line said the only shared change was 11 CSS tokens, but `global.css` also gains the `whale-board` utility (23 lines in all); the merge note promised "a one-line merge"; this section was still a placeholder.
- What the defense got right: the gate and Lighthouse numbers match the log and the raw JSON exactly; the open boxes and G0/G2/G3 are left open honestly, each with a reason.
- What was done: the box and the "Shared files" line now name both `global.css` blocks; the merge note says where each block sits and that both must be kept; the "Play beacon" line now states that the page's one play beacon moves from the prototype shell to `GameGuide` (a point raised in the trial, not one the jury relied on).

**Second trial on 9c96805d: GUILTY, 6–0.**
- Charges that stuck: the ticked Lighthouse box still quoted the older 85de51f5 medians (63 vs 50) while the table for 9c96805d gives 65 vs 55, against the body's own promise that every item names its commit.
- What the defense got right: the gate log and the Lighthouse table match the raw files exactly; the open boxes and G0/G2/G3 are stated with reasons; the reload bug was fixed, tested and rechecked.
- What was done: the box gives the 9c96805d medians (65 vs 55, accessibility 100 vs 96); the 375 px and touch-target boxes were remeasured on the 9c96805d build; `lh/PROVENANCE.txt` records which build each Lighthouse port served; every other ticked number was checked against the head's record.

**Third trial on 9c96805d: NOT GUILTY, 5–1.**
- Charges that stuck: the LCP sentence compared the branch only with main's best run (5.6 s), though main's median is 6.2 s; the clear, fail and resume screens had been checked on 85de51f5 and 2a46576f, not on 9c96805d; the Court section did not yet record this trial.
- What the defense got right: every ticked number matches the raw files, and every unproven item is left unticked with a reason.
- What was done: the LCP note lists all five main runs and says the branch (7.2 s) is slower than main's median (6.2 s) and three of its five runs; the clear, fail and resume screens were run again on the 9c96805d build (Evidence); this verdict is recorded and the court box ticked. The PR stays a draft: it still fails G2 and has not been on a real phone.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
