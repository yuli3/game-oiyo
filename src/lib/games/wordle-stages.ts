/**
 * Word stages for the five-letter guess game (stage range 2026-11-22).
 * Variant 0 is each stage's original fixed word; the game passes a fresh variant each play,
 * so a replay draws a new word while the guess limit keeps the curve (2026-12-26).
 * Later stages give fewer guesses: 6 for stages 1-10, 5 for 11-20, 4 for 21-30.
 */
import type { WordleState } from "./wordle";
import { mixSeed } from "./stage-variety";

export const WORDLE_STAGE_SLUG = "five-letter-guess";
export const WORDLE_STAGE_COUNT = 30;

export function isWordleStageIndex(index: unknown): index is number {
  return Number.isInteger(index) && (index as number) >= 0 && (index as number) < WORDLE_STAGE_COUNT;
}

export function wordleStageSeed(index: number, variant = 0): number {
  return mixSeed((0x776f_7264 ^ Math.imul(index + 1, 2654435761)) >>> 0, variant);
}

export function wordleStageGuessLimit(index: number): number {
  if (index < 10) return 6;
  if (index < 20) return 5;
  return 4;
}

export function wordleStagePassed(index: number, state: Pick<WordleState, "status" | "guesses">): boolean {
  return state.status === "won" && state.guesses.length <= wordleStageGuessLimit(index);
}
