import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createWordle, evaluateWordleGuess, inputWordle, submitWordle, type WordleState } from "./wordle";
import { WORDLE_STAGE_COUNT, wordleStageGuessLimit, wordleStagePassed, wordleStageSeed } from "./wordle-stages";
import { mulberry32 } from "./daily";

const words: string[] = JSON.parse(readFileSync("public/data/wordle/target-words-5.json", "utf8"))
  .map((word: string) => word.toUpperCase());

const policies = new Map<string, string>();

// The bot sees only the dictionary and feedback. Minimise the expected size of the
// remaining candidate pool; the hidden answer is never passed to the choice function. W1, 2026-12-30.
function chooseGuess(candidates: string[]): string {
  const key = candidates.join(",");
  const cached = policies.get(key);
  if (cached) return cached;
  let best = candidates[0];
  let bestCost = Infinity;
  for (const guess of candidates) {
    const groups = new Map<string, number>();
    for (const possible of candidates) {
      const pattern = evaluateWordleGuess(guess, possible).join(",");
      groups.set(pattern, (groups.get(pattern) ?? 0) + 1);
    }
    const cost = [...groups.values()].reduce((sum, count) => sum + count * count, 0);
    if (cost < bestCost) { best = guess; bestCost = cost; }
  }
  policies.set(key, best);
  return best;
}

function enter(state: WordleState, guess: string, target: string): WordleState {
  for (const letter of guess) state = inputWordle(state, letter);
  return submitWordle(state, target, true);
}

describe("Wordle stage bot proof", () => {
  it("clears every shipped stage within its guess limit using only revealed feedback", () => {
    for (let stage = 0; stage < WORDLE_STAGE_COUNT; stage++) {
      let state = createWordle(wordleStageSeed(stage), words.length, "random", null);
      const target = words[state.targetIndex];
      let candidates = [...words];
      for (let turn = 0; turn < wordleStageGuessLimit(stage) && state.status === "playing"; turn++) {
        const guess = chooseGuess(candidates);
        state = enter(state, guess, target);
        const feedback = evaluateWordleGuess(guess, target).join(",");
        candidates = candidates.filter((word) => evaluateWordleGuess(guess, word).join(",") === feedback);
      }
      expect(wordleStagePassed(stage, state), `stage ${stage + 1}: ${state.guesses.length} guesses`).toBe(true);
    }
  });

  it("does not clear every stage with random guesses that ignore feedback", () => {
    const random = mulberry32(20261230);
    let cleared = 0;
    for (let stage = 0; stage < WORDLE_STAGE_COUNT; stage++) {
      let state = createWordle(wordleStageSeed(stage), words.length, "random", null);
      const target = words[state.targetIndex];
      for (let turn = 0; turn < wordleStageGuessLimit(stage) && state.status === "playing"; turn++) {
        state = enter(state, words[Math.floor(random() * words.length)], target);
      }
      if (wordleStagePassed(stage, state)) cleared++;
    }
    expect(cleared).toBeLessThan(WORDLE_STAGE_COUNT);
  });
});
