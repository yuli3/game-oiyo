# Tribunal — claude/aim-trainer-g4 — 2026-12-07

> Scope: the new shared layer `src/lib/games/sfx-audit.ts` (offline sound audit), with the aim-trainer files that use it.
> Hater → integration → verdict. Accusations: 8. Confirmed and fixed: 8.
> There was no separate judge stage: the author conceded every accusation and fixed each one, so none needed a defence.

## ⚖️ Verdict

The renderer was sound for one-shot cues, but it could not be trusted as a shared gate yet:
- Time did not move, so timer loops and stop paths went unrendered.
- The compressor stand-in did not model makeup gain.
- Clicks were checked only at a cue's first and last sample.
- Rejected Web Audio calls rendered as sound.

Every point below is fixed in the same branch. Tests now cover each fix.

- **[major] sfx-audit.ts:renderCue → chess/gomoku/freecell/sudoku-sfx.ts timer loops** — ambience built from `setTimeout` loops rendered only its first event.
  _Fixed:_ the render steps on a virtual clock. `currentTime` advances, and `setTimeout`/`clearTimeout` fire at virtual times while a cue renders. Covered by the test "fires a module's setTimeout loop".
- **[major] OfflinePass (compressor)** — the stand-in passed audio through, but the spec compressor adds makeup gain, so measured levels were about 5 dB low.
  _Fixed:_ the spec's knee curve and makeup gain, with attack/release smoothing. Covered by a compressor test. Aim levels were re-measured, and the lock hum was lowered 6 dB to stay in the ambience band.
- **[major] analyseCue loudness** — the 50 ms window grew from a single sample.
  _Fixed:_ always divided by the full window.
- **[major] analyseCue onset/tail** — clicks were checked only at the cue's first and last sample.
  _Fixed:_ checked across the whole render, against 4 ms of context. An onset is a rise of 30 dB or more; a cut is a fall of 20 dB or more. The render counts as preceded by silence. Covered by tests for a mid-cue hard cut and a hard stop of a bed.
- **[major] OfflineParam.value / single-pass render** — stop paths that read `gain.value` could not be audited.
  _Fixed:_ `.value` returns the automated value at `currentTime`. A `then` step renders play → stop. The aim lock and ambience specs now audit their fade-outs.
- **[major] calls the browser rejects** — an exponential ramp to 0, start twice and stop before start all rendered as sound.
  _Fixed:_ these throw like the browser and are recorded in `errors`, which the audit reports as failures even when the module's own `catch` swallows them.
- **[minor] unsupported biquad types / detune / playbackRate** — silently mis-rendered.
  _Fixed:_ now recorded as errors.
- **[minor] cueSimilarity** — ignored time order, compared raw power, and had a level cliff.
  _Fixed:_ log band energy in 3 time segments, with a smooth level term.

Known limit, documented: a hard onset on top of louder ongoing sound may not stand out against 4 ms of context.
