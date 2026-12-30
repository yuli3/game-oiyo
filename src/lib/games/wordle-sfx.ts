import { createSudokuSfx } from "./sudoku-sfx";

export type WordleCue = "input" | "erase" | "submit" | "invalid" | "win" | "lose";

// Reuse the audited paper-and-pencil puzzle sounds instead of a second synth or new music.
// Closing on mute also cuts already scheduled tails. Wordle W1 audio review, 2026-12-30.
export function createWordleSfx(resolveCtor?: () => (new () => AudioContext) | undefined) {
  const paper = createSudokuSfx(resolveCtor);
  let muted = false;
  const events: Record<WordleCue, () => void> = {
    input: () => paper.pencil(),
    erase: () => paper.erase(),
    submit: () => paper.pen(),
    invalid: () => paper.wrong(),
    win: () => paper.win(),
    lose: () => paper.fail(),
  };
  return {
    play(cue: WordleCue) { if (!muted) events[cue](); },
    setMuted(value: boolean) {
      muted = value;
      if (muted) paper.close();
    },
    close() { paper.close(); },
  };
}
