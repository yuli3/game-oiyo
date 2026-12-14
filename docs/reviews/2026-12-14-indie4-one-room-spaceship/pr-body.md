<!-- claude-projects-attribution: {"github_login":"yuli3"} -->
_Requested by **CHOSEUN** · [project thread](https://claude.ai/code/project/chan_01CcwSx2tCLPL11B9nxbWcW6?thread=cmsg_01CcwSx2tCLPL11B9nxbWcW6LdYYw1ywYfdczGLjXnY1Wx)_

## One-Room Spaceship: rebuild from the prototype (indie round 4)

This is a draft for review. Every box is ticked only where the record below proves it, and each open box says why it is open. It does not claim the game is finished: no person has played it beyond scripted runs yet. The first commit (7f641a97) is a work-in-progress commit left by an agent that stopped at its usage limit; c8c50328 finished and reviewed it, and both are in this PR.

**Hook:** one cramped cabin, four failing systems and one captain who can stand at only one console: every move to save one system lets the other three slide.
**Anchors:** real-time crisis juggling (keep several gauges out of the red at once) and co-op station games (a second player can drive the crew).

Art direction: **olive enamel cabin with brass fittings, the home planet in the window**.

### What changed
- The page mounts `OneRoomSpaceship.tsx` (Canvas 2D board, `OneRoomSpaceshipCanvas.tsx`) instead of the prototype iframe. The prototype's files in `public/prototypes/` stay and still build; its old rule tests still pass.
- **Rules** (`one-room-spaceship.ts`, pure, counted in beats of 750 ms): oxygen, cooling and power drift every beat unless someone tends them; the route grows quickly only with someone at the engine, and a running engine heats the cabin and drains power. The captain restores a system faster than the crew. An alarm is answered only if the captain stands at that console when its count hits 0. Oxygen or power at 0, heat at 100, or the clock running out loses the ship. Added: 12 stages in three chapters (Shakedown, Ion storms, Night shift: storms heat the cabin, on night shifts the crew sleeps), a daily voyage, a computer crew or a second player (Duo, Q/W/E/R), and 1–3 stars (home; no missed alarm; never in the red).
- **Look:** 9 `--color-ship-*` tokens in `global.css`, kept equal to the canvas palette by a test; the canvas draws the cabin, gauges, alarm rings and the window, using the prototype's five existing console and planet images (`public/prototypes/one-room-spaceship-*.webp`).
- **Keyboard and screen reader:** a `role="grid"` of the four consoles over the canvas, each labelled with its value, who stands there and any alarm count. 1–4 move the captain, Q/W/E/R the crew in Duo, M mutes; turns are read out on an aria-live line.
- **Sound** (`one-room-spaceship-sfx.ts`): 9 cues (station, launch, alarm, tick, fix, miss, deny, fail, clear) plus cabin ambience while flying, and a remembered mute that also silences the ambience. The offline audit passes.
- **Feel:** press scale on every button, hit-stop, shake and particles from `juice.ts`, haptics.
- **Screens:** a title card on the board ("Stage 1 · Shakedown", the goal, Launch). Clear and fail cards look different (fail: the cause and a tip) and show beats or route, alarms handled, score and best, with Next stage / Try again / Share result.
- **Progress and save:** 12 stages plus a daily (`?day=YYYY-MM-DD`); `?stage=N` capped at the highest unlocked. `oiyo:one-room-spaceship:v1` keeps stars, best, mute, crew mode, dailies and the flight in progress (its moves and beat), validated on load; a refresh brings the flight back paused.
- **Modes kept from the prototype:** solo with a computer crew, two on one device (Duo), and the prototype's role gauge view, now Duo's **Split view** (90150936): the captain's view hides cooling and power, the crew's view hides oxygen and the route, and the two call the numbers out; it is set before launch, the view swaps between captain and crew at any time, and every reading shows again when the flight ends. Hidden readings draw as a dash on the board (the window's planet still grows as the route closes) and read as "hidden" on the console grid; alarms still show on every screen. The guide's two-player answer describes it in six languages. 13a00675 and earlier commits did not have it.
- **Shared records:** the prototype saved an arrival in the shared condition-bests store (`oiyo:game-condition-bests:v1`, a best per crew mode and view setting). The rebuilt game saves wins, losses and its best score through `savePrototypeResult` instead and no longer adds to that store; what is already there stays and still counts on the Achievements page. The last-played stamp is still written when a run ends (`recordResult` → `recordAchievementEvent`).
- **Play beacon:** on main, `PrototypeGameShell` mounts `GamePlayBeacon` (with its `prototype` flag), which is why the page passed `beacon={false}` to `GameGuide`. The shell is gone, so the page drops `beacon={false}` and `GameGuide` mounts the same beacon by default: one beacon before, one after, without the `prototype` flag. No new tracking code is added. Main's prototype beacon also called `recordAchievementEvent(slug, "played")` on the first tap or key inside the iframe, which the default beacon does not. 207e94ca keeps that: the game root records `played` once, on the first `pointerdown` or `keydown` it captures (checked in the browser below), so a visit that never finishes a run still counts as played on the Achievements page ("Games Played", "Recently Played"), as it did on main. Otherwise both paths do the same local work: the same `GamePlayBeacon` records the page open, the recent-open list and Arcade Pass XP, all in this browser's localStorage, and neither sends anything over the network. The same first-input fix for Echo Shift, Rumor Network and Orbit Gardener on main is a separate PR.
- **Shared files:** `src/styles/global.css` (+11 lines inside `@theme`: 9 tokens and a two-line comment) and this game's own entry in `game-guides-releases.ts`. The other round-4 rebuild PRs add their own token blocks at the same spot, so whichever merges after another has a conflict there and must keep both blocks. This branch already merged main (89a72d8b), keeping the Echo Shift block next to this one.

### Indie bar checklist (`docs/indie-bar.md`)
- [ ] Canvas board: the cabin is drawn on a canvas. Left open: the bar says "No bare DOM button grid" and asks for a visually hidden `role="grid"`; here the four consoles are transparent DOM buttons laid over the canvas, used for taps as well as keyboard and screen readers, so the grid is not visually hidden. TBT is also worse than main's prototype page (median 26 vs 3 ms on 207e94ca), so the bar's "TBT and CLS no worse" is only half met (CLS 0 vs 0.565).
- [ ] Real art: the canvas draws the cabin, gauges and effects and uses the prototype's five images for the consoles and the home planet. Left open because the stricter studio gate G2 wants assets in `public/assets/sprites/one-room-spaceship/`, and there are none.
- [x] One art direction on board, HUD and result cards (9 tokens, test keeps them equal to the canvas palette).
- [x] 6+ distinct cues (9).
- [x] Ambience, quiet by default.
- [x] Remembered mute that also silences the ambience (audit test: a muted cabin stays silent, ambience included).
- [x] Offline sound audit passes.
- [ ] Press state and animation on every action: every button has a visible press state (server-render test; 9 `active:scale` in `OneRoomSpaceship.tsx`). Left open because the bar asks for "within one frame", which was not measured.
- [x] Hit-stop and shake from `juice.ts` numbers.
- [ ] Haptics: wired through `haptics.ts`. Not felt on a real phone.
- [ ] Reduced motion: a canvas test shows the board stops asking for frames under reduced motion, and shake and hit-stop are off; the alarm rings still draw (as still rings). Left open because the bar's wording was not checked line by line against what still draws.
- [x] Title state on the board, gone at launch.
- [x] Clear and fail screens that look different, show the run's numbers and offer the next step (browser check below).
- [x] Progress: 12 stages in three chapters and a daily.
- [x] Saved: stars, best and the flight in progress survive a refresh (browser check below).
- [x] Fits 375 px with no horizontal scroll (browser on 13a00675, 375×667): page width 375; the board is 339×373 and the console grid 339×261 inside it; Launch 128×44. On 207e94ca with Duo and Split view on, the page is still 375 wide and the Split view / Captain view / Crew view buttons are 111×44 each. Nothing needs a scroll before the first move: on 207e94ca at 375×667 with the page scrolled to the top, the Launch button sits at 491–535 px and the console grid starts at 299 px, both inside the 667 px screen.
- [x] Touch targets at least 44 px (server-render test and browser): header buttons 44×44, consoles 170×131, Launch 128×44, Pause and crew buttons 44 px high.
- [x] HUD text at least 12 px: the smallest DOM text class is `text-xs` (12 px); canvas labels are drawn at 12 px.
- [x] Named hook and anchors (above).
- [x] Shareable: `?day=` / `?stage=` link and a result line.
- [x] Logic tests for the rules.
- [x] Bots: a solver clears every stage with 3 stars and no missed alarm; random play (a captain who jumps to a random console now and then) loses more than 100 of 150 flights on every stage and over 90% overall; a captain who stays at the helm and only answers alarms clears stages 1–2 but loses stages 7–12 (stages 3–6 are not asserted; in the browser an idle captain cleared stage 2 with 1 star); a bot clears a month of dailies.
- [x] Lighthouse not worse than main on performance and accessibility (below): 5-run medians 75 vs 57, accessibility 100 vs 96, on 207e94ca. Main's median rests on its three runs with CLS 0.565 (40, 57, 55); in its two runs without that shift main scored 77 and 72, level with the branch, so the gain comes from removing the prototype's layout shift. LCP median 5.0 vs 4.9 s, level. TBT is worse on the branch (median 26 vs 3 ms); this box is the performance score, and the TBT miss is counted against the canvas box above, which stays open.
- [x] Gates: every step passes on 33ddeffe, whose game code is the head's (Evidence).
- [ ] `/court --quick`: see the Court section. Ticked only once a trial returns a verdict that is not GUILTY.
- [ ] Screen reader: the consoles have labels and a live line. Not tried with VoiceOver or TalkBack.
- [x] Shared layer: the only shared file changed is `global.css` (9 new tokens). No `src/lib/games/*` module used by other games changed, so no `/tribunal` was needed.

### Studio gates G0–G4 (`company-brain/projects/game/studio-standard/01-quality-bar.md`)
The bar says the stricter rule wins where the two differ. This branch does not pass G2 or G3, and this PR does not claim it does:
- **G0 (concept PRD signed by the owner):** no new PRD. This is a rebuild of an existing original under the owner's 2026-12-03 ask to bring every game to indie quality (the date `docs/indie-bar.md` records). That ask is not a signed PRD, so G0 is not met as written.
- **G1 (graybox):** met. Pure rule functions with tests, a full flight playable, no overflow at 375 px.
- **G2 (vertical slice):** partly. Engine render, juice, entry flow and 6+ sounds are there; no assets in `public/assets/sprites/one-room-spaceship/`.
- **G3 (release candidate):** not met. No three modes and no augments (8+).
- **G4 (live):** applies after release.

### Evidence (game code as of 207e94ca; every item names the commit it ran on)
- After 207e94ca the branch adds only a merge of main (97e9df2c: the Orbit Gardener and City on a Whale rebuilds; the only conflict was the token block in `global.css`, kept with all palettes) and `docs/reviews/2026-12-14-indie4-one-room-spaceship/`: the gate logs, Lighthouse figures and provenance, court verdicts, this body, and `browser-checks.md`, which gives the script for the Launch position and the values each browser check on 207e94ca and 13a00675 returned (the other checks are described in steps, not as scripts). The full gates ran again on that head (below).
- **Gates on 33ddeffe** (after the main merge; the game code is the same as the current head, whose later commits change only `docs/reviews/`): log `docs/reviews/2026-12-14-indie4-one-room-spaceship/gates.txt`, first line `== head 33ddeffe 2026-12-14T21:31`: type-check, `npm run lint` (with `eslint-suppressions.json` unchanged), `validate:i18n`, full vitest 4651 pass, `test:bots` 113 pass, build; every step rc=0. The earlier run on 207e94ca, before the merge (4576 and 103 pass, every step rc=0), is kept as `gates-207e94ca.txt` in the same folder.
- **Browser on 207e94ca** (port 8995, the build from the 207e94ca gate run; `browser-checks.md` has the scripts and returned values), Chromium:
  - Split view: Duo on, Split view on, before launch. Captain view: the console grid reads "Cooling hidden", "Power hidden", Oxygen 75%, Engine 0/53. Crew view: "Oxygen hidden", "Engine hidden", Cooling 25%, Power 75%.
  - First input: with localStorage cleared, a click on Launch wrote `{"one-room-spaceship":{"played":1,…}}` to `oiyo:game-achievement-events:v1`; a key press after it left the count at 1.
  - First input by key alone: with localStorage cleared, focusing a console wrote nothing; pressing M then wrote `played: 1`.
- **Browser on 13a00675** (port 8995, 375×667; 90150936 and 207e94ca add Split view and the first-input call after it): a saved stage-1 flight (beat 30, two moves) reloaded as "A flight is waiting · 10 beats left · Route 46/53" and "Picked up your flight where you left it, paused."; Resume flight → "Home!" 3 stars, beats 34/40, alarms 1/1, score 139, New best!, and the save then held 3 stars, best 139 and no flight. `?stage=5` with no move → "Ship lost: The cabin overheated."
- **Browser** on the 89a72d8b build (13a00675 only renames a bot test), Chromium, 375×667:
  - `?stage=1`, the solver's plan (the captain moves to Power at beat 29 and back to the Engine at beat 30): "Home!" 3 stars; the save recorded 3 stars and cleared the flight.
  - `?stage=2` with no move at all (the captain stays at the Engine; the computer crew works): "Home!" 1 star, 37/44 beats, alarms 0/1, score 83, Next stage / Try again / Share result.
  - `?stage=5` (Ion storms) with no move: "Ship lost — The cabin overheated", route 44/62, alarms 0/1, a tip, Try again / Share result.
  - Reload after 8 beats with one move (Oxygen at beat 3): "A flight is waiting · 32 beats left · Route 10/53" with the captain still at Oxygen and "Picked up your flight where you left it, paused."; Resume flight, then the rest of the plan: "Home!" 3 stars, flight cleared from the save.
- **Lighthouse on 207e94ca,** mobile `/en/one-room-spaceship/`, local static builds, 5 runs each, main and branch interleaved in one session (main = a build of b520943c, where the page is the prototype iframe; no One-Room Spaceship file changed on main since; both builds include main's `GameUpdateNotes` block in `GameGuide.astro`, which b520943c added). `docs/reviews/2026-12-14-indie4-one-room-spaceship/lighthouse-provenance.txt` has lines written right before and after these runs (21:15:23, 21:17:37): 8990 served the b520943c checkout's build from 11:07, 8995 this branch's 207e94ca build from 21:13. Per-run figures from the raw JSON are in `docs/reviews/2026-12-14-indie4-one-room-spaceship/lighthouse-runs.tsv`; the gate log and the court records are in the same folder.

  | | perf (5 runs) | median | TBT | CLS | LCP | a11y |
  |---|---|---|---|---|---|---|
  | main (prototype iframe) | 40/77/57/55/72 | 57 | 0–97 ms (median 3) | 0.565 in 3 of 5 | 4.5–7.7 s (median 4.9) | 96 |
  | branch | 63/75/75/76/62 | 75 | 6–28 ms (median 26) | 0 | 4.4–7.7 s (median 5.0) | 100 |

  The earlier pair on 13a00675 gave 63 vs 49 and LCP 6.9 vs 7.1 s; local Lighthouse moves between sessions, so only interleaved pairs are compared.
  LCP of 4–8 s is still slow for a phone; it is level with main, not better. A follow-up.

### Court (`/court --quick`, 6 jurors)
**Second trial on 207e94ca: GUILTY, 6–0.** Every juror rested on one tick: the 375 px box was ticked on widths alone, with nothing recording where Launch sits in the 667 px screen, so the bar's "no scroll before the first move" was unproven. Two also held that the Lighthouse box read "not worse" beside a slower TBT (26 vs 3 ms), and two that this section promised a verdict it did not show. The defense was upheld on the evidence being tied to 207e94ca and on the open boxes stating their reasons.
- What was done: the 375 px box now records Launch at 491–535 px and the console grid from 299 px with the page at the top of a 667 px screen; the Lighthouse box says TBT is worse and counts that against the open canvas box; this verdict is recorded here; a key press alone was checked to record `played`. Main was merged in (97e9df2c, the `global.css` token block kept with all palettes; lint and the three games' tests pass), and the record was added under `docs/reviews/`. A third trial ran on that state.

**Third trial on 33ddeffe: stopped after the rebuttals.** Both sides agreed on two gaps: after the main merge only lint and 132 tests had run on the head, and this section promised a verdict it did not yet show. The defense also conceded that the Launch position and the `played` checks had no script or log behind them. What was done: the full gates ran on 33ddeffe and passed (Evidence), `browser-checks.md` was added, and a fourth trial runs on the result. Its verdict:

**Fourth trial on 290bc623: stopped after the openings** (no verdict; not counted as a pass). Work on the games was paused for now, so this PR stays a draft and the `/court` box stays open. What the prosecution raised and what remains before handover:
- The bar wants a court verdict that is not GUILTY before handover; the last verdict is the second trial's GUILTY. A fresh `/court --quick` is still needed.
- The gate run named 33ddeffe as "the head" (now reworded); the head's later commits change only `docs/reviews/`.
- `browser-checks.md` has a script only for the Launch position, and nothing records when the browser checks ran or which build port 8995 served. Rerun them on the head build with a provenance line.
- The per-crew-mode best (`oiyo:game-condition-bests:v1`) is no longer written. That is disclosed under Shared records, but not justified against the bar's "keep every save key". Restore it or record the decision.

**First trial on 13a00675: stopped before the jury.** The prosecution's opening showed that the rebuild had dropped the prototype's role gauge view, which the bar keeps ("every existing mode"); 90150936 restores it as Duo's Split view, and 207e94ca restores the first-input `played` event. The trial was closed and a new one opened on 207e94ca; its verdict is recorded here.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
