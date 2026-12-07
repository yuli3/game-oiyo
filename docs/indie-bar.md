# Indie bar — one page

Asked for by the owner on 2026-12-03: bring every game up to the level of an indie game. This page is the bar a game
must meet before its PR counts as done. It sits on top of the studio gates (company-brain
`projects/game/studio-standard/01-quality-bar.md`, G0-G4). Where they differ, the stricter one wins. A PR that
claims this bar copies the checklist into its body, ticks what it meets, and says why for each box it leaves empty.

## Checklist

**1. Look: its own face**
- [ ] No bare DOM button grid. The board, pieces and playfield are drawn on a canvas (Canvas 2D for flat boards, Pixi 8 where sprites and filters earn its ~600 KB, three/R3F for 3D, Unity for Unity games). The canvas must not cost the page: Lighthouse TBT and CLS no worse than the DOM version. A visually hidden `role="grid"` stays for keyboard and screen readers.
- [ ] Real art. Pieces, tiles and the board use sprites or drawn shapes with light, shade and material, not flat boxes, emoji or system text.
- [ ] One art direction: a named palette and a material ("wet slate and moss"), used the same way on the board, the HUD and the result screen.

**2. Sound: layered**
- [ ] At least 6 distinct cues for the moves that matter (for example tap, place, cancel, combo or cascade, fail, clear). A cue is a different sound, not the same beep at another pitch.
- [ ] Ambience or music under play, quiet by default.
- [ ] A mute toggle that is remembered and also silences the ambience.
- [ ] Every cue passes the offline sound audit (`src/lib/games/sfx-audit.ts`): no clipping, loudness inside the common band, length within its design bound, no click at the start or end, enough energy above 200 Hz for phone speakers, and no two cues that sound alike. The owner (CHOSEUN) chose on 2026-12-07 that this audit stands in place of a person listening on a phone. A person listening later is welcome feedback, not a gate.

**3. Feel**
- [ ] Every action answers within one frame: a press state, then an animation (pop, flip, slide or burst).
- [ ] A hit-stop and a screen shake where the event deserves one (fail, big combo, clear), from `juice.ts` numbers (60-90 ms stop). The board opts out of the shared default with `data-juice="off"` when it does its own.
- [ ] Haptics on touch for place, fail and clear (`haptics.ts`).
- [ ] `prefers-reduced-motion` turns off the shake, the stop and the big moves, and keeps the meaning.

**4. Screens**
- [ ] A title state: what this run is and how to start, on the board itself, gone at the first move.
- [ ] A clear screen and a fail screen that look different, show the run's numbers, and offer the next step (next stage, retry, share).

**5. Progress and save**
- [ ] Progress: stages, a daily, ranks or unlocks — something to come back for.
- [ ] Saved: the best record, stage progress and a run in progress all survive a refresh.

**6. Phone first**
- [ ] On a 375 px phone you can play from the first screen, with no scroll before the first move.
- [ ] Touch targets are at least 44 px. A board too big for the screen scrolls or zooms. It does not shrink its cells below 44 px on touch.
- [ ] HUD text is at least 12 px.

**7. Hook**
- [ ] A named hook: one sentence a player would repeat to a friend about what this version has that others don't. Chris Zukowski's hooks and anchors frame this: the hook makes it stand out, the anchors (the genre the player already knows) make it feel safe to try. Write both in the PR.
- [ ] The hook can be shared: a share card, a daily seed, or a replay.

**8. Proof**
- [ ] Logic tests for the rules.
- [ ] Where stages exist, a bot clears every stage, or a sample from each chapter for long runs. Random play fails at least sometimes, so the stages ask something of the player.
- [ ] Lighthouse is not worse than before (performance and accessibility on the game page, mobile).
- [ ] `npm run lint`, `type-check`, `test -- --run`, `validate:i18n` and `build` pass.

**9. Critique**
- [ ] `/court --quick` judges the game against this page before its PR is handed over. Its verdict goes in the PR body. A game the court rejects is fixed first, not shipped.
- [ ] A change to a shared layer (`src/lib/games/*` used by more than one game) also gets a `/tribunal` code review.

## What this bar is not

- It is not a license to remove anything. Keep every game page, every save key and every existing mode.
- It is not a new-game pipeline. New games go through `game-studio-publish`.
